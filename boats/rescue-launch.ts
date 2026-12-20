import type { Boat } from './detail.ts';
import { heading, wharfLocal, wharfPoint } from '../waterfront/wharf-layout.ts';

const [, station] = wharfLocal(122.44, 396.27);
const [x, z] = wharfPoint(-(4.955 + 0.55 + 2.15), station);

export const rescueLaunch: Boat = {
  name: 'Rescue launch',
  length: 14.6,
  berth: { x, z },
  mid: new URL('./rescue-launch.mid.glb', import.meta.url).href,
  full: new URL('./rescue-launch-map.glb', import.meta.url).href,
  fullFrame: 'centre+Z',
  place(model) {
    model.position.set(x, 0, z);
    model.rotation.y = Math.PI - heading;
  },
};

export function rescueLaunchPose(aspect: number, overhead: boolean) {
  return overhead
    ? { x, z, y: 0, r: Math.max(35, 26 / aspect), angle: 0, tilt: 1.49 }
    : { x, z, y: 2.5, r: Math.max(17, 23 / aspect), angle: -2.78, tilt: 0.23 };
}
