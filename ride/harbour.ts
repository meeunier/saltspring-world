import { docked } from '../boats/berths.ts';
import { extents } from '../boats/extents.ts';
import { field } from '../boats/field.ts';
import { harbourFloats } from '../boats/harbour-floats.ts';
import { marinaFloats } from '../boats/salt-spring.ts';
import { tenders } from '../boats/tenders.ts';
import type { Pose } from './journey.ts';

// Everything afloat that a boat can bump into, as turned boxes in plan.
type Box = { x: number; z: number; u: number; v: number; ahead: number; across: number };
export type Water = {
  // How far, and which way, a hull has to move to float free.
  push: (x: number, z: number, heading: number) => { x: number; z: number } | undefined;
  level: () => number;
};

const cell = 32;
const id = (i: number, j: number) => i * 65536 + j;
// The Grand Banks' plan as circles: distance ahead of amidships, and radius.
const hull = [[-5.5, 1.75], [-3.4, 2.05], [-1.1, 2.1], [1.2, 2.1], [3.3, 1.8], [5.1, 1.2], [6.7, 0.75]] as const;
const reach = 2.2;
// Shallow water stops the keel. The chart ends where the modelled shores do.
const draught = 1.1;
const chart = { left: -600, right: 1900, top: -300, bottom: 1500 };

// Beside the outer face of the dinghy dock, bow towards open water.
export const berth: Pose = { x: 28, z: 366.2, heading: 2.45 };

function box(x: number, z: number, yaw: number, bow: number, stern: number, across: number): Box {
  const u = Math.sin(yaw), v = Math.cos(yaw), shift = (bow - stern) / 2;
  return { x: x + u * shift, z: z + v * shift, u, v, ahead: (bow + stern) / 2, across };
}
// The dinghy dock, two floatplanes out to their wing tips, and the boats with
// models of their own: x, z, heading, half length and half beam with fenders. Reading them from boats/ would grow the first
// download, so ride.test.mjs checks that these still match.
export const guests = [
  [32.5, 377.2, -0.65, 1.13, 7.5], [169.342, 386.063, -0.54, 8.8, 9.45], [182.702, 362.825, -0.54, 8.8, 9.95],
  [-21.105, 0.774, -0.876, 16.1, 3.3], [-79.827, -34.577, -2.433, 9.287, 2.75], [186.21, 391.985, -0.54, 23.74, 4.85],
  [-21.242, 59.011, 1.599, 15.433, 2.5], [48.487, 186.548, -1.872, 8.22, 2.25], [122.811, 396.562, 2.475, 7.9, 2.2],
  [48.528, 179.162, 1.27, 7.95, 2.35], [181.514, 652.997, 0.135, 6, 2],
] as const;
// The small private docks and the breakwater, as marina.ts places them.
const jetties = [[-149, -8, -104, 15], [198, -32, 174, 4], [278, 37, 236, 65], [304, 46, 271, 93], [337, 61, 297, 113], [442, 80, 414, 119]];
const line = (x: number, z: number, u: number, v: number, half: number) => box(x, z, Math.atan2(u - x, v - z), Math.hypot(u - x, v - z), 0, half);

export function solids(): Box[] {
  const fuelYaw = Math.PI / 2 + 0.125;
  return [
    ...[...marinaFloats, ...harbourFloats].map(([[x, z], [u, v], width]) => line(x, z, u, v, width / 2)),
    ...jetties.flatMap(([x, z, u, v]) => [line(x, z, u, v, 0.8), line(u, v, u - 9, v - 6, 0.8)]),
    line(257.5, 592, 232, 762, 9),
    // The other pilings stand within their floats.
    box(127.566, 395.214, 0, 0.205, 0.205, 0.205), box(118.913, 406.22, 0, 0.205, 0.205, 0.205),
    ...[...docked, ...field, ...tenders.map(({ site }) => site)].map(({ x, z, yaw, key }) => box(x, z, yaw, ...extents[key])),
    // The fuel dock's main float.
    box(-6.05 - 14.27 * Math.cos(fuelYaw), 259 + 14.27 * Math.sin(fuelYaw), fuelYaw, 2.05, 2.05, 28.8),
    ...guests.map(([x, z, yaw, along, across]) => box(x, z, yaw, along, along, across)),
  ];
}

