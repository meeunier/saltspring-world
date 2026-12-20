import { stands } from './data.ts';
import { slug } from '../businesses.ts';

export type Ground = (x: number, z: number) => number;

export const farms = stands.map(stand => ({
  ...stand,
  key: 'farm/' + slug(stand.name),
}));

// Away from mapped roads, face down the local slope so the counter stays level across the hillside.
export function standPose({ x, z, angle }: typeof farms[number], ground: Ground) {
  const dx = ground(x - 1, z) - ground(x + 1, z);
  const dz = ground(x, z - 1) - ground(x, z + 1);
  return { x, z, y: ground(x, z), angle: angle ?? Math.atan2(dx, dz) };
}

const local = farms.filter(({ x, z }) => x * x + z * z < 4120 ** 2);
export function standClearing(x: number, z: number) {
  return local.some(s => (s.x - x) ** 2 + (s.z - z) ** 2 < 11 ** 2);
}
