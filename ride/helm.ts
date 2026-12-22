import { ease, machines, wrap, type Bike, type Pedals } from './bike.ts';
import type { Water } from './harbour.ts';

const REVERSE = 2.4, IDLE = 1 / 60;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Twelve tonnes with two diesels: slow to answer, slow to stop, and quick to
// swing around on the spot with one engine ahead and the other astern.
export function createHelm() {
  let rate = 0, slip = 0, surge = 0, knocked = 0;
  function step(b: Bike, input: Pedals, water: Water, dt: number) {
    const forward = clamp(input.forward, -1, 1), right = clamp(input.right, -1, 1), top = machines.cruiser.top;
    const goal = forward > 0 ? forward * top * (1 - 0.22 * Math.abs(right)) : forward * REVERSE;
    const before = b.speed;
    // Full power eases her up to speed. Letting go leaves her to coast.
    const answer = forward > 0 ? 0.3 : forward < 0 ? 0.55 : 0.2;
    b.speed += clamp((goal - b.speed) * answer, forward < 0 ? -2.4 : -1.1, 1.7) * dt;
    if (!forward && Math.abs(b.speed) < 0.04) b.speed = 0;
    b.steer = ease(b.steer, right, 3, dt);
    const pace = Math.min(1, Math.abs(b.speed) / 4);
    rate = ease(rate, b.steer * (0.3 + 0.1 * pace), 1.7, dt);
    // The stern skids to the outside of the turn.
    slip = ease(slip, rate * b.speed * 0.42, 1.1, dt);
    const was = { x: b.x, z: b.z, heading: b.heading };
    b.heading = wrap(b.heading - rate * dt);
    const u = Math.sin(b.heading), v = Math.cos(b.heading);
    b.x += (u * b.speed + v * slip) * dt;
    b.z += (v * b.speed - u * slip) * dt;
    b.blocked = false;
    // Fenders: stop what runs into the dock and keep what runs along it.
    let out;
    for (let i = 0; i < 5 && (out = water.push(b.x, b.z, b.heading)); i++) {
      const size = Math.hypot(out.x, out.z), into = (u * out.x + v * out.z) / size;
      b.x += out.x * 1.01;
      b.z += out.z * 1.01;
      if (into * b.speed < 0) {
        if (!b.blocked) knocked = Math.max(knocked, Math.abs(b.speed * into) * 0.012);
        b.speed *= 1 - into * into;
      }
      slip *= 0.5;
      rate *= 1 - Math.min(1, dt * 2.5);
      b.blocked = true;
    }
    if (out && water.push(b.x, b.z, b.heading) && !water.push(was.x, was.z, was.heading)) {
      Object.assign(b, was);
      b.speed = rate = slip = 0;
    }
    surge = ease(surge, (b.speed - before) / dt, 3, dt);
    b.wheel = (b.wheel + b.speed * dt * 0.2) % (Math.PI * 2);
    b.effort = ease(b.effort, Math.abs(forward), 2, dt);
  }
  return {
    reset() { rate = slip = surge = knocked = 0; },
    // `wave` is the height of the surface above the tide.
    steer(b: Bike, input: Pedals, water: Water, wave: (x: number, z: number) => number, dt: number) {
      for (let left = Math.min(dt, 0.15); left > 1e-6; left -= IDLE) step(b, input, water, Math.min(left, IDLE));
      knocked *= Math.exp(-3 * dt);
      const u = Math.sin(b.heading), v = Math.cos(b.heading);
      const at = (ahead: number, side: number) => wave(b.x + u * ahead + v * side, b.z + v * ahead - u * side);
      const bow = at(4.2, 0), stern = at(-4.2, 0), port = at(0, 1.7), starboard = at(0, -1.7);
      // She climbs her own bow wave at mid speed, then settles.
      const pace = Math.abs(b.speed) / machines.cruiser.top, squat = Math.sin(Math.min(1, pace * 1.1) * Math.PI * 0.62);
      b.y = ease(b.y, water.level(), Math.abs(b.y - water.level()) > 1.5 ? 1e3 : 9, dt);
      // Heave rides on top of the tide, so it is kept apart from b.y.
      const heave = (bow + stern + port + starboard) / 4 + squat * 0.05;
      b.pitch = ease(b.pitch, Math.atan2(bow - stern, 8.4) + squat * 0.052 + surge * 0.012 - knocked, 4, dt);
      // Trawlers heel to the outside of a turn.
      b.lean = ease(b.lean, Math.atan2(port - starboard, 3.4) * 1.3 - rate * b.speed * 0.022, 2.6, dt);
      return heave;
    },
  };
}
