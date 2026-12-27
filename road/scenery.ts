import * as T from 'three';
import { Structures } from '../downtown/structures.ts';
import { finishSashes } from '../downtown/background.ts';
import { within } from '../downtown/parking.ts';
import { fir, maple } from '../foliage.ts';
import { evergreens, Model } from '../model.ts';
import type { Obstacles } from '../obstacles.ts';
import { broadleaf, cedar } from '../planting.ts';
import { yieldToInput } from '../refine.ts';
import { projection, type Network, type Point } from '../roads/network.ts';
import { utilityPoles } from '../street/poles.ts';
import { chainage, Cover, tileSize, type Corridor, type Crown } from './corridor.ts';
import { landmarks } from './landmarks/index.ts';
import { roadSigns } from './signs.ts';

type Height = (x: number, z: number) => number;
export type Setting = { land: Corridor; ground: Height; streets: Network; line: ReturnType<typeof chainage>; obstacles: Obstacles };
type Piece = (m: Model, group: T.Group) => void;
const block = tileSize * 3;
const half = 4.65;

// The same place always grows the same way.
export function chance(x: number, z: number) {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

export async function scenery(setting: Setting) {
  const { land, ground, streets, line, obstacles } = setting;
  const { header } = land, { palette } = header;
  const pieces = new Map<string, Piece[]>();
  const put = (x: number, z: number, piece: Piece) => {
    const key = Math.floor(x / block) + ',' + Math.floor(z / block);
    if (!pieces.has(key)) pieces.set(key, []);
    pieces.get(key)!.push(piece);
  };
  const coarse = chainage(header.line.filter((_, i) => !(i % 6)));
  const onLane = (x: number, z: number, room = 0) => streets.nearby(x, z).some((s) => s[6] > 0 && projection(s, x, z) < room);
  const roofs = [...header.buildings.map((b) => b.ring), ...Object.values(header.landmarks)];
  const bounds = roofs.map((ring) => {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    return { ring, x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2, r: Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2 };
  });
  const built = (x: number, z: number, room = 0) => bounds.some((b) => Math.hypot(x - b.x, z - b.z) < b.r + room && (room > 2 || within(b.ring, x, z)));
  const special = landmarks(setting);
  const free = (x: number, z: number) => !special.yards.some((yard) => within(yard, x, z));

  // Trees stand where the survey found them.
  function plant(m: Model, t: Crown) {
    if (!free(t.x, t.z)) return;
    const away = coarse.nearest(t.x, t.z).distance;
    if (away < 110 && onLane(t.x, t.z, t.height > 7 ? 1.9 : 0.9)) return;
    const y = ground(t.x, t.z), seed = Math.abs(Math.round(t.x * 31 + t.z * 17));
    if (y < 1.4) return;
    const tint = t.conifer ? evergreens[seed % evergreens.length] : seed % 23 === 0 ? palette.turning[seed % 2] : palette.leaves[seed % palette.leaves.length];
    // Low growth is salal, broom and blackberry.
    if (t.height < 3.4) {
      m.shrub(t.x, y + t.height * 0.4, t.z, t.height * 1.15, t.height * 0.95, t.height * 1.15, ['#4f6a35', '#5f7738', '#6d7b3a', '#43603a'][seed % 4], seed);
      return;
    }
    const spread = away > 95 ? 1.35 : 1;
    const width = Math.min(t.height * (t.conifer ? 0.62 : 1.15), Math.max(t.height * (t.conifer ? 0.3 : 0.56), t.radius * 2.35)) * spread;
    const crown = away < 70 ? (t.conifer ? cedar : broadleaf) : t.conifer ? fir : maple;
    m.add(crown.geometry, t.x, y - 0.25 + t.height / 2, t.z, width, t.height, width, tint, (seed % 628) / 100);
  }

  // Everything that follows the edge of the road, in order from Ganges.
  const kind = (s: number, right: number) => { const p = line.pose(s, right); return land.cover(p.x, p.z); };
  const open = (s: number, right: number) => { const k = kind(s, right); return k === Cover.pasture || k === Cover.vines; };
  const first = line.nearest(-160, 940).s, last = line.length - 60;
  const calm = (s: number) => !special.stretches.some(([a, b]) => s > a && s < b);

  for (const side of [-1, 1]) {
    // Undergrowth at the edge of the woods.
    for (let s = first; s < last; s += 2.6) {
      const jitter = chance(s, side), right = side * (half + 2.7 + jitter * 6), p = line.pose(s, right);
      if (kind(s, right) !== Cover.woods || !calm(s) || onLane(p.x, p.z, 1.4) || built(p.x, p.z, 3) || jitter > 0.8) continue;
      const size = 0.9 + chance(p.x, p.z) * 1.5;
      put(p.x, p.z, (m) => m.shrub(p.x, ground(p.x, p.z) + size * 0.32, p.z, size * 1.5, size, size * 1.3, ['#3f5a35', '#4c6236', '#58693a', '#365032'][Math.floor(jitter * 40) % 4], s));
    }
    // Farm fences: split cedar rails, posts and wire, or painted boards.
    let previous: { x: number; z: number; y: number } | undefined, count = 0, style = 0;
    for (let s = first; s < last; s += 3.2) {
      const right = side * (half + 4.6), p = line.pose(s, right), beyond = side * (half + 11);
      const fits = open(s, beyond) && open(s, side * (half + 24)) && calm(s) && !onLane(p.x, p.z, 1.6) && !built(p.x, p.z, 4) && ground(p.x, p.z) > 1.8;
      if (!fits) { previous = undefined; continue; }
      if (!previous) style = [0, 1, 1, 0, 2, 1][Math.floor(chance(p.x, p.z) * 6)];
      const y = ground(p.x, p.z), from = previous, n = count++;
      previous = { x: p.x, z: p.z, y };
      put(p.x, p.z, (m) => fence(m, style, n, { x: p.x, y, z: p.z }, from));
    }
  }
  // Power lines swap sides now and then to keep out of the trees.
  type Pole = Parameters<typeof utilityPoles>[2][number][number];
  let run: Pole[] = [], polesSide = 1;
  const poles: Pole[] = [];
  for (let s = first + 30; s < last; s += 47) {
    const spot = (which: number, along = 0) => {
      const p = line.pose(s + along, which * (half + 2.9));
      return !onLane(p.x, p.z, 1.5) && !built(p.x, p.z, 3) && free(p.x, p.z) && ground(p.x, p.z) > 1.6 ? { p, which } : undefined;
    };
    const found = spot(polesSide) ?? spot(polesSide, 6) ?? spot(polesSide, -6) ?? spot(-polesSide);
    if (!found) continue;
    polesSide = found.which;
    const { x, z, heading } = found.p;
    poles.push({ x, z, y: ground(x, z), yaw: heading, height: 10.4 + chance(x, z) * 0.8, side: -polesSide });
  }
  for (let i = 0; i < poles.length; i++) {
    run.push(poles[i]);
    const next = poles[i + 1];
    if (next && Math.floor(next.x / block) === Math.floor(poles[i].x / block) && Math.floor(next.z / block) === Math.floor(poles[i].z / block)) continue;
    // The next block builds the pole that these wires end on.
    const mine = next ? [...run, { ...next, wires: true }] : run;
    put(poles[i].x, poles[i].z, (m, group) => { utilityPoles(group, m, [mine]); });
    run = [];
  }

  // Trellised vines, in rows across the slope.
  for (const ring of header.vines) {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    let longest = 0, yaw = 0;
    ring.slice(1).forEach(([x, z], i) => { const l = Math.hypot(x - ring[i][0], z - ring[i][1]); if (l > longest) { longest = l; yaw = Math.atan2(x - ring[i][0], z - ring[i][1]); } });
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, size = Math.hypot(Math.max(...xs) - cx, Math.max(...zs) - cz);
    for (let a = -size; a < size; a += 2.7)
      for (let b = -size; b < size; b += 2.4) {
        const x = cx + Math.cos(yaw) * a + Math.sin(yaw) * b, z = cz - Math.sin(yaw) * a + Math.cos(yaw) * b;
        if (!within(ring, x, z) || built(x, z, 3) || onLane(x, z, 2)) continue;
        put(x, z, (m) => {
          const y = ground(x, z), v = chance(x, z);
          m.shrub(x, y + 1.15, z, 0.75, 1.15, 2.7, ['#6f8a37', '#7f8f3a', '#8c8a3c', '#a98a3a'][Math.floor(v * 4)], yaw);
          if (Math.round(b / 2.4) % 2 === 0) m.box(x, y + 0.85, z, 0.07, 1.7, 0.07, '#8d8273', yaw);
        });
      }
  }

  // Headstones in the churchyards.
  for (const ring of header.graves) {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 3.4)
      for (let z = Math.min(...zs); z < Math.max(...zs); z += 4.4) {
        const v = chance(x, z), u = x + v * 1.4, w = z + chance(z, x) * 1.2;
        if (v > 0.62 || !within(ring, u, w) || built(u, w, 1.5) || onLane(u, w, 1.5) || ground(u, w) < 1.8) continue;
        put(u, w, (m) => headstone(m, u, ground(u, w), w, v));
      }
  }

  const signs = roadSigns(setting, { put, calm, onLane });
  for (const [x, z, piece] of special.pieces) put(x, z, piece);

  const stands = new Map<string, Crown[][]>();
  for (const [key, trees] of land.stands) {
    const [x, z] = key.split(',').map(Number), id = Math.floor(x / 3) + ',' + Math.floor(z / 3);
    if (!stands.has(id)) stands.set(id, []);
    stands.get(id)!.push(trees);
  }
  const homes = new Map<string, typeof header.buildings>();
  for (const b of header.buildings) {
    const id = Math.floor(b.at[0] / block) + ',' + Math.floor(b.at[1] / block);
    if (!homes.has(id)) homes.set(id, []);
    homes.get(id)!.push(b);
  }
  const ids = new Set([...pieces.keys(), ...stands.keys(), ...homes.keys()]);

  return {
    blocks: [...ids].map((id) => id.split(',').map(Number) as Point),
    async build(group: T.Group, i: number, j: number) {
      const id = i + ',' + j, m = new Model();
      let slice = performance.now();
      const rest = async () => {
        if (performance.now() - slice < 7) return;
        await yieldToInput();
        slice = performance.now();
      };
      for (const trees of stands.get(id) ?? [])
        for (const tree of trees) { plant(m, tree); await rest(); }
      const houses = new Structures(m, ground, obstacles, palette, () => false, true);
      for (const b of homes.get(id) ?? []) { houses.build([b.ring], b); await rest(); }
      houses.finish(group);
      for (const piece of pieces.get(id) ?? []) { piece(m, group); await rest(); }
      m.bake(group);
      signs.finish(group);
      finishSashes(group);
    },
  };
}

