import type { Boat } from './detail.ts';

import { sailboatFinger } from './harbour-floats.ts';

const [[a, b], [u, v]] = sailboatFinger;
export const sloopYaw = Math.atan2(u - a, v - b);
const x = a + 12 * Math.sin(sloopYaw) + 3.55 * Math.cos(sloopYaw);
const z = b + 12 * Math.cos(sloopYaw) - 3.55 * Math.sin(sloopYaw);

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
