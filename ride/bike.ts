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
  // 0 coasting to 1 pushing or pedalling.
  effort: number;
  blocked: boolean;
};

export type Vehicle = 'foot' | 'skateboard' | 'bicycle' | 'bonneville' | 'cruiser';
export type Handling = {
  // Top speeds in m/s, plain and with Shift held. Drive eases off to the
  // corner speed in a full turn, so street corners stay tight.
  top: number; sprint: number; corner: number;
  pull: number; brake: number; grip: number;
  pace: Record<Surface, number>;
  // Axle to axle, tyre radius, and how far Space lifts the front.
  base: number; radius: number; lift: number;
};
const kmh = 1 / 3.6;
export const machines: Record<Vehicle, Handling> = {
  // A walk, or a run with Shift. foot.ts does the rest.
  foot: { top: 2.85, sprint: 4.8, corner: 2.85, pull: 8, brake: 8, grip: 8, pace: { paved: 1, gravel: 1, grass: 0.9 }, base: 1, radius: 1, lift: 0 },
  skateboard: { top: 22 * kmh, sprint: 32 * kmh, corner: 5, pull: 3, brake: 6, grip: 3.4, pace: { paved: 1, gravel: 0.45, grass: 0.25 }, base: 0.42, radius: 0.028, lift: 0.3 },
  bicycle: { top: 40 * kmh, sprint: 50 * kmh, corner: 7.5, pull: 4.4, brake: 7.5, grip: 4.2, pace: { paved: 1, gravel: 0.8, grass: 0.52 }, base: 1.08, radius: 0.345, lift: 0.62 },
  bonneville: { top: 110 * kmh, sprint: 110 * kmh, corner: 9, pull: 7, brake: 9.5, grip: 7, pace: { paved: 1, gravel: 0.6, grass: 0.3 }, base: 1.42, radius: 0.33, lift: 0.5 },
  // Eighteen knots. helm.ts does the rest.
  cruiser: { top: 33.3 * kmh, sprint: 33.3 * kmh, corner: 7, pull: 1.7, brake: 2.4, grip: 1, pace: { paved: 1, gravel: 1, grass: 1 }, base: 8, radius: 1, lift: 0 },
};
const REVERSE_SPEED = 1.5;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

export function parked(x: number, z: number, heading: number, ground: Ground, m = machines.bicycle): Bike {
  return {
    x, y: ground.height(x, z), z, heading,
    speed: 0, steer: 0, lean: 0, pitch: slope(x, z, heading, ground, m.base), wheelie: 0, crank: 0, wheel: 0, effort: 0, blocked: false,
  };
}

// Angle between the tyre contacts, positive uphill.
function slope(x: number, z: number, heading: number, ground: Ground, base: number) {
  // A board is shorter than the grid that some ground is read from.
  const span = Math.max(1, base), u = (Math.sin(heading) * span) / 2, v = (Math.cos(heading) * span) / 2;
  return clamp(Math.atan2(ground.height(x + u, z + v) - ground.height(x - u, z - v), span), -0.45, 0.45);
}

export function pedal(bike: Bike, input: Pedals, ground: Ground, dt: number, m = machines.bicycle) {
  // Keep a dropped frame or a fast machine from stepping over a curb or post.
  for (let left = Math.min(dt, 0.15); left > 1e-6;) {
    const slice = Math.min(left, 1 / 60, 0.25 / Math.max(1, Math.abs(bike.speed)));
    step(bike, input, ground, slice, m);
    left -= slice;
  }
  return bike;
}

function step(b: Bike, input: Pedals, ground: Ground, dt: number, m: Handling) {
  const forward = clamp(input.forward, -1, 1), right = clamp(input.right, -1, 1);
  const top = (input.sprint ? m.sprint : m.top) * m.pace[ground.surface(b.x, b.z) ?? 'grass'];
  if (forward > 0) {
    const goal = Math.min(top * forward, m.sprint + (m.corner - m.sprint) * Math.abs(right));
    // The motor carries the rider up the hills without flattening them.
    if (b.speed < goal) b.speed = Math.min(goal, b.speed + (b.speed < 0 ? 7 : m.pull * (1.2 - b.speed / top)) * dt);
    // A tap on the handlebars at speed slows no harder than the brakes would.
    else b.speed = Math.max(ease(b.speed, goal, 1.3, dt), b.speed - m.brake * dt);
  } else if (forward < 0) {
    if (b.speed > 0) b.speed = Math.max(0, b.speed + forward * m.brake * dt);
    else b.speed = Math.max(REVERSE_SPEED * forward, b.speed - 2 * dt);
  } else {
    b.speed -= Math.sign(b.speed) * Math.min(Math.abs(b.speed), (0.35 + 0.09 * Math.abs(b.speed)) * dt);
  }
  if (Math.abs(b.speed) > 0.3) b.speed -= Math.sin(b.pitch) * 2.4 * dt;

  // The tyres limit the turn at speed, so a full key press never flips the bike.
  const most = Math.min(0.62, Math.atan((m.grip * m.base) / Math.max(1, b.speed * b.speed)));
  b.steer = ease(b.steer, right * most, 8, dt);
  let turn = (b.speed / m.base) * Math.tan(b.steer);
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
    b.wheel = (b.wheel + progress / m.radius) % (Math.PI * 2);
    if (forward > 0 && b.speed > 0) b.crank = (b.crank + progress / 0.95) % (Math.PI * 20);
  } else b.blocked = false;
  b.effort = ease(b.effort, forward > 0 ? 1 : 0, 5, dt);
  const y = ground.height(b.x, b.z);
  b.y = Math.abs(y - b.y) > 1.5 ? y : ease(b.y, y, 20, dt);
  b.pitch = ease(b.pitch, slope(b.x, b.z, b.heading, ground, m.base), 11, dt);
  b.wheelie = ease(b.wheelie, input.wheelie && b.speed > 1.2 ? m.lift : 0, input.wheelie ? 5 : 8, dt);
}
