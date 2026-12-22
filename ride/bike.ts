// Metres, seconds and radians. Heading 0 faces +Z and grows towards +X, as in walk/.
export type Surface = 'paved' | 'gravel' | 'grass';
export type Ground = {
  height: (x: number, z: number) => number;
  // Undefined outside the mapped streets, lots and paths.
  surface: (x: number, z: number) => Surface | undefined;
  move: (x: number, z: number, toX: number, toZ: number) => { x: number; z: number; blocked: boolean };
};
export type Pedals = { forward: number; right: number; sprint?: boolean; wheelie?: boolean };
export type Bike = {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  steer: number;
  lean: number;
  pitch: number;
  wheelie: number;
  crank: number;
  wheel: number;
  blocked: boolean;
};

export const WHEELBASE = 1.08;
export const WHEEL_RADIUS = 0.345;
// 40 km/h, or 50 with Shift held.
export const TOP_SPEED = 40 / 3.6;
export const SPRINT_SPEED = 50 / 3.6;
// The motor eases off to this in a full turn, so corners stay tight.
const CORNER_SPEED = 7.5;
const REVERSE_SPEED = 1.5;
const GRIP = 4.2;
const pace: Record<Surface, number> = { paved: 1, gravel: 0.8, grass: 0.52 };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

export function parked(x: number, z: number, heading: number, ground: Ground): Bike {
  return {
    x, y: ground.height(x, z), z, heading,
    speed: 0, steer: 0, lean: 0, pitch: slope(x, z, heading, ground), wheelie: 0, crank: 0, wheel: 0, blocked: false,
  };
}

// Angle between the tyre contacts, positive uphill.
function slope(x: number, z: number, heading: number, ground: Ground) {
  const u = (Math.sin(heading) * WHEELBASE) / 2, v = (Math.cos(heading) * WHEELBASE) / 2;
  return clamp(Math.atan2(ground.height(x + u, z + v) - ground.height(x - u, z - v), WHEELBASE), -0.45, 0.45);
}

export function pedal(bike: Bike, input: Pedals, ground: Ground, dt: number) {
  // Keep a dropped frame from stepping over a curb or post.
  for (let left = Math.min(dt, 0.15); left > 1e-6; left -= 1 / 60) step(bike, input, ground, Math.min(left, 1 / 60));
  return bike;
}

function step(b: Bike, input: Pedals, ground: Ground, dt: number) {
  const forward = clamp(input.forward, -1, 1), right = clamp(input.right, -1, 1);
  const top = (input.sprint ? SPRINT_SPEED : TOP_SPEED) * pace[ground.surface(b.x, b.z) ?? 'grass'];
  if (forward > 0) {
    const goal = Math.min(top * forward, SPRINT_SPEED + (CORNER_SPEED - SPRINT_SPEED) * Math.abs(right));
    // The motor carries the rider up the hills without flattening them.
    if (b.speed < goal) b.speed = Math.min(goal, b.speed + (b.speed < 0 ? 7 : 4.4 * (1.2 - b.speed / top)) * dt);
    else b.speed = ease(b.speed, goal, 1.3, dt);
  } else if (forward < 0) {
    if (b.speed > 0) b.speed = Math.max(0, b.speed + forward * 7.5 * dt);
    else b.speed = Math.max(REVERSE_SPEED * forward, b.speed - 2 * dt);
  } else {
    b.speed -= Math.sign(b.speed) * Math.min(Math.abs(b.speed), (0.35 + 0.09 * Math.abs(b.speed)) * dt);
  }
  if (Math.abs(b.speed) > 0.3) b.speed -= Math.sin(b.pitch) * 2.4 * dt;

  // The tyres limit the turn at speed, so a full key press never flips the bike.
  const most = Math.min(0.62, Math.atan((GRIP * WHEELBASE) / Math.max(1, b.speed * b.speed)));
  b.steer = ease(b.steer, right * most, 8, dt);
  let turn = (b.speed / WHEELBASE) * Math.tan(b.steer);
  // Put a foot down and swing the bike around when stopped against a wall.
  if (Math.abs(b.speed) < 0.9) turn += right * 1.5 * (1 - Math.abs(b.speed) / 0.9);
  b.heading = wrap(b.heading - turn * dt);
  b.lean = ease(b.lean, Math.atan((b.speed * turn) / 9.81), 7, dt);

  const travel = b.speed * dt;
  if (travel) {
    const dx = Math.sin(b.heading) * travel, dz = Math.cos(b.heading) * travel;
    const next = ground.move(b.x, b.z, b.x + dx, b.z + dz);
    const progress = (next.x - b.x) * Math.sin(b.heading) + (next.z - b.z) * Math.cos(b.heading);
    b.blocked = next.blocked;
    if (next.blocked) {
      // Lose speed into the wall and keep what runs along it.
      const kept = clamp(progress / travel, 0, 1);
      b.speed *= Math.max(kept, 1 - 9 * dt);
      if (kept < 0.15) b.speed *= Math.exp(-14 * dt);
    }
    b.x = next.x;
    b.z = next.z;
    b.wheel = (b.wheel + progress / WHEEL_RADIUS) % (Math.PI * 2);
    if (forward > 0 && b.speed > 0) b.crank = (b.crank + progress / 0.95) % (Math.PI * 2);
  } else b.blocked = false;
  const y = ground.height(b.x, b.z);
  b.y = Math.abs(y - b.y) > 1.5 ? y : ease(b.y, y, 20, dt);
  b.pitch = ease(b.pitch, slope(b.x, b.z, b.heading, ground), 11, dt);
  b.wheelie = ease(b.wheelie, input.wheelie && b.speed > 1.2 ? 0.62 : 0, input.wheelie ? 5 : 8, dt);
}
