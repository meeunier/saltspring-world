import * as T from 'three';
import { east, south } from '../island/navigation.ts';
import type { Obstacles } from '../obstacles.ts';
import { yieldToInput } from '../refine.ts';
import type { Ground, Surface } from './bike.ts';

// The village is one exported model with no collision records. Read the ground,
// decks and walls straight from its triangles into a 40 cm grid.
const cell = 0.4;
const region = { left: -330, right: 215, top: -170, bottom: 205 };
const cols = Math.round((region.right - region.left) / cell);
const rows = Math.round((region.bottom - region.top) / cell);
const step = 0.42, head = 1.75;
type Vehicle = [string, number, number, number, number, string];
type Plant = [string, number, number, number, number];

// The Mercantile lot above Morningside Road, from fulford/coast.py.
function lot(x: number, z: number) {
  const u = (t: number) => Math.min(1, Math.max(0, t));
  const a = (x - 106) * 0.777 + (z - 134) * 0.629, o = (x - 106) * 0.629 - (z - 134) * 0.777;
  const west = u((a + 45 - 9 * u((o - 14) / 10) - 7 * u((o - 38) / 4)) / 8);
  const drive = u((a + 8) / 1.6) * u((6.2 - a) / 1.6);
  const bank = u((o - 5.7 - 1.3 * u((-23 - a) / 4)) / 1.6) * (1 - drive) + u((o - 4.6) / 11) * drive;
  const top = 1.25 * west * bank * u((15 - a) / 7) * u((66 - o) / 10) * u((140 - x) / 8);
  return Math.max(top, 0.7 * u((o - 5.2) / 1.1) * u((13 - o) / 4) * u((a - 10) / 3) * u((26.5 - a) / 2));
}

// The approach grade from fulford/coast.py, which also covers the climb out of
// the village that the island contours leave to the model.
function grade(x: number, z: number) {
  const ramp = Math.max(0, Math.min((64 - z) * 0.21, 7.6, (55 + z) * 0.22));
  const bank = Math.max(0, Math.min((x - 52) / 24, 1, (144 - x) / 10));
  return 3 + Math.max(0, x - 144, -z - 55) * 0.27 + ramp * bank + lot(x, z);
}

export type VillageGround = Ground & {
  // Is there space for something this wide, apart from other traffic?
  room: (x: number, z: number, radius: number) => boolean;
};

// The bike and the cars share one reading of each model.
type Reading = { tide: () => number; ground: Promise<VillageGround> };
const readings = new WeakMap<T.Object3D, Reading>();
export function villageGround(village: T.Object3D, obstacles: Obstacles, tide?: () => number) {
  let reading = readings.get(village);
  if (!reading) {
    const made = { tide: tide ?? (() => 0) } as Reading;
    made.ground = fulfordGround(village, () => made.tide(), obstacles);
    made.ground.catch(() => readings.delete(village));
    readings.set(village, (reading = made));
  }
  if (tide) reading.tide = tide;
  return reading.ground;
}

