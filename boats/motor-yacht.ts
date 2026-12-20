import type { Boat } from './detail.ts';
import { station, width, yaw } from './government-dock.ts';
import { deckOverhang } from './harbour-floats.ts';

// Face town with 60 cm between the widest fitting and the deck.
const { x, z } = station(55, width / 2 + deckOverhang + 0.6 + 4.821);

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