function headstone(m: Model, x: number, y: number, z: number, v: number) {
  const stone = ['#a9a89f', '#8f918c', '#c3bfb2', '#77797a'][Math.floor(v * 400) % 4], yaw = -0.3 + v * 0.4;
  if (Math.floor(v * 90) % 5 === 0) {
    m.box(x, y + 0.55, z, 0.16, 1.1, 0.14, stone, yaw);
    m.box(x, y + 0.78, z, 0.62, 0.15, 0.13, stone, yaw);
  } else m.box(x, y + 0.38, z, 0.55 + v * 0.3, 0.85, 0.16, stone, yaw, 0, (v - 0.3) * 0.12);
  m.box(x, y + 0.03, z, 0.95, 0.14, 0.4, '#9d9b91', yaw);
}

type Spot = { x: number; y: number; z: number };
function fence(m: Model, style: number, n: number, p: Spot, from?: Spot) {
  const lean = (chance(p.x, p.z) - 0.5) * 0.09;
  const rail = (a: Spot, b: Spot, h: number, wide: number, tall: number, colour: string, k = 0) => m.box(
    (a.x + b.x) / 2, (a.y + b.y) / 2 + h, (a.z + b.z) / 2, wide, tall, Math.hypot(b.x - a.x, b.z - a.z) + 0.25 + k, colour,
    Math.atan2(b.x - a.x, b.z - a.z), Math.atan2(a.y - b.y, Math.hypot(b.x - a.x, b.z - a.z)));
  if (style === 0) {
    // Weathered split cedar, two crossed stakes at each joint.
    const wood = ['#8f8677', '#7d7567', '#9c9384'][n % 3];
    m.box(p.x, p.y + 0.62, p.z, 0.11, 1.35, 0.11, wood, n, lean, 0.16);
    m.box(p.x, p.y + 0.62, p.z, 0.11, 1.35, 0.11, wood, n, lean, -0.16);
    if (from) for (const [h, k] of [[0.3, 0.2], [0.62, 0.35], [0.95, 0.15]]) rail(from, p, h + lean, 0.13, 0.12, ['#968d7d', '#857c6c', '#a29a8a'][(n + Math.round(h * 9)) % 3], k);
  } else if (style === 1) {
    m.box(p.x, p.y + 0.55, p.z, 0.12, 1.3, 0.12, n % 6 ? '#6f675c' : '#5e564b', n, lean, lean);
    if (from) for (const h of [0.3, 0.62, 0.94, 1.14]) rail(from, p, h, 0.016, 0.016, '#8d9293', -0.25);
  } else {
    m.box(p.x, p.y + 0.6, p.z, 0.14, 1.35, 0.14, '#d9d6cb', from ? Math.atan2(p.x - from.x, p.z - from.z) : 0);
    if (from) for (const h of [0.35, 0.72, 1.08]) rail(from, p, h, 0.05, 0.15, '#e2dfd5', -0.2);
  }
}
