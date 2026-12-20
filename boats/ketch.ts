import type * as T from 'three';
import type { Boat } from './detail.ts';

import { piers } from './salt-spring.ts';

const { root: [x, z], end: [u, v] } = piers.B;
const yaw = Math.atan2(v - z, x - u);
const length = 31;
export const berth = {
  x: (x + u) / 2 - 4.85 * Math.sin(yaw),
  z: (z + v) / 2 - 4.85 * Math.cos(yaw),
};

export function placeKetch(model: T.Object3D) {
  model.name = 'Ketch';
  model.position.set(berth.x, 0, berth.z);
  model.rotation.y = yaw + Math.PI;
  // The GLB origin is at the stern waterline. +X points toward the bow.
  model.translateX(-length / 2);
}

export const ketch: Boat = {
  name: 'Ketch',
  berth,
  length,
  mid: new URL('./Ketch.mid.glb', import.meta.url).href,
  fullFrame: 'stern+X',
  full: new URL('./Ketch-world.glb', import.meta.url).href,
  place: placeKetch,
};
