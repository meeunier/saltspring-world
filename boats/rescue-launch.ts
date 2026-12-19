import type { Boat } from './detail.ts';
const x = 280, z = 482;

export const rescueLaunch: Boat = {
  name: 'Rescue launch',
  length: 14.6,
  berth: { x, z },
  mid: new URL('./rescue-launch.mid.glb', import.meta.url).href,
  full: new URL('./rescue-launch-map.glb', import.meta.url).href,
  fullFrame: 'centre+Z',
  place(model) {
    model.position.set(x, 0, z);
    model.rotation.y = -2.25;
  },
};

export function rescueLaunchPose(aspect: number, overhead: boolean) {
  return overhead
    ? { x, z, y: 0, r: Math.max(35, 26 / aspect), angle: 0, tilt: 1.49 }
    : { x, z, y: 2.5, r: Math.max(17, 23 / aspect), angle: -2.78, tilt: 0.23 };
}
