import { site } from './layout.ts';

export const cycle = 64;
const radius = 0.78;
const quarter = (Math.PI * radius) / 2;
const straight = 3.84;
const half = 2 * quarter + straight;
export const stride = half / 15;

// Distance along the gravel outside reception. The two return bends let him
// change direction by walking instead of spinning on four planted feet.
export function track(distance: number) {
  const d = ((distance % (2 * half)) + 2 * half) % (2 * half);
  const s = d % half;
  const side = d < half ? 1 : -1;
  const bend = Math.min(s, half - s) / radius;
  const angle = Math.min(bend, Math.PI / 2);
  const x =
    side *
    (s < half / 2 ? -1 : 1) *
    (bend < Math.PI / 2 ? straight / 2 + radius * Math.cos(angle) : Math.abs(s - half / 2));
  const z = 6.13 + side * radius * Math.sin(angle);
  const yaw = (side > 0 ? 0 : Math.PI) + (s < half / 2 ? angle : Math.PI - angle);
  const c = Math.cos(site.office.yaw),
    sn = Math.sin(site.office.yaw);
  return {
    x: site.office.x + x * c + z * sn,
    z: site.office.z - x * sn + z * c,
    yaw: site.office.yaw + yaw,
  };
}

function smooth(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

// Times in seconds and cumulative strides along the path. In the gaps he
// looks down at the gravel, watches the court or sits by the porch.
const stretches = [
  { start: 7, end: 14, from: 0, to: 6 },
  { start: 19, end: 25, from: 6, to: 12 },
  { start: 30, end: 41, from: 12, to: 22 },
  { start: 49, end: 57, from: 22, to: 30 },
];

export function georgeAt(seconds: number) {
  const t = seconds % cycle;
  const { start, end, from, to } = stretches.find((s) => t < s.end + 1) ?? stretches.at(-1)!;
  // Ease the body into motion while the first paw is already lifting.
  // One stride takes the same time all the way through each stretch.
  const ramp = 0.85;
  const pace = (to - from) / (end - start - ramp);
  const elapsed = Math.min(end - start, Math.max(0, t - start));
  const edge = Math.min(elapsed, end - start - elapsed);
  const u = edge / ramp;
  const near = pace * (edge < ramp ? ramp * u * u * u * (1 - u / 2) : edge - ramp / 2);
  const distance = stride * (elapsed < (end - start) / 2 ? from + near : to - near);
  const step = from + (t - start - ramp / 2) * pace;
  const sit = 1 - smooth((t - 5.1) / 1.55) + smooth((t - 57.35) / 1.75);
  const inspect = smooth((t - 14.35) / 1.25) - smooth((t - 17.4) / 1.05);
  return { ...track(distance), t, distance, sit, walk: smooth(u), inspect, step, from, to };
}
