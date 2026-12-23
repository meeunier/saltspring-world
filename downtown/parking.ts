import * as T from 'three';
import type { Point } from '../model';
import { projection, type Network } from '../roads/network.ts';
import { insideFront } from './layout.ts';

// The lots and stalls in ganges-parking.json are real. Which stalls are taken,
// and by what, is illustrative.
export const asphalt = '#989895';
type Area = [colour: string, outline: Point[]];
export const grounds: Area[] = [], surfaces: Area[] = [];

type Kind = 'painted' | 'open' | 'parallel';
type Row = [x: number, z: number, u: number, v: number, stalls: number, dx: number, dz: number, kind?: Kind, closed?: number];
type Hatch = [colour: string, corners: [Point, Point, Point, Point]];
// ganges-parking.json groups the lots and rows by place.
export type Parking = { grounds: Record<string, Area[]>; surfaces: Record<string, Area[]>; rows: Record<string, Row[]>; hatches: Hatch[]; paints: string[] };

export type Stall = { corners: [Point, Point, Point, Point]; x: number; z: number; yaw: number; kind: Kind; closed: boolean };
export const stalls: Stall[] = [];
// Loading zones and the walkways beside accessible stalls.
const hatches: Hatch[] = [];

const measure = ([x, z, u, v, count, dx, dz, kind = 'painted', closed]: Row) =>
  Array.from({ length: count }, (_, i): Stall => {
    const at = (j: number): Point => [x + ((u - x) * j) / count, z + ((v - z) * j) / count];
    const a = at(i), b = at(i + 1);
    const along = kind === 'parallel' ? [u - x, v - z] : [-dx, -dz];
    return {
      corners: [a, b, [b[0] + dx, b[1] + dz], [a[0] + dx, a[1] + dz]],
      x: (a[0] + b[0] + dx) / 2,
      z: (a[1] + b[1] + dz) / 2,
      // A car faces its local +X. Positive yaw turns it towards -Z.
      yaw: Math.atan2(-along[1], along[0]),
      kind,
      closed: closed === i,
    };
  });

// Fill the lists before drawing the village.
export function layParking(parking: Parking) {
  const fill = <V>(list: V[], groups: Record<string, V[]>) => list.splice(0, Infinity, ...Object.values(groups).flat());
  fill(grounds, parking.grounds);
  fill(surfaces, parking.surfaces);
  fill(stalls, { all: Object.values(parking.rows).flat().flatMap(measure) });
  fill(paints, { cars: parking.paints });
  fill(hatches, { zones: parking.hatches, closed: stalls.filter((s) => s.closed).map((s): Hatch => ['#d8d4c5', s.corners]) });
}

export function within([first, ...rest]: Point[], x: number, z: number) {
  let inside = false, [a, b] = rest.at(-1)!;
  for (const [u, v] of [first, ...rest]) {
    if (v > z !== b > z && x < ((a - u) * (z - v)) / (b - v) + u) inside = !inside;
    [a, b] = [u, v];
  }
  return inside;
}
// Metres from a stall. Below zero inside it.
const gap = ({ corners, x: cx, z: cz }: Stall, x: number, z: number) => {
  if (Math.abs(cx - x) > 9 || Math.abs(cz - z) > 9) return Infinity;
  if (within(corners, x, z)) return -1;
  return Math.min(...corners.map(([a, b], i) => {
    const [u, v] = corners[(i + 1) % 4], dx = u - a, dz = v - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a - t * dx, z - b - t * dz);
  }));
};
export const inStall = (x: number, z: number, margin = 0) => stalls.some((s) => gap(s, x, z) < margin);

// Stalls that open straight off a street, where the curb gives way to paint.
export function curbside(streets: Network) {
  const open = stalls.filter((s) =>
    s.corners.some(([x, z]) => streets.nearby(x, z).some((l) => l[6] > 1 && projection(l, x, z) < 1.2)),
  );
  return (x: number, z: number) => Math.min(Infinity, ...open.map((s) => gap(s, x, z)));
}

