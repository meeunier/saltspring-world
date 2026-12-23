import * as T from 'three';
import { ease, machines, wrap, type Bike, type Ground, type Pedals } from './bike.ts';
import type { Machine } from './cycle.ts';
import type { Kit } from './parts.ts';
import type { Rider } from './rider.ts';

const { top, sprint, pace } = machines.foot;
// One full cycle of both legs, in metres. A run lengthens it.
const stride = 1.48;

// Walk towards wherever the visitor is looking, sideways and backwards too.
export function createStroll() {
  let vx = 0, vz = 0;
  const gait = { phase: 0, blend: 0, turn: 0, idle: 0, still: false };
  return {
    gait,
    // A new place or a new pair of legs should not keep the old stride.
    reset(speed = 0, heading = 0) {
      vx = Math.sin(heading) * speed;
      vz = Math.cos(heading) * speed;
      gait.blend = speed / top;
      gait.turn = 0;
    },
    // Seen from behind, the walker turns to face the way they go. In first
    // person the body stays under the eyes.
    walk(b: Bike, input: Pedals, facing: number, eyes: boolean, ground: Ground, dt: number, reduced = false) {
      const push = Math.hypot(input.forward, input.right), share = push > 1 ? 1 / push : 1;
      const speed = (input.sprint ? sprint : top) * pace[ground.surface(b.x, b.z) ?? 'grass'] * share;
      const s = Math.sin(facing), c = Math.cos(facing);
      vx = ease(vx, (s * input.forward - c * input.right) * speed, 11, dt);
      vz = ease(vz, (c * input.forward + s * input.right) * speed, 11, dt);
      if (!push && Math.hypot(vx, vz) < 0.02) vx = vz = 0;

      const next = ground.move(b.x, b.z, b.x + vx * dt, b.z + vz * dt);
      const dx = next.x - b.x, dz = next.z - b.z, moved = Math.hypot(dx, dz), before = b.heading;
      b.x = next.x;
      b.z = next.z;
      b.blocked = next.blocked;
      const y = ground.height(b.x, b.z);
      b.y = reduced || Math.abs(y - b.y) > 1.5 ? y : ease(b.y, y, 18, dt);
      const towards = eyes ? facing : push > 0.01 ? Math.atan2(vx, vz) : b.heading;
      b.heading = eyes || reduced ? wrap(towards) : wrap(b.heading + wrap(towards - b.heading) * (1 - Math.exp(-11 * dt)));
      const along = dx * Math.sin(b.heading) + dz * Math.cos(b.heading);
      if (dt) b.speed = along / dt;
      // A machine's lean must not follow the rider onto the pavement.
      b.lean = b.steer = b.pitch = b.wheelie = b.effort = 0;

      // The legs move with the ground covered, so the boots do not skate.
      const turned = Math.PI * 2;
      gait.phase = (gait.phase + (moved / (stride * Math.max(1, gait.blend))) * turned * (along < -moved / 2 ? -1 : 1) + turned) % turned;
      gait.blend = ease(gait.blend, dt ? Math.min(1.35, moved / dt / top) : 0, 10, dt);
      gait.turn = ease(gait.turn, dt ? Math.max(-4, Math.min(4, wrap(b.heading - before) / dt)) : 0, 10, dt);
      gait.still = reduced;
      if (!reduced) gait.idle += dt;
      return b;
    },
  };
}

export type Walker = Machine & ReturnType<typeof createStroll>;

export function createWalker(kit: Kit, rider: Rider): Walker {
  const root = new T.Group(), stroll = createStroll(), { gait } = stroll;
  root.name = 'walker';
  const contact = kit.decal(root, '8,14,20', 0.8, 0.8, 0, T.NormalBlending);
  contact.material.opacity = 0.55;
  return {
    ...stroll,
    root,
    saddle: root,
    update(bike, cockpit) {
      root.position.set(bike.x, bike.y, bike.z);
      root.rotation.y = bike.heading;
      rider.stride(gait);
      // The feet stay out of sight in first person, so half a shadow would look odd.
      rider.figure.visible = !cockpit;
      rider.show(true);
    },
    place(point, out) {
      root.updateMatrixWorld(true);
      return out.set(...point).applyMatrix4(root.matrixWorld);
    },
  };
}
