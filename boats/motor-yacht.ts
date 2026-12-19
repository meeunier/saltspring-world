import type { Boat } from './detail.ts';
const x = 430, z = 146, yaw = -2.3;

export const motorYacht: Boat = {
  name: 'Motor yacht',
  length: 46.28,
  berth: { x, z },
  mid: new URL('./motor-yacht.mid.glb', import.meta.url).href,
  full: new URL('./motor-yacht-map.glb', import.meta.url).href,
  fullFrame: 'centre+Z',
  place(model) {
    model.position.set(x, 0, z);
    model.rotation.y = yaw;
  },
};
