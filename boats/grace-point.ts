import type { Design } from '@boat-catalog/map-fleet';
import { extents } from './extents.ts';

// Approximate float geometry. Occupancy and vessel types are illustrative.
type Point = [number, number];
const heading = .135;
const s = Math.sin(heading), c = Math.cos(heading);
function point(across: number, along: number): Point {
  return [149 + across * c + along * s, 612 - across * s + along * c];
}

export const graceFloats: { a: Point; b: Point; width: number }[] = [];
function segment(u: number, v: number, x: number, z: number, width = 2.7) {
  graceFloats.push({ a: point(u, v), b: point(x, z), width });
}
export const graceRamps = [
  { shore: [121, 3.25, 593], landing: point(-9, -8.2) },
  { shore: [243, 3.35, 584], landing: point(76, -5.5) },
];
segment(-9, -8.2, 0, 0);
segment(-9, -8.2, 5, -26, 2.3);
segment(0, 0, 43, 0);
segment(0, 0, 0, 80);
segment(22, 0, 22, 106);
segment(43, 0, 43, 104);
for (const v of [13, 23, 32, 41, 51, 64, 71]) segment(0, v, -11, v + 2.4, 1.35);

// Separate comb beside the breakwater. Its western fingers are longer.
segment(61, -7, 76, -5.5, 2.3);
segment(71, -6, 67, 32, 1.9);
for (const v of [5, 14, 23, 32]) {
  const u = 67 + (32 - v) * 4 / 38;
  segment(u - 11, v - 1.2, u + 9, v + 1, 1.45);
}

export const graceBerths: [number, number, number, Design][] = [];
function vessel(u: number, v: number, angle: number, key: Design) {
  graceBerths.push([...point(u, v), heading + angle, key]);
}

// Signed distances along each side indicate bow direction.
function alongside(u: number, side: number, boats: [number, Design][]) {
  for (const [station, key] of boats) {
    const offset = 1.35 + .6 + extents[key][2];
    vessel(u + side * offset, Math.abs(station), station < 0 ? Math.PI : 0, key);
  }
}
alongside(0, 1, [[10,'b3288'],[-21,'c25'],[31,'c27'],[-42,'r27'],[56,'banks'],[-74,'nt37']]);
alongside(22, -1, [[6,'dory'],[17,'c27'],[-28,'c30'],[40,'c25'],[-51,'dory'],[62,'hunter'],[-75,'c27'],[87,'c25']]);
alongside(22, 1, [[7,'dory'],[-17,'c27'],[27,'c25'],[-61,'c30'],[73,'c27'],[-88,'dory'],[100,'nt37']]);
alongside(43, -1, [[9,'nt32'],[21,'c30'],[-35,'oceanis38'],[51,'nt37'],[-65,'c30'],[80,'b3988'],[-98,'nt32']]);
alongside(43, 1, [[8,'dory'],[-19,'c27'],[32,'hunter'],[-46,'nt32'],[59,'c30'],[-76,'banks'],[97,'b4788']]);
// Two pairs rafted outside the eastern float.
export const raftedPairs = [
  { outer: point(52, 76), inner: point(43 + 1.95 + extents.banks[2], 76) },
  { outer: point(52, 97), inner: point(43 + 1.95 + extents.b4788[2], 97) },
];
graceBerths.push([...raftedPairs[0].outer, heading + Math.PI, 'nt37'],
  [...raftedPairs[1].outer, heading, 'b3988']);

for (const u of [2, 5.5, 9, 12.5, 18, 21.5, 25, 31, 35, 39, 43])
  vessel(u, [2, 9, 18, 31, 39].includes(u) ? -6 : -5.55, [2, 9, 18, 31, 39].includes(u) ? Math.PI : 0, u === 35 ? 'c25' : 'dory');
for (const v of [17, 21, 36, 39, 45, 56, 68, 76])
  vessel(-6.3, v, -Math.atan2(11, 2.4), 'dory');

for (const v of [16, 19.6, 25.35]) vessel(61, v, -Math.PI / 2 - .11, 'c27');
vessel(73, 26, Math.PI / 2 - .11, 'dory');
vessel(63, 35, -Math.PI / 2 - .11, 'c30');

// Dinghies along the short spur and the inside of the eastern fingers.
for (const distance of [4, 7, 11]) {
  const angle = Math.atan2(14, -17.8);
  vessel(-9 + distance * Math.sin(angle) + 2.3 * Math.cos(angle),
    -8.2 + distance * Math.cos(angle) - 2.3 * Math.sin(angle), angle, 'tender');
}
vessel(66, 6.9, Math.PI / 2 - .11, 'tender');
vessel(63, 6.6, Math.PI / 2 - .11, 'tender');

export const trawlerPose = { position: [570, 385] as Point, yaw: -2.34 };
