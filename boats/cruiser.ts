import type { Boat } from './detail.ts';
const length = 14.454;
export const cruiserYaw = -2.36;
const x = 300, z = 521;

export const cruiser: Boat = {
  name: 'Cruising sailboat',
  berth: { x, z },
  length,
  mid: new URL('./cruiser.mid.glb', import.meta.url).href,
  full: new URL('./cruiser-world.glb', import.meta.url).href,
  fullFrame: 'stern+X',
  place(model) {
    model.position.set(x, 0, z);
    model.rotation.y = cruiserYaw - Math.PI / 2;
    model.translateX(-length / 2);
  },
};
