import type { Survey } from '../downtown/structures';
import { east, south } from '../island/navigation.ts';
import type { Point, Road } from '../roads/network.ts';

// The ground between the two villages, read from corridor.bin. survey.py wrote
// it as 160 m tiles on a 4 m grid. Heights are stored as the difference from
// the neighbours, in 2.5 cm steps, with the low and the high bytes apart.
export const tileSize = 160, cell = 4;
export const side = tileSize / cell + 1;
export const Cover = { woods: 0, pasture: 1, lawn: 2, gravel: 3, vines: 4, paved: 5, bed: 6 } as const;
const unknown = 255;

type Height = (x: number, z: number) => number;
export type Crown = { x: number; z: number; height: number; radius: number; conifer: boolean };
export type Header = {
  line: [x: number, z: number, y: number][];
  bridge: [number, number];
  roads: (Road & { name?: string })[];
  buildings: { ring: Point[]; at: Point; parts: Survey['buildings'][number]['parts'] }[];
  landmarks: Record<string, Point[]>;
  water: { ring: Point[]; level: number }[];
  vines: Point[][];
  graves: Point[][];
  courts: [string, Point[]][];
  palette: Survey['palette'];
  tiles: number[];
  stands: number[];
};
export type Tile = { x: number; z: number; raw: Float32Array; cover: Uint8Array; heights: Float32Array; drawn: Uint8Array };
type Coarse = { axis: Int16Array };

export function decode(bytes: ArrayBuffer) {
  const length = new DataView(bytes).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length))) as Header;
  const count = header.tiles.length / 2, size = side * side;
  const body = new Uint8Array(bytes, 4 + length);
  if (body.length < count * size * 3) throw Error('Incomplete road data');
  const tiles: Tile[] = [];
  for (let t = 0; t < count; t++) {
    const raw = new Float32Array(size), steps = new Int32Array(size);
    for (let i = 0; i < size; i++) {
      const at = t * size + i, column = i % side;
      let y = body[at] | ((body[count * size + at] << 24) >> 16);
      if (column) y += steps[i - 1];
      if (i >= side) y += steps[i - side];
      if (column && i >= side) y -= steps[i - side - 1];
      steps[i] = y;
      raw[i] = y / 40;
    }
    tiles.push({
      x: header.tiles[t * 2] * tileSize, z: header.tiles[t * 2 + 1] * tileSize, raw,
      cover: body.subarray((count * 2 + t) * size, (count * 2 + t + 1) * size),
      heights: new Float32Array(size), drawn: new Uint8Array(size),
    });
  }
  const plants = body.subarray(count * size * 3), total = plants.length / 4;
  // The trees of one 160 m square.
  const stands = new Map<string, Crown[]>();
  for (let s = 0, at = 0; s < header.stands.length; s += 3) {
    const [tx, tz, many] = header.stands.slice(s, s + 3);
    stands.set(tx + ',' + tz, Array.from({ length: many }, (_, i) => {
      const k = at + i, kind = plants[total * 3 + k];
      return {
        x: (tx + plants[k] / 256) * tileSize, z: (tz + plants[total + k] / 256) * tileSize,
        height: plants[total * 2 + k] / 4, radius: (kind & 127) / 12, conifer: kind > 127,
      };
    }));
    at += many;
  }
  return { header, tiles, stands };
}

