import type * as T from 'three';
import type { Boat } from './detail.ts';
import { fingerWidth, piers, rubRailWidth } from './salt-spring.ts';

const { root: [x, z], end: [u, v], fingers } = piers.C;
const [station, northwest, southeast] = fingers.at(-1)!;
const dx = u - x, dz = v - z;
const span = Math.hypot(dx, dz);
const along = station + (fingerWidth + rubRailWidth + 18 * 0.3048) / 2 + 0.55;
const across = (southeast - northwest) / 2;
const length = 57 * 0.3048;
export const pilothouseBerth = {
  x: x + (along * dx + across * dz) / span,
  z: z + (along * dz - across * dx) / span,
};

export function placePilothouse(model: T.Object3D) {
  model.name = 'Pilothouse';
  model.position.set(pilothouseBerth.x, 0, pilothouseBerth.z);
  model.rotation.y = Math.atan2(-dx, -dz);
  // The GLB starts at the stern waterline with the bow along +X.
  model.translateX(-length / 2);
}

export const pilothouse: Boat = {
  name: 'Pilothouse',
  berth: pilothouseBerth,
  length,
  mid: new URL('./Pilothouse.mid.glb', import.meta.url).href,
  fullFrame: 'stern+X',
  full: new URL('./Pilothouse-world.glb', import.meta.url).href,
  place: placePilothouse,
};
