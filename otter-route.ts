import * as T from 'three';
import { otterView } from './otter-camera.ts';
import { swell } from './sea.ts';
import { lifetime, impactDuration, type SwimTrack } from './otter-wake.ts';

type Point = [number, number];
const { smoothstep, lerp } = T.MathUtils;
const deck = 0.712;

// Within 195 m the Water mesh has uniform cells. Interpolate its actual
// triangles: a few centimetres of error can cover the eyes on a small animal.
export function waterHeight(x: number, z: number, seconds: number) {
  const size = 300 / 72;
  const a = Math.floor(x / size) * size,
    b = Math.floor(z / size) * size;
  const u = (x - a) / size,
    v = (z - b) / size;
  const east = swell(a + size, b, seconds),
    south = swell(a, b + size, seconds);
  return u + v <= 1
    ? swell(a, b, seconds) * (1 - u - v) + east * u + south * v
    : swell(a + size, b + size, seconds) * (u + v - 1) + east * (1 - v) + south * (1 - u);
}

function path(points: Point[]) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)));
  curve.arcLengthDivisions = 600;
  return curve;
}

// The outer edge of the wide angled float, measured from its elbow.
const along = 18 / Math.hypot(18, 38),
  across = 38 / Math.hypot(18, 38);
function edge(s: number, offset: number): Point {
  return [69 + s * along + (2.34 + offset) * across, 51 - s * across + (2.34 + offset) * along];
}

const jumpTime = 0.66,
  contact = 0.58,
  climbTime = 0.94;
const ramp = 0.54;
export const otters = [
  { start: [otterView.x, otterView.z], speed: 2.65, wait: 1.25, lane: 0, tone: 1, phase: 0 },
  { start: [43.73, 51.63], speed: 2.43, wait: 2.44, lane: -1, tone: 0.77, phase: 2.18 },
  { start: [45.86, 50.18], speed: 2.83, wait: 0.67, lane: 1, tone: 1.3, phase: 3.56 },
] as const;

