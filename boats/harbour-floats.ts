import { graceFloats } from './grace-point.ts';
import type { Design } from '@boat-catalog/map-fleet';
import type { Point } from '../model.ts';
import type { Float } from './salt-spring.ts';
import { extents } from './extents.ts';
import { end as governmentEnd, width as governmentWidth } from './government-dock.ts';
import { firstPile, floatEnd, wharfPoint } from '../waterfront/wharf-layout.ts';

export type JettySpec = readonly [points: readonly Point[], width?: number];
export type FingerSpec = readonly [
  a: Point,
  b: Point,
  count: number,
  side: 1 | -1,
  length: number,
  slant?: number,
];

// dock() renders a deck plank 8 cm wider than the nominal float width.
export const deckOverhang = 0.04;
export const fingerDockWidth = 1.22;
export const defaultJettyWidth = 2.7;

export const gangesJetties: readonly JettySpec[] = [
  [
    [
      [-16, 244],
      [-25, 124],
    ],
  ],
  [
    [
      [-16, 244],
      [28, 242],
      [74, 265],
      [110, 262],
    ],
  ],
  [
    [
      [29, 253],
      [17, 120],
    ],
  ],
  [
    [
      [76, 280],
      [53, 145],
      [39, 117],
    ],
  ],
  [
    [
      [116, 300],
      [97, 152],
    ],
    5.3,
  ],
  [
    [
      [-39, 130],
      [-7, 126],
    ],
  ],
];

export const gangesFingers: readonly FingerSpec[] = [
  [[-24, 136], [-16, 238], 18, -1, 11],
  [[-24, 136], [-16, 238], 18, 1, 11],
  [[22, 166], [28, 237], 10, -1, 14, -0.44],
  [[52, 137], [73, 253], 14, -1, 20, -0.48],
];

// Opposite sides of the fourth finger on the outer Ganges pier.
export const sailboatFinger = fingerSegments(gangesFingers[3])[3];

// Public floats at Rainbow Road and the smaller basin north of the seaplane pier.
export const townJetties: readonly JettySpec[] = [
  [
    [
      [-36, 339],
      [41, 335],
    ],
  ],
  [
    [
      [17, 336],
      [15, 319],
      [46, 316],
    ],
  ],
  [
    [
      [-20, 357],
      [21, 361],
    ],
  ],
  [
    [
      [84, 409],
      [116, 345],
      [61, 334],
    ],
  ],
  [
    [
      [109, 365],
      [59, 355],
    ],
  ],
  [
    [
      [100, 385],
      [58, 377],
    ],
  ],
];

// L-shaped service float wrapping the west end of the government wharf.
export const wharfServiceFloats: readonly Float[] = [
  [wharfPoint(-2.55, -1.4), wharfPoint(-2.55, 16.35), 4],
  [wharfPoint(-15, 18.25), wharfPoint(10, 18.25), 3.8],
];

export const governmentPierJetty: JettySpec = [[firstPile, governmentEnd, [171, 344]], governmentWidth];

export const governmentExtraFloats: readonly Float[] = [
  [floatEnd, firstPile, governmentWidth],
  [[165.1, 406.4], [157.4, 401.8], 2.7],
  [[170.55, 402.42], [154.35, 392.7], 2.1],
  [[184.34, 379.43], [167.28, 369.19], 1.7],
];

const southJetties: JettySpec[] = graceFloats.map(({ a, b, width }) => [[a, b], width]);

// Named float faces referenced directly by dock-relative berths.
export const gangesWestPier: Float = jettySegments(gangesJetties[0])[0];
export const gangesMidPier: Float = jettySegments(gangesJetties[2])[0];
export const gangesOuter: Float = jettySegments(gangesJetties[4])[0];
export const gangesNorth: Float = jettySegments(gangesJetties[5])[0];
export const rainbowMain: Float = jettySegments(townJetties[0])[0];
export const rainbowNorth: Float = jettySegments(townJetties[1])[1];
export const townNorth: Float = jettySegments(townJetties[3])[1];
export const townMid: Float = jettySegments(townJetties[4])[0];
export const townSouth: Float = jettySegments(townJetties[5])[0];
export const governmentOuter: Float = jettySegments(governmentPierJetty)[0];

export function jettySegments([points, width = defaultJettyWidth]: JettySpec): Float[] {
  const segments: Float[] = [];
  for (let i = 1; i < points.length; i++) segments.push([points[i - 1], points[i], width]);
  return segments;
}

export function jettyPilings([points]: JettySpec): Point[] {
  const posts: Point[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 16);
    for (let j = 0; j < count; j++) {
      posts.push([a[0] + ((b[0] - a[0]) * j) / count, a[1] + ((b[1] - a[1]) * j) / count]);
    }
  }
  return posts;
}

export function fingerSegments([a, b, count, side, length, slant = 0]: FingerSpec): Float[] {
  const dx = (b[0] - a[0]) / count,
    dz = (b[1] - a[1]) / count;
  const yaw = Math.atan2(dx, dz) + (side * Math.PI) / 2 + slant;
  const u = Math.sin(yaw),
    v = Math.cos(yaw);
  const segments: Float[] = [];
  for (let j = 0; j < count; j += 2) {
    const x = a[0] + j * dx,
      z = a[1] + j * dz;
    segments.push([[x, z], [x + u * length, z + v * length], fingerDockWidth]);
  }
  return segments;
}

export const harbourFloats: readonly Float[] = [
  ...gangesJetties.flatMap(jettySegments),
  ...gangesFingers.flatMap(fingerSegments),
  ...townJetties.flatMap(jettySegments),
  ...wharfServiceFloats,
  ...jettySegments(governmentPierJetty),
  ...governmentExtraFloats,
  ...southJetties.flatMap(jettySegments),
];

export const harbourPilings: readonly [x: number, z: number, radius: number][] = [
  ...[...gangesJetties, ...townJetties, governmentPierJetty, ...southJetties]
    .flatMap(jettyPilings)
    .map(([x, z]): [number, number, number] => [x, z, 0.29]),
  ...[0, 14].map((z): [number, number, number] => {
    const [x, v] = wharfPoint(-4.75, z);
    return [x, v, 0.205];
  }),
];

// Position a hull directly against a floating dock face using its exact catalog extents.
// Positive side is the clockwise normal (-dz, dx) in plan.
// When sideTie is true, facing (+1 / -1) points the bow along / opposite the segment.
// When sideTie is false, facing (+1 / -1) points the bow away from / toward the dock.
export function berthAt(
  [[ax, az], [bx, bz], width]: Float,
  station: number,
  side: 1 | -1,
  facing: 1 | -1,
  key: Design,
  { sideTie = true, clearance = 0.55 }: { sideTie?: boolean; clearance?: number } = {},
): [number, number, number, Design] {
  const span = Math.hypot(bx - ax, bz - az);
  const dx = (bx - ax) / span,
    dz = (bz - az) / span;
  const nx = -side * dz,
    nz = side * dx;
  const [bow, stern, halfBeam] = extents[key];
  const hx = sideTie ? facing * dx : facing * nx;
  const hz = sideTie ? facing * dz : facing * nz;
  const projection = sideTie ? halfBeam : facing < 0 ? bow : stern;
  const offset = width / 2 + deckOverhang + projection + clearance;
  return [ax + dx * station + nx * offset, az + dz * station + nz * offset, Math.atan2(hx, hz), key];
}
