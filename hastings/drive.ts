import { projection, segments, type Point, type Road } from '../roads/network.ts';

// Estimated from the filmed exit and marked aerial, in local east/south
// metres. The public gate and upper parking approach are from OSM.
export const fork: Point = [-104, -322];
export const court: Point = [-5, -274];

// Grade the roadbed through the coarse terrain ridge. Heights tie into the
// existing entrance, the gravel court and the upper lot at each end.
type Profile = [Point, number][];
const profile: Profile = [
  [fork, 11.4],
  [[-96, -321], 11.95],
  [[-82, -318.5], 13.0],
  [[-65, -314.5], 14.5],
  [[-51, -310], 15.9],
  [[-39, -305], 17.1],
  [[-27, -298], 17.7],
  [[-15, -288], 17.2],
  [[-8, -281], 16.35],
  [court, 15.65],
  [[-5, -268], 15.5],
  [[-8, -260], 16.15],
  [[-15, -249], 17.6],
  [[-24, -235], 19.25],
  [[-32, -225], 20],
];
export const receptionDrive = profile.map(([point]) => point);

const uphill: Profile = [
  [fork, 11.4],
  [[-101, -311], 11.8],
  [[-97.8, -303.4], 12.5],
  [[-79.4, -290.5], 15.1],
  [[-69.2, -266.7], 18.3],
  [[-56.5, -244.6], 20],
];

export function gradeDrive(x: number, z: number, h: number) {
  if (x < -116 || x > 7 || z < -334 || z > -213) return h;
  return grade(profile, x, z, grade(uphill, x, z, h));
}

function grade(profile: Profile, x: number, z: number, h: number) {
  let distance = 12, level = h;
  for (let i = 1; i < profile.length; i++) {
    const [[a, b], start] = profile[i - 1], [[u, v], end] = profile[i];
    const dx = u - a, dz = v - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - a - t * dx, z - b - t * dz);
    if (d < distance) {
      level = start + t * (end - start);
      distance = d;
    }
  }
  const blend = Math.max(0, (distance - 5.5) / 6.5);
  return level + (h - level) * blend * blend * (3 - 2 * blend);
}

export const pastureFence: Point[] = [
  [-118, -341], [-110, -331.8], [-102, -325.8], [-95, -324.9],
  [-81, -322.4], [-64, -318.4], [-50, -313.9], [-37, -308.6],
  [-25, -301.5], [-16, -294], [7, -301], [25, -380], [17, -398],
];

const parkingDrive: Point[] = [[-121.3, -338.1], [-115, -331], ...uphill.map(([point]) => point)];
const lanes = segments([parkingDrive, receptionDrive].map(path => ({ kind: 'service', path })))
  .filter(s => s[6] > 0);

// The orbit camera clears the full canopy. Keep the widest crowns plus
// its approach margin outside the centre line, including on the bends.
export function roadsideHeight(x: number, z: number, height: number) {
  if (x < -144 || x > 18 || z < -360 || z > -201) return height;
  for (const lane of lanes) height = Math.min(height, (projection(lane, x, z) + 0.1) * 1.72);
  return Math.max(3, height);
}

export function estateRoads(roads: Road[]): Road[] {
  return roads.flatMap((road) => {
    const { path, kind } = road;
    if (kind !== 'service' || path[0][0] !== -128.9 || path[0][1] !== -342.3) return [road];
    // Both routes share one entrance. The reception lane turns left at
    // the sign, the parking branch continues uphill through the trees.
    return [
      { kind, path: [...path.slice(0, 2), ...parkingDrive] },
      { kind, path: receptionDrive },
    ];
  });
}
