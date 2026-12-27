import type { Obstacles } from '../obstacles.ts';
import { projection, type Network, type Point, type Road, type Segment } from '../roads/network.ts';
import { resolveWalkStep, walkGroundHeight } from '../walk/bounds.ts';
import type { Ground, Surface } from './bike.ts';
import { deckHeight } from './decks.ts';
import type { Pose } from './journey.ts';

// Everything drawn as a street, lot or path can be ridden, plus a verge around it.
const cell = 6;
const verge = 5;
const id = (i: number, j: number) => i * 65536 + j;
type Paint = { data: Uint8ClampedArray; size: number };
// The village canvas in town.ts covers 1,700 m from (-680, -830).
const span = 1700, left = -680, top = -830;

function painted({ data, size }: Paint, x: number, z: number): Surface | undefined {
  const i = Math.floor(((x - left) * size) / span), j = Math.floor(((z - top) * size) / span);
  if (i < 0 || j < 0 || i >= size || j >= size) return;
  const [r, g, b, a] = data.subarray((j * size + i) * 4);
  // Tree and wall shadows share the canvas. They are translucent over bare ground.
  if (a < 200) return;
  if (g > r + 6) return 'grass';
  return r - b < 26 ? 'paved' : 'gravel';
}

export function gangesGround(
  streets: Network,
  paths: Road[],
  paint: Paint | undefined,
  terrain: (x: number, z: number) => number,
  tide: () => number,
  obstacles?: Obstacles,
  far = 4000,
): Ground {
  const meshHeight = (x: number, z: number) => Math.max(terrain(x, z), deckHeight(x, z));
  const reach = new Set<number>();
  const mark = (x: number, z: number) => {
    const i = Math.floor(x / cell), j = Math.floor(z / cell);
    for (let u = -verge; u <= verge; u++)
      for (let v = -verge; v <= verge; v++) if (u * u + v * v <= verge * verge) reach.add(id(i + u, j + v));
  };
  for (const s of streets.lines) {
    if (s[6] <= 0) continue;
    const steps = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / cell) || 1;
    for (let i = 0; i <= steps; i++) mark(s[0] + ((s[2] - s[0]) * i) / steps, s[1] + ((s[3] - s[1]) * i) / steps);
  }
  // Footpaths are painted, not part of the vehicle network, and some leave the canvas.
  const trail = new Set<number>();
  for (const { kind, path } of paths) {
    if (kind !== 'path') continue;
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [u, v] = path[i];
      const steps = Math.ceil(Math.hypot(u - x, v - z)) || 1;
      for (let j = 0; j <= steps; j++) {
        const a = x + ((u - x) * j) / steps, b = z + ((v - z) * j) / steps;
        mark(a, b);
        trail.add(id(Math.floor(a / 2), Math.floor(b / 2)));
      }
    }
  }
  if (paint)
    for (let x = left; x < left + span; x += cell)
      for (let z = top; z < top + span; z += cell) {
        const kind = painted(paint, x, z);
        if (kind === 'paved' || kind === 'gravel') mark(x, z);
      }
  function surface(x: number, z: number): Surface | undefined {
    if (!reach.has(id(Math.floor(x / cell), Math.floor(z / cell)))) return;
    let gravel = false;
    for (const s of streets.nearby(x, z)) {
      const d = s[6] > 0 ? projection(s, x, z) : Infinity;
      if (d <= 0.1) return 'paved';
      if (d <= 0.9) gravel = true;
    }
    return gravel || trail.has(id(Math.floor(x / 2), Math.floor(z / 2))) ? 'gravel' : ((paint && painted(paint, x, z)) ?? 'grass');
  }
  const bounds = { minX: -4000, maxX: 4000, minZ: -4000, maxZ: far, minGroundY: 1.3 };
  return {
    surface,
    height: (x, z) => walkGroundHeight(x, z, meshHeight, obstacles),
    move(x, z, toX, toZ) {
      const next = resolveWalkStep(x, z, toX, toZ, meshHeight, tide(), obstacles, 0.4, bounds);
      // Allow a bike that starts outside to come back in.
      if (!surface(next.x, next.z) && surface(x, z)) return { x, z, blocked: true };
      return next;
    },
  };
}

// The closest point on a vehicle lane, facing the way the visitor was looking.
// Some mapped lanes run up to a door, so skip steps and spots against a wall.
export function nearestStreet(streets: Network, x: number, z: number, toward: number, clear: (p: Pose) => boolean = () => true) {
  let best: Pose | undefined, distance = Infinity;
  for (const s of streets.lines) {
    if (s[6] <= 0) continue;
    const lane = Math.atan2(s[2] - s[0], s[3] - s[1]);
    const heading = Math.cos(lane - toward) < 0 ? lane + Math.PI : lane;
    const steps = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 3) || 1;
    const points = [closest(s, x, z)];
    for (let i = 0; i <= steps; i++) points.push([s[0] + ((s[2] - s[0]) * i) / steps, s[1] + ((s[3] - s[1]) * i) / steps]);
    for (const [px, pz] of points) {
      const d = Math.hypot(px - x, pz - z), pose = { x: px, z: pz, heading };
      if (d >= distance || !clear(pose)) continue;
      distance = d;
      best = pose;
    }
  }
  return best && { ...best, distance };
}

function closest([x, z, u, v]: Segment, px: number, pz: number): Point {
  const dx = u - x, dz = v - z;
  const t = Math.max(0, Math.min(1, ((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz || 1)));
  return [x + t * dx, z + t * dz];
}
