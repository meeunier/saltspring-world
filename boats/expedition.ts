import type { Boat } from './detail.ts';
const berth = { x: 520, z: 207 };

export const expedition: Boat = {
  name: 'Expedition yacht',
  length: 29.666,
  berth,
  mid: new URL('./expedition.mid.glb', import.meta.url).href,
  full: new URL('./expedition-map.glb', import.meta.url).href,
  fullFrame: 'centre+Z',
  place(model) {
    model.position.set(berth.x, 0, berth.z);
    model.rotation.y = -2.21;
  },
};

export function expeditionPose(aspect: number, overhead: boolean) {
  return overhead
    ? { ...berth, y: 0, r: Math.max(47, 40 / aspect), angle: -0.88, tilt: 1.49 }
    : { ...berth, y: 2.6, r: Math.max(32, 48 / aspect), angle: -0.52, tilt: 0.24 };
}
