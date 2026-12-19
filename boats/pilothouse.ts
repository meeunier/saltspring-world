import type * as T from 'three';
import type { Boat } from './detail.ts';
const length = 57 * 0.3048;
export const pilothouseBerth = { x: 314, z: 153 };

export function placePilothouse(model: T.Object3D) {
  model.name = 'Pilothouse';
  model.position.set(pilothouseBerth.x, 0, pilothouseBerth.z);
  model.rotation.y = 0.78;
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
