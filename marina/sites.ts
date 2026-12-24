import type { Float } from '../boats/salt-spring.ts';

// The approach leaves the shore, turns onto a level span with the gate, then
// meets the hinged ramp. Positions are world X/Z metres.
export const approach = { from: [-97.29, -145], to: [-94, -129], y: 3.75 } as const;
export const rampFoot = [-61, -91] as const;
const run = Math.hypot(33, 38);
export const heading = [33 / run, 38 / run] as const;
export const levelSpan = 17;
export const hingeAt = [
  approach.to[0] + heading[0] * levelSpan,
  3.78,
  approach.to[1] + heading[1] * levelSpan,
] as const;
export const rampSpan = [rampFoot[0] - hingeAt[0], rampFoot[1] - hingeAt[2]] as const;

// A small float beside the main walk carries the dock shed. The shed itself is
// placed in the walk's own frame: metres along it and across it.
export const shedAt = { along: 11.5, across: -2.42 };
export const shedFloat: Float = [[-56.445, -81.666], [-54.665, -79.505], 1.76];

export const walkway = ([, , width]: Float) => width > 1.3;
export type Fitting = { x: number; z: number; yaw: number };

function inside(x: number, z: number, [[ax, az], [bx, bz], width]: Float, margin: number) {
  const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
  const along = ((x - ax) * dx + (z - az) * dz) / length;
  const across = Math.abs((x - ax) * dz - (z - az) * dx) / length;
  return along > -margin && along < length + margin && across < width / 2 + margin;
}

// Piles stand clear of every deck: along the walkways and at the finger tips.
// Pedestals stand inside the bull rail with local X facing the walkway.
export function dockFittings(floats: readonly Float[]) {
  const piles: Fitting[] = [], pedestals: Fitting[] = [];
  let pier = floats[0];
  floats.forEach((float, index) => {
    const [a, b, width] = float;
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const at = (along: number, across: number) => ({
      x: a[0] + (dx * along + dz * across) / length,
      z: a[1] + (dz * along - dx * across) / length,
      yaw,
    });
    if (walkway(float)) pier = float;
    const covered = (p: Fitting, margin: number) =>
      floats.some((other, i) => i !== index && inside(p.x, p.z, other, margin));
    if (!walkway(float)) {
      for (const along of [-0.34, length + 0.34]) {
        const pile = at(along, 0);
        if (!covered(pile, 0.3)) piles.push(pile);
      }
      // One pedestal serves the slips on both sides of a finger.
      // Fingers are listed after their pier.
      if (index < 6) return;
      const [[px, pz], [qx, qz], pierWidth] = pier;
      const span = Math.hypot(qx - px, qz - pz), ux = (qx - px) / span, uz = (qz - pz) / span;
      const tip = at(length, 0);
      const side = Math.sign((tip.x - px) * uz - (tip.z - pz) * ux) || 1;
      const root = at(length / 2, 0);
      const station = (root.x - px) * ux + (root.z - pz) * uz + 1.1;
      if (station < 1 || station > span - 0.4) return;
      const across = side * (pierWidth / 2 - 0.25);
      const spot = { x: px + ux * station + uz * across, z: pz + uz * station - ux * across };
      if (floats.some((other) => other !== pier && inside(spot.x, spot.z, other, 0.16))) return;
      pedestals.push({ ...spot, yaw: Math.atan2(ux, uz) + (side > 0 ? Math.PI : 0) });
      return;
    }
    for (let along = 0; along < length; along += 15) {
      const pile = at(along, width / 2 + 0.29);
      if (!covered(pile, 0.32)) piles.push(pile);
      const pedestal = at(along, -width / 2 + 0.25);
      if (index < 3 && along > 8 && !covered(pedestal, 0.2)) pedestals.push(pedestal);
    }
  });
  return { piles, pedestals };
}
