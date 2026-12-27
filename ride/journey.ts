import { east, south } from '../island/navigation.ts';
import { wrap } from './bike.ts';

export type Town = 'ganges' | 'fulford' | 'road';
export type Pose = { x: number; z: number; heading: number };

// Without the road between them, leaving either village on Fulford-Ganges Road
// skips the 14 km to the other.
const exits = {
  // Beyond the last bend south of Embe Bakery.
  ganges: { x: -172, z: 890, radius: 26, heading: 0 },
  // Where the avenue leaves the modelled hillside.
  fulford: { x: east - 236, z: south - 115.5, radius: 24, heading: -Math.PI / 2 },
};
export const arrivals: Record<'ganges' | 'fulford', Pose> = {
  // On the road beside the bakery, riding into town.
  ganges: { x: -127, z: 764, heading: 2.36 },
  fulford: { x: east - 165, z: south - 112.6, heading: 1.49 },
};

export function leaving(town: Town, { x, z, heading }: Pose, speed: number): 'ganges' | 'fulford' | undefined {
  if (town === 'road') return;
  const exit = exits[town];
  if (speed <= 0 || Math.hypot(x - exit.x, z - exit.z) > exit.radius) return;
  if (Math.abs(wrap(heading - exit.heading)) > 1.2) return;
  return town === 'ganges' ? 'fulford' : 'ganges';
}

// Each ground reads its own surfaces. Riders pass from one to the next where
// both agree, with a few metres of overlap so nobody flickers between them.
export function crossing(town: Town, { x, z }: { x: number; z: number }): Town {
  if (town === 'ganges') return z > 884 && x < 0 && x > -400 ? 'road' : town;
  const along = x - east;
  if (town === 'fulford') return along < -232 ? 'road' : town;
  if (along > -228 && Math.abs(z - south + 115) < 80) return 'fulford';
  return z < 872 && x < 0 ? 'ganges' : town;
}