function route(member: (typeof otters)[number]) {
  const { lane, speed, wait } = member;
  const start: Point = [...member.start];
  const stages: {
    kind: 'run' | 'jump' | 'swim' | 'climb';
    curve: T.CatmullRomCurve3;
    duration: number;
    pause: number;
  }[] = [];
  function run(points: Point[], pause = 0, stop = false) {
    const curve = path(points);
    stages.push({
      kind: 'run',
      curve,
      duration: pause + curve.getLength() / speed + ramp * (stop ? 1 : 0.5),
      pause,
    });
  }
  function swim(points: Point[]) {
    stages.push({ kind: 'jump', curve: path(points.slice(0, 2)), duration: jumpTime, pause: 0 });
    const water = path(points.slice(1, -1));
    stages.push({
      kind: 'swim',
      curve: water,
      duration: water.getLength() / (lane > 0 ? 1.83 : 1.62),
      pause: 0,
    });
    stages.push({ kind: 'climb', curve: path(points.slice(-2)), duration: climbTime, pause: 0 });
  }

  // Swim around the outer floats, clear of the raised rub rails.
  const first: Point = [59.6 + 1.42 * lane, 53.38 - 0.04 * lane];
  const west: Point = [31 + 1.6 * lane, 53.84 - 0.045 * lane];
  const bend = 10.7 + 1.38 * lane;
  const east = 5.6 + 1.38 * lane;
  run(
    [start, [52, 50.8 - 0.52 * lane], [57 + lane, 51 - 0.32 * lane], [first[0] - 0.38, 51.85], first],
    wait,
  );
  swim([
    first,
    [first[0] + 0.44, first[1] + 1.69],
    [60.27 + 1.42 * lane, 55.96],
    [60.1 + 1.42 * lane, 57],
    [57.2 + lane, 60.8 + (lane < 0 ? 1.56 : lane * 0.77)],
    [51, 63.7 + (lane < 0 ? 3 : 1.52 * lane)],
    [43, 64.55 + (lane < 0 ? 3.84 : 2.05 * lane)],
    [35.6, 64 + (lane < 0 ? 3.6 : 1.67 * lane)],
    [31 + lane, 61.4 + 1.37 * Math.abs(lane)],
    [30.8 + 1.6 * lane, 58.2],
    [west[0], 56.1],
    [west[0], west[1] + 1.34],
    west,
  ]);
  run(
    [
      west,
      [west[0], west[1] - 0.64],
      [31.7 + 1.6 * lane, 52.4],
      [34.3 + 1.25 * lane, 51.88 + 0.41 * lane],
      [45, 51.1 - 0.46 * lane],
      [52, 50.8 - 0.52 * lane],
      [61, 50.65 - 0.48 * lane],
      [65, 50.94],
      [68, 50.65],
      [69.3, 49],
      [71, 45],
      edge(8 + lane, -2.38 + 0.34 * lane),
      edge(bend, -1.38),
      edge(bend, -0.16),
    ],
    lane < 0 ? 0.84 : lane > 0 ? 0.43 : 0.68,
  );
  const outer: Point[] =
    lane < 0
      ? [
          [83, 43.5], [88, 41],
          [90, 35],
          [97, 25],
          [99, 16],
          [97, 12],
          [95.6, 9],
          [95.1, 6],
          [97, 5.3],
          [101, 11],
          [102, 22],
          [94, 34],
          [87, 39],
        ]
      : lane > 0
        ? [
            [83, 41], [88, 39.5],
            [93, 30],
            [96, 24],
            [101, 17],
            [99, 9],
            [91, 4],
            [86, 6],
            [89, 9],
            [94, 11],
            [96, 17],
            [94, 25],
            [89, 33],
            [87, 39.8],
          ]
        : [
            [82, 42],
            [88, 40],
            [93, 28],
            [96.5, 19],
            [96.4, 13.4],
            [93.3, 10.4],
            [89.3, 8.9],
            [90.4, 6.8],
            [96.7, 9.7],
            [99.1, 20],
            [94.4, 29],
            [88, 38.4],
          ];
  swim([
    edge(bend, -0.16),
    edge(bend, 1.59),
    edge(bend, 2.85),
    ...outer,
    edge(east, 2.4),
    edge(east, 0.76),
    edge(east, -0.58),
  ]);
  const home: Point[] =
    lane < 0
      ? [
          [45, 52.31],
          [39, 52.37],
          [37.8, 52.04],
          [38.1, 51.61],
          [39, 51.54],
          [42, 51.67],
        ]
      : lane > 0
        ? [
            [47, 50.86],
            [45, 50.37],
            [44.51, 49.89],
            [44.77, 49.69],
            [45.42, 49.96],
          ]
        : [
            [45, 51.82],
            [42, 51.78],
            [41.5, 51.62],
            [41.26, 51.12],
            [41.52, 50.65],
            [42.1, 50.51],
            [44, 51.14],
          ];
  run(
    [
      edge(east, -0.58),
      edge(east, -1.12),
      edge(4, -1.95),
      [69.55, 49.7],
      [68.15, 50.9],
      [66, 51.26],
      [58, 51.68],
      [51, 51.64],
      ...home,
      start,
    ],
    0.72,
    true,
  );
  return stages;
}
const routes = otters.map(route);
const duration = (stages: ReturnType<typeof route>) => stages.reduce((sum, s) => sum + s.duration, 0);
export const circuit = duration(routes[0]);
// Let the longer open-water leg absorb the different running and resting
// times. Everyone gets back together without drifting apart on later laps.
for (const stages of routes.slice(1)) {
  const leg = stages.findLast((s) => s.kind === 'swim')!;
  leg.duration += circuit - duration(stages);
}