export async function fulfordGround(
  village: T.Object3D,
  tide: () => number,
  obstacles?: Obstacles,
): Promise<VillageGround> {
  const floor = new Float32Array(cols * rows).fill(-Infinity);
  const kinds = new Uint8Array(cols * rows);
  const coat = new Float32Array(cols * rows).fill(-Infinity);
  const solid = new Uint8Array(cols * rows);
  const index = (x: number, z: number) => {
    const i = Math.floor((x - region.left) / cell), j = Math.floor((z - region.top) / cell);
    return i < 0 || j < 0 || i >= cols || j >= rows ? -1 : j * cols + i;
  };
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const e1 = new T.Vector3(), e2 = new T.Vector3(), normal = new T.Vector3();
  const local = new T.Matrix4(), inverse = new T.Matrix4();
  const meshes: { mesh: T.Mesh; matrix: T.Matrix4 }[] = [];
  village.updateWorldMatrix(true, true);
  inverse.copy(village.matrixWorld).invert();
  village.traverse((mesh) => {
    // Trees and parked cars are instanced. Their records are read below. Signs hang on walls and rails.
    // The original bank stays in the model, hidden or not, and stands for the scanned one.
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || /bulbs|ridges|signs|willow|bank/i.test(mesh.name)) return;
    meshes.push({ mesh, matrix: local.multiplyMatrices(inverse, mesh.matrixWorld).clone() });
  });
  // Someone is usually riding meanwhile, so work in short slices.
  let slice = performance.now();
  async function samples(visit: (x: number, y: number, z: number, up: number, kind: number) => void) {
    for (const { mesh, matrix } of meshes) {
      const kind = /asphalt|wood|steel|landing/i.test(mesh.name) ? 3 : /gravel/i.test(mesh.name) ? 2 : 1;
      const position = mesh.geometry.getAttribute('position'), order = mesh.geometry.index;
      for (let i = 0; i < (order?.count ?? position.count); i += 3) {
        if (i % 192 === 0 && performance.now() - slice > 5) {
          await yieldToInput();
          slice = performance.now();
        }
        [a, b, c].forEach((p, k) => p.fromBufferAttribute(position, order ? order.getX(i + k) : i + k).applyMatrix4(matrix));
        if (Math.min(a.y, b.y, c.y) > 24 || Math.max(a.y, b.y, c.y) < 1) continue;
        if (Math.max(a.x, b.x, c.x) < region.left || Math.min(a.x, b.x, c.x) > region.right ||
            Math.max(a.z, b.z, c.z) < region.top || Math.min(a.z, b.z, c.z) > region.bottom) continue;
        normal.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
        const up = Math.abs(normal.y) / (normal.length() || 1);
        const n = Math.ceil(e1.length() / 0.3) || 1, m = Math.ceil(e2.length() / 0.3) || 1;
        for (let u = 0; u <= n; u++)
          for (let v = 0; v <= m * (1 - u / n); v++) {
            const s = u / n, t = v / m;
            visit(a.x + s * e1.x + t * e2.x, a.y + s * e1.y + t * e2.y, a.z + s * e1.z + t * e2.z, up, kind);
          }
      }
    }
  }
  await samples((x, y, z, up, kind) => {
    const i = index(x, z);
    if (i < 0 || up < 0.7) return;
    const ground = grade(x, z);
    if (y < ground - 1.1 || y > ground + step) return;
    floor[i] = Math.max(floor[i], y);
    if (kind > 1 && y > coat[i]) { coat[i] = y; kinds[i] = kind; }
  });
  // Thin road coats lie a few centimetres above the meadow. On a slope the
  // uphill meadow in the same cell can still be higher.
  for (let i = 0; i < floor.length; i++)
    if (floor[i] > -Infinity && coat[i] < floor[i] - 0.16) kinds[i] = 1;
  await samples((x, y, z) => {
    const i = index(x, z);
    if (i >= 0 && y > floor[i] + step && y < floor[i] + head) solid[i] = 1;
  });
  function disc(x: number, z: number, r: number) {
    for (let u = -r; u <= r; u += cell / 2)
      for (let v = -r; v <= r; v += cell / 2) {
        const i = u * u + v * v <= r * r ? index(x + u, z + v) : -1;
        if (i >= 0) solid[i] = 1;
      }
  }
  const { planting, vehicles } = village.getObjectByName('Village_streetscape')?.userData ?? {};
  for (const [kind, x, , z] of JSON.parse(planting ?? '[]') as Plant[])
    if (/fir|maple|douglas|arbutus/.test(kind)) disc(x / 10, z / 10, 0.3);
  for (const [, x, , z, yaw] of JSON.parse(vehicles ?? '[]') as Vehicle[])
    for (const along of [-1.5, 0, 1.5]) disc(x + along * Math.cos(yaw), z - along * Math.sin(yaw), 0.9);

  const surfaces: (Surface | undefined)[] = [undefined, 'grass', 'gravel', 'paved'];
  const at = (x: number, z: number) => index(x - east, z - south);
  function open(x: number, z: number) {
    for (const [u, v] of [[0, 0], [0.32, 0], [-0.32, 0], [0, 0.32], [0, -0.32]]) {
      const i = at(x + u, z + v);
      if (i < 0 || solid[i] || floor[i] < tide() + 0.4) return false;
    }
    return true;
  }
  return {
    room(x, z, radius) {
      for (let u = -radius; u <= radius; u += cell / 2)
        for (let v = -radius; v <= radius; v += cell / 2) {
          if (u * u + v * v > radius * radius) continue;
          const i = at(x + u, z + v);
          if (i < 0 || solid[i] || floor[i] === -Infinity) return false;
        }
      return true;
    },
    surface: (x, z) => surfaces[kinds[at(x, z)] ?? 0],
    height(x, z) {
      const y = floor[at(x, z)];
      return y > -Infinity ? y : grade(x - east, z - south);
    },
    move(x, z, toX, toZ) {
      let blocked = false;
      const steps = Math.max(1, Math.ceil(Math.hypot(toX - x, toZ - z) / 0.25));
      const dx = (toX - x) / steps, dz = (toZ - z) / steps;
      for (let i = 0; i < steps; i++) {
        const here = floor[at(x, z)];
        // Only the moving cars are close enough to matter here.
        const fits = (u: number, v: number) => !obstacles?.resolvePedestrian(u, v, here, 0.4).collided && open(u, v) && Math.abs(floor[at(u, v)] - here) < step;
        if (fits(x + dx, z + dz)) { x += dx; z += dz; continue; }
        blocked = true;
        if (Math.abs(dx) > Math.abs(dz) ? fits(x + dx, z) : !fits(x, z + dz) && fits(x + dx, z)) x += dx;
        else if (fits(x, z + dz)) z += dz;
      }
      return { x, z, blocked };
    },
  };
}