// `passing` is the Grand Banks on her rounds.
export function harbourWater(bed: (x: number, z: number) => number, level: () => number, passing?: () => { x: number; z: number; yaw: number } | undefined): Water {
  const bins = new Map<number, Box[]>();
  for (const b of solids()) {
    const w = Math.abs(b.u) * b.ahead + Math.abs(b.v) * b.across + reach, d = Math.abs(b.v) * b.ahead + Math.abs(b.u) * b.across + reach;
    for (let i = Math.floor((b.x - w) / cell); i <= Math.floor((b.x + w) / cell); i++)
      for (let j = Math.floor((b.z - d) / cell); j <= Math.floor((b.z + d) / cell); j++) {
        const key = id(i, j), bin = bins.get(key);
        if (bin) bin.push(b);
        else bins.set(key, [b]);
      }
  }
  // The way out of one box for one circle.
  function clear(b: Box, x: number, z: number, radius: number) {
    const dx = x - b.x, dz = z - b.z, along = dx * b.u + dz * b.v, side = dx * b.v - dz * b.u;
    const a = Math.max(-b.ahead, Math.min(b.ahead, along)), s = Math.max(-b.across, Math.min(b.across, side));
    let p = along - a, q = side - s;
    const gap = Math.hypot(p, q);
    if (gap >= radius) return;
    if (gap > 1e-6) { p *= (radius - gap) / gap; q *= (radius - gap) / gap; }
    else if (b.ahead - Math.abs(along) < b.across - Math.abs(side)) { p = Math.sign(along || 1) * (b.ahead - Math.abs(along) + radius); q = 0; }
    else { p = 0; q = Math.sign(side || 1) * (b.across - Math.abs(side) + radius); }
    return [p * b.u + q * b.v, p * b.v - q * b.u] as const;
  }
  return {
    level,
    push(x, z, heading) {
      const u = Math.sin(heading), v = Math.cos(heading), depth = level() - draught;
      const boat = passing?.(), other = boat && Math.hypot(boat.x - x, boat.z - z) < 18 ? box(boat.x, boat.z, boat.yaw, ...extents.banks) : undefined;
      let best: { x: number; z: number } | undefined, most = 1e-6;
      const keep = (px: number, pz: number) => { const size = Math.hypot(px, pz); if (size > most) { most = size; best = { x: px, z: pz }; } };
      for (const [ahead, radius] of hull) {
        const a = x + u * ahead, b = z + v * ahead;
        for (const solid of bins.get(id(Math.floor(a / cell), Math.floor(b / cell))) ?? []) { const out = clear(solid, a, b, radius); if (out) keep(...out); }
        if (other) { const out = clear(other, a, b, radius); if (out) keep(...out); }
        // Slide off a rising bottom towards deeper water.
        const shoal = bed(a, b) - depth;
        if (shoal > 0) {
          const dx = bed(a + 2, b) - bed(a - 2, b), dz = bed(a, b + 2) - bed(a, b - 2), steep = Math.hypot(dx, dz);
          const back = Math.min(0.6, shoal * 0.6 + 0.05);
          if (steep > 1e-4) keep((-dx / steep) * back, (-dz / steep) * back);
          else keep(-Math.sign(ahead || 1) * u * back, -Math.sign(ahead || 1) * v * back);
        }
      }
      if (x < chart.left) keep(chart.left - x, 0);
      if (x > chart.right) keep(chart.right - x, 0);
      if (z < chart.top) keep(0, chart.top - z);
      if (z > chart.bottom) keep(0, chart.bottom - z);
      return best;
    },
  };
}