function smoothstep(v: number, from: number, to: number) {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// The hillside that the Fulford model draws beside its road.
function hillside(x: number, z: number) {
  const v = z - south;
  return v < -57 ? 3 + Math.max(0, -v - 55) * 0.27 : Math.max(-1.4, 3.5 - (v + 57) * 1.9);
}

export function corridor(bytes: ArrayBuffer, base: Height, ganges: Coarse, island: Coarse) {
  const { header, tiles, stands } = decode(bytes);
  const index = new Map(tiles.map((t) => [Math.round(t.x / tileSize) + ',' + Math.round(t.z / tileSize), t]));
  const tileAt = (x: number, z: number) => index.get(Math.floor(x / tileSize) + ',' + Math.floor(z / tileSize));
  const spot = (t: Tile, x: number, z: number) =>
    Math.min(side - 1, Math.round((z - t.z) / cell)) * side + Math.min(side - 1, Math.round((x - t.x) / cell));
  const known = (x: number, z: number) => {
    const t = tileAt(x, z);
    return !!t && t.cover[spot(t, x, z)] !== unknown;
  };

  // The coarse meshes give up every cell that is measured from corner to corner.
  function gaps(axis: Int16Array) {
    const seen = new Map<number, boolean>();
    const find = (v: number) => {
      let lo = 0, hi = axis.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (axis[mid] <= v) lo = mid; else hi = mid; }
      return lo;
    };
    return (x: number, z: number) => {
      const i = find(x), j = find(z), id = j * axis.length + i;
      let gap = seen.get(id);
      if (gap === undefined) {
        const [a, b, c, d] = [axis[i], axis[i + 1], axis[j], axis[j + 1]];
        gap = c > 872 && [a, (a + b) / 2, b - 0.01].every((u) => [c, (c + d) / 2, d - 0.01].every((v) => known(u, v)));
        seen.set(id, gap);
      }
      return gap;
    };
  }
  const inGanges = gaps(ganges.axis), inIsland = gaps(island.axis);
  const rim = 4868;
  // West of the Fulford model everything up to its cut edge belongs to the road.
  const beside = (x: number, z: number) => x > east - 330 && x < east - 236 && z > south - 358 && z < south - 32;
  const covers = (x: number, z: number) =>
    beside(x, z) ? known(x, z) : Math.max(Math.abs(x), Math.abs(z)) < rim ? inGanges(x, z) : inIsland(x, z);

  for (const t of tiles) {
    const used = new Uint8Array(side * side);
    for (let j = 0; j < side - 1; j++)
      for (let i = 0; i < side - 1; i++) {
        const a = j * side + i;
        if (!covers(t.x + (i + 0.5) * cell, t.z + (j + 0.5) * cell)) continue;
        t.drawn[a] = 1;
        used[a] = used[a + 1] = used[a + side] = used[a + side + 1] = 1;
      }
    for (let i = 0; i < side * side; i++) {
      const x = t.x + (i % side) * cell, z = t.z + Math.floor(i / side) * cell, c = t.cover[i];
      // The Fulford model's avenue is much higher than the survey, so climb to it gently.
      const climb = smoothstep(x, east - 392, east - 252);
      const mix = c === unknown ? 1 : Math.max((c >> 4) / 14, climb);
      let y = t.raw[i];
      if (mix || !used[i]) {
        const village = Math.min(1, Math.max(0, (x - east + 392) / 50));
        y += ((village ? base(x, z) * (1 - village) + hillside(x, z) * village : base(x, z)) - y) * mix;
      }
      // Vertices outside only serve the distant version of the tile.
      t.heights[i] = used[i] ? y : y - 3;
    }
  }

  function height(x: number, z: number): number | undefined {
    const t = tileAt(x, z);
    if (!t) return;
    const u = (x - t.x) / cell, v = (z - t.z) / cell, i = Math.floor(u), j = Math.floor(v), a = j * side + i, h = t.heights;
    if (!t.drawn[a]) return;
    const p = u - i, q = v - j;
    return p + q <= 1
      ? h[a] + p * (h[a + 1] - h[a]) + q * (h[a + side] - h[a])
      : h[a + side + 1] + (1 - p) * (h[a + side] - h[a + side + 1]) + (1 - q) * (h[a + 1] - h[a + side + 1]);
  }
  const cover = (x: number, z: number) => {
    const t = tileAt(x, z), c = t?.cover[spot(t, x, z)] ?? unknown;
    return c === unknown ? undefined : c & 15;
  };
  return { header, tiles, stands, height, cover, covers, inGanges, inIsland };
}
export type Corridor = ReturnType<typeof corridor>;

// Distance along the road, and how far to its right.
export function chainage(line: Header['line']) {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const length = at.at(-1)!;
  return {
    length,
    // A pose on the centreline. The heading points towards Fulford.
    pose(s: number, right = 0) {
      let i = Math.min(line.length - 1, Math.max(1, Math.ceil((s / length) * (line.length - 1))));
      while (i > 1 && at[i - 1] > s) i--;
      while (i < line.length - 1 && at[i] < s) i++;
      const [x, z, y] = line[i - 1], [u, v, w] = line[i], t = (s - at[i - 1]) / (at[i] - at[i - 1]);
      const heading = Math.atan2(u - x, v - z);
      return { x: x + (u - x) * t - Math.cos(heading) * right, z: z + (v - z) * t + Math.sin(heading) * right, y: y + (w - y) * t, heading };
    },
    nearest(x: number, z: number) {
      let best = { s: 0, distance: Infinity, right: 0 };
      for (let i = 1; i < line.length; i++) {
        const [a, b] = line[i - 1], [c, d] = line[i], dx = c - a, dz = d - b, l = at[i] - at[i - 1];
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (l * l || 1)));
        const p = x - a - t * dx, q = z - b - t * dz, distance = Math.hypot(p, q);
        if (distance < best.distance) best = { s: at[i - 1] + t * l, distance, right: (q * dx - p * dz) / (l || 1) };
      }
      return best;
    },
  };
}
