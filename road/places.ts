import type { ShoreStop } from '../waterfront/stops.ts';
import { east, south } from '../island/navigation.ts';

// Where each landmark stands: the corner it is drawn from, the way it faces
// and the height of its floor. Small enough to load with the map's menu.
export type Site = {
  name: string;
  key: string;
  at: [number, number];
  yaw: number;
  ground: number;
  // In the building's own frame: what to look at, and from where.
  view: { x: number; y: number; z: number; turn: number; tilt: number; width: number; min: number };
};
const site = (s: Site) => s;
export const sites = {
  hall: site({
    name: 'Fulford Hall', key: 'fulford-hall', at: [2388.2, 9493.4], yaw: Math.atan2(-0.399, 0.917), ground: 14.6,
    view: { x: 17, y: 4.2, z: -4, turn: -0.42, tilt: 0.17, width: 40, min: 34 },
  }),
  fire: site({
    name: 'Fulford fire hall', key: 'fulford-fire-hall', at: [1846.2, 9292.5], yaw: Math.atan2(0.405, -0.914), ground: 13,
    view: { x: -10, y: 2.6, z: 8, turn: 0.42, tilt: 0.12, width: 32, min: 31 },
  }),
  mary: site({
    name: 'St Mary’s Church', key: 'st-marys-church', at: [2440.2, 9550.9], yaw: Math.atan2(0.3, -0.954), ground: 12.3,
    view: { x: 0.5, y: 5.2, z: 5, turn: 0.56, tilt: 0.03, width: 22, min: 25 },
  }),
  paul: site({
    name: 'St Paul’s Church', key: 'st-pauls-church', at: [2945.7, 9514.3], yaw: Math.atan2(0.88, 0.474), ground: 9.5,
    view: { x: 3.5, y: 5.6, z: 8, turn: 0.42, tilt: 0.05, width: 20, min: 25 },
  }),
  burgoyne: site({
    name: 'Burgoyne United Church', key: 'burgoyne-church', at: [528, 8373.1], yaw: Math.atan2(0.342, -0.94), ground: 23.8,
    view: { x: -3.5, y: 4.2, z: 6, turn: 0.5, tilt: 0.15, width: 17, min: 21 },
  }),
};

export function frame({ at: [ox, oz], yaw }: Site) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return (x: number, z: number): [number, number] => [ox + x * c + z * s, oz - x * s + z * c];
}

const y = (place: Site) => place.ground + place.view.y;
// The first stop looks up the valley. Leaving a building comes back to it.
export const roadStops: ShoreStop[] = [
  { label: 'The valley', name: 'Burgoyne Valley', key: 'burgoyne-valley', x: 1330, y: 14, z: 8860, angle: 1.05, tilt: 0.42, width: 700, min: 640 },
  ...[sites.burgoyne, sites.fire, sites.hall, sites.mary, sites.paul].map((place) => {
    const { view } = place, [x, z] = frame(place)(view.x, view.z);
    return { label: place.name, name: place.name, key: place.key, x, y: y(place), z, angle: place.yaw + view.turn, tilt: view.tilt, width: view.width, min: view.min,
      hit: [x, y(place), z, 10, 9, 10] as [number, number, number, number, number, number] };
  }),
];

// Fulford-Ganges Road in long strides, enough to tell when someone is near it.
const route = [[-172, 890], [60, 1340], [155, 1554], [396, 2005], [554, 2420], [909, 2846], [1500, 2979], [1762, 3243], [1635, 3794],
  [1180, 4292], [1480, 5000], [1520, 5419], [1425, 5889], [1395, 6624], [900, 7000], [207, 7078], [-42, 7657], [144, 7961], [528, 8395],
  [1216, 8797], [1846, 9250], [2440, 9522], [2946, 9545], [3312, 9634]];
// Ganges and Fulford own their streets, up to where each hands over to the road.
export function nearRoad(x: number, z: number, reach = 500) {
  if (z < 872 || Math.hypot(x - east, z - south) < 500) return false;
  return route.slice(1).some(([u, v], i) => {
    const [a, b] = route[i], dx = u - a, dz = v - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a - t * dx, z - b - t * dz) < reach;
  });
}
