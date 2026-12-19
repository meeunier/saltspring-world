import type { Boat } from './detail.ts';

export const sloopYaw = -2.2;
const x = 260, z = 332;

export const sloop: Boat = {
  name: 'Sloop',
  length: 15.24,
  berth: { x, z },
  mid: new URL('./sloop.mid.glb', import.meta.url).href,
  full: new URL('./sloop-map.glb', import.meta.url).href,
  fullFrame: 'centre+Z',
  place(model) {
    model.position.set(x, 0, z);
    model.rotation.y = sloopYaw;
  },
};