export function otterMotion(seconds: number, position: T.Vector3, forward: T.Vector3, index = 0, sample = waterHeight) {
  const stages = routes[index],
    { speed, phase: offset } = otters[index];
  let t = seconds % circuit;
  let stage = stages[0];
  let track: SwimTrack | undefined;
  for (const part of stages) {
    stage = part;
    // Keep the clock for the most recent swim running through the climb.
    if (part.kind === 'swim' && t < part.duration + lifetime) {
      track = { curve: part.curve, duration: part.duration, elapsed: t, phase: offset };
    }
    if (t < part.duration) break;
    t -= part.duration;
  }
  const { curve, kind, duration, pause } = stage;
  const time = Math.max(0, t - pause),
    left = duration - t;
  const stopping = stage === stages.at(-1);
  const pace = Math.min(1, time / ramp, stopping ? left / ramp : 1);
  const distance = speed * (time < ramp ? (time * time) / (2 * ramp) : time - ramp / 2);
  const phase = distance / 1.045;
  const fraction =
    kind === 'run'
      ? stopping && left < ramp
        ? 1 - (speed * left * left) / (2 * ramp * curve.getLength())
        : distance / curve.getLength()
      : t / duration;
  const u = T.MathUtils.clamp(fraction, 0, 1);
  curve.getPointAt(u, position);
  curve.getTangentAt(u, forward);
  const water = kind === 'run' ? 0 : sample(position.x, position.z, seconds);
  const surface = water - 0.229 + 0.009 * Math.sin(7 * (seconds + offset));
  let pitch = 0,
    swim = 0,
    flight = 0,
    splash = -1,
    wet = 0;
  position.y = deck;
  if (kind === 'jump') {
    // Ballistic centre of mass. Tuck the front paws and tip nose first.
    position.y += 1.87 * t - 4.905 * t * t;
    pitch = 0.34 * Math.sin(Math.PI * u) - 0.83 * smoothstep(u, 0.24, 1);
    flight = 1;
    splash = t - contact;
    wet = smoothstep(u, 0.74, 1);
  } else if (kind === 'swim') {
    const surfaceBlend = smoothstep(t, 0, 0.58);
    position.y =
      lerp(deck + 1.87 * jumpTime - 4.905 * jumpTime ** 2, surface, surfaceBlend) -
      0.23 * Math.sin(Math.PI * Math.min(1, t / 0.58));
    pitch = -0.83 * (1 - smoothstep(t, 0, 0.42));
    swim = smoothstep(t, 0, 0.35);
    flight = 1 - swim;
    splash = t + jumpTime - contact;
    wet = 1;
  } else if (kind === 'climb') {
    swim = 1 - smoothstep(u, 0, 0.51);
    pitch = 0.68 * Math.sin(Math.PI * smoothstep(u, 0, 0.79));
    position.y =
      lerp(surface, deck, smoothstep(u, 0, 0.665)) + 0.142 * Math.sin(Math.PI * smoothstep(u, 0, 0.96));
    wet = 1;
  } else {
    if (!stopping) flight = 1 - smoothstep(left, 0, 0.17);
    wet = 1 - smoothstep(t, 0, 10);
    if (stage === stages[0]) wet = 0;
  }
  let entry: T.Vector3 | undefined;
  if (splash >= 0 && splash < impactDuration) {
    const jump = kind === 'jump' ? stage : stages[stages.indexOf(stage) - 1];
    entry = jump.curve.getPointAt(1);
    entry.addScaledVector(jump.curve.getTangentAt(1), 0.22);
  }
  // Pan towards a side view before the leap. Follow the change in waterline
  // smoothly, letting the animal rise and fall within the frame.
  const sinceJump =
    kind === 'jump' ? t : kind === 'swim' ? t + jumpTime : kind === 'run' && !stopping ? -left : -10;
  const pan = smoothstep(sinceJump, -1.65, -0.06) * (1 - smoothstep(sinceJump, 0.74, 2.7));
  const low = kind === 'climb' ? 1 - smoothstep(u, 0, 0.66) : smoothstep(sinceJump, 0.12, 0.92);
  const close = kind === 'swim' ? smoothstep(t, 1.05, 3.5) * smoothstep(left, 0.15, 2.3) : 0;
  const rising = kind === 'climb' ? Math.sin(Math.PI * u) ** 2 : 0;
  const follow = {
    angle: pan * (position.x < 70 ? 0.93 : -0.84),
    height: -0.84 * low - 0.073 * rising,
    pullback: pan * 0.82 - 0.51 * close + 0.63 * rising,
    dx: forward.x * close * 0.21,
    dz: forward.z * close * 0.21,
  };
  return {
    kind,
    track,
    deckOffset: deck - position.y,
    follow,
    entryX: entry?.x ?? 0,
    entryZ: entry?.z ?? 0,
    speed: kind === 'run' ? pace * (1 - flight) : 0,
    phase,
    pitch,
    swim,
    flight,
    splash,
    wet,
    time: t,
    progress: u,
  };
}