const hash = (x: number, z: number) => Math.abs((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1);
const paints: string[] = [];
// Leave the stall empty where a parked car would stand in the traffic lane.
export function parkedCars(streets: Network) {
  return stalls.flatMap((s) => {
    const chance = hash(s.x, s.z);
    if (s.closed || chance > (s.kind === 'open' ? 0.24 : 0.52) || insideFront(s.x, s.z, 1.5)) return [];
    // Check both corners of the tail.
    const reach = s.kind === 'parallel' ? 0 : 2.4, c = Math.cos(s.yaw), v = Math.sin(s.yaw);
    for (const side of [-0.9, 0.9]) {
      const x = s.x - c * reach + v * side, z = s.z + v * reach + c * side;
      if (streets.nearby(x, z).some((l) => l[6] > 0 && projection(l, x, z) < (l[6] > 1 ? -0.1 : -1.7))) return [];
    }
    return [{ x: s.x, z: s.z, yaw: s.yaw, colour: paints[Math.floor(hash(s.z, s.x) * paints.length)] }];
  });
}


// The village canvas is too coarse for a ten centimetre line. Lay the paint
// on the terrain in short pieces that follow its slope.
export function stallPaint(scene: T.Object3D, ground: (x: number, z: number) => number) {
  const tiles = new Map<string, { position: number[]; colour: number[] }>();
  const tint = new T.Color();
  function line([x, z]: Point, [u, v]: Point, colour: string, width = 0.11) {
    const length = Math.hypot(u - x, v - z), steps = Math.max(1, Math.ceil(length / 1.4));
    const a = (-(v - z) / length) * (width / 2), b = ((u - x) / length) * (width / 2);
    const id = Math.floor((x + u) / 200) + ',' + Math.floor((z + v) / 200);
    let tile = tiles.get(id);
    if (!tile) tiles.set(id, (tile = { position: [], colour: [] }));
    tint.set(colour);
    for (let i = 0; i < steps; i++) {
      const at = (t: number, side: number) => {
        const px = x + (u - x) * t + a * side, pz = z + (v - z) * t + b * side;
        return [px, ground(px, pz) + 0.025, pz];
      };
      const [p, q, r, s] = [at(i / steps, 1), at((i + 1) / steps, 1), at((i + 1) / steps, -1), at(i / steps, -1)];
      tile.position.push(...p, ...q, ...r, ...p, ...r, ...s);
      for (let k = 0; k < 6; k++) tile.colour.push(tint.r, tint.g, tint.b);
    }
  }
  const drawn = new Set<string>();
  for (const { corners: [a, b, c, d], kind } of stalls) {
    if (kind === 'open') continue;
    for (const [p, q] of [[a, d], [b, c]]) {
      // Neighbouring stalls share a line.
      const id = p.map((n) => n.toFixed(1)) + ':' + q.map((n) => n.toFixed(1));
      if (drawn.has(id)) continue;
      drawn.add(id);
      line(p, q, '#d8d4c5');
    }
  }
  for (const [colour, [a, b, c, d]] of hatches) {
    const count = Math.max(3, Math.round(Math.hypot(d[0] - a[0], d[1] - a[1]) / 0.9));
    const mix = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]] as [Point, Point][]) line(p, q, colour);
    for (let i = 0; i < count; i++) line(mix(a, d, i / count), mix(b, c, (i + 1) / count), colour, 0.14);
  }
  const material = new T.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: T.DoubleSide });
  for (const { position, colour } of tiles.values()) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    // The lines are thinner than a pixel from across the harbour.
    const lod = new T.LOD();
    lod.position.copy(geometry.boundingSphere!.center);
    mesh.position.copy(lod.position).negate();
    lod.addLevel(mesh, 0);
    lod.addLevel(new T.Group(), 260, 0.08);
    scene.add(lod);
  }
}
