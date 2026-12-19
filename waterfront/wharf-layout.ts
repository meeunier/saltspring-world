import type { Point } from '../model';

// CRD 2025 aerial. Origin at the northwest corner of the asphalt.
// Local X follows the working face southeast, Z points back towards Mouat's.
export const heading = Math.atan2(0.618, 0.786);
export const deck = 4.1;
const east = 131.3, south = 398.15;
const cos = Math.cos(heading), sin = Math.sin(heading);
export function wharfPoint(x: number, z: number): Point {
  return [east + x * cos - z * sin, south + x * sin + z * cos];
}

export function wharfLocal(x: number, z: number): Point {
  return [(x - east) * cos + (z - south) * sin, (z - south) * cos - (x - east) * sin];
}

export const apron: Point[] = [
  [0, 0],
  [42.6, 0],
  [42.6, 18.6],
  [40.2, 21.5],
  [44.6, 27],
  [48, 32],
  [48, 49],
  [34, 49],
  [34, 30],
  [22.6, 28.5],
  [14.6, 19],
  [11.7, 19],
  [11.7, 16],
  [0, 16],
];

// Only the straight road approach overlaps the dry-ground walk zone.
export function onWharfApproach(x: number, z: number) {
  const [u, v] = wharfLocal(x, z);
  return u >= apron[7][0] && u <= apron[6][0] && v >= apron[5][1] && v <= apron[6][1];
}

export const station = { x: 35, z: 11.6, width: 7.75, depth: 12 };
export const store = { x: 26.2, z: 7.6, width: 3.7, depth: 12.3 };
export const stationRoof = {
  rise: 1.86,
  overhang: 0.48,
  depth: station.depth + 1.1,
};
export const storeRoof = { width: store.width + 0.33, depth: store.depth + 0.36 };
export const hinge = wharfPoint(41, 0.65);
// End of the existing breakwater float, short of the first pile.
export const floatEnd: Point = [166.1, 409.85];
export const firstPile: Point = [169, 405];
export const landing: Point = [167.3, 407.85];
