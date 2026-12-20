import type { Boat } from './detail.ts';
import { deckOverhang, sailboatFinger } from './harbour-floats.ts';

const [[a, b], [u, v], width] = sailboatFinger;
const offset = width / 2 + deckOverhang + 2.316 + 0.55;
const length = 14.454;
export const cruiserYaw = Math.atan2(u - a, v - b) + Math.PI;
const x = a - 13.9 * Math.sin(cruiserYaw) + offset * Math.cos(cruiserYaw);
const z = b - 13.9 * Math.cos(cruiserYaw) - offset * Math.sin(cruiserYaw);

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
