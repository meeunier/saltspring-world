import { east, south } from '../island/navigation.ts';
import { wrap } from './bike.ts';

export type Town = 'ganges' | 'fulford';
export type Pose = { x: number; z: number; heading: number };

// The middle of the island has no street-level scenery. Leaving either village
// on Fulford-Ganges Road skips the 14 km between them.
const exits = {
  // Beyond the last bend south of Embe Bakery.
  ganges: { x: -172, z: 890, radius: 26, heading: 0 },
  // Where the avenue leaves the modelled hillside.
  fulford: { x: east - 236, z: south - 115.5, radius: 24, heading: -Math.PI / 2 },
};
export const arrivals: Record<Town, Pose> = {
  // On the road beside the bakery, riding into town.
  ganges: { x: -127, z: 764, heading: 2.36 },
  fulford: { x: east - 165, z: south - 112.6, heading: 1.49 },
};

export function leaving(town: Town, { x, z, heading }: Pose, speed: number): Town | undefined {
  const exit = exits[town];
  if (speed <= 0 || Math.hypot(x - exit.x, z - exit.z) > exit.radius) return;
  if (Math.abs(wrap(heading - exit.heading)) > 1.2) return;
  return town === 'ganges' ? 'fulford' : 'ganges';
}
