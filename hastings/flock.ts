// Rough grazing centres in local metres, based on the original west meadow
// flock. Leave space north of the crops and west of the stand of trees.
const patches = [
  // x, z, starting heading, range, scale
  [-86.7, -373.8, -0.06, 1.4, 1.11],
  [-85, -372.1, -1.94, 2.5, 0.94],
  [-83.65, -375.5, 0.48, 3.8, 1.02],
  [-82.5, -374, -1.8, 4, 1.06],
  [-86.1, -379.6, 1.2, 5, 0.93],
  [-79, -378.2, -1.21, 6, 1.08],
  [-88.4, -381, -0.35, 7, 1],
  [-79.3, -371.9, 2.25, 6, 0.88],
  [-92, -366, 1.54, 8, 1.09],
  [-95, -364.5, 0.32, 9, 1],
  [-97, -368, -2.1, 11, 1.03],
  [-102, -384, -0.63, 10, 1.1],
  [-99, -386, 1.9, 9, 0.95],
  [-101, -389, 0.52, 10, 1],
];

export function createFlock() {
  // A local seed keeps the island's shared scenery sequence untouched.
  let seed = 729;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const sheep = patches.map(([x, z, yaw, range, scale], i) => ({
    x,
    z,
    yaw,
    range,
    scale,
    homeX: x,
    homeZ: z,
    heading: yaw,
    rest: i === 0 ? 3 : i % 3 === 0 ? 0 : 2 + random() * 8,
    remaining: i > 0 && i % 3 === 0 ? 2 + random() * 3 : 0,
    pace: 0.63 + random() * 0.36,
    walk: 0,
    graze: i % 3 === 0 ? 0 : 1,
    stride: random(),
  }));

  type Sheep = (typeof sheep)[number];
  function clear(s: Sheep, x: number, z: number) {
    return (
      x > -113 &&
      x < -73 &&
      z > -401 &&
      z < -344 &&
      Math.hypot(x - s.homeX, z - s.homeZ) < s.range &&
      !sheep.some((other) => other !== s && Math.hypot(x - other.x, z - other.z) < 1.48)
    );
  }

  function forage(s: Sheep) {
    // Prefer a gentle turn. At a boundary, look further round for open grass.
    for (let i = 0; i < 16; i++) {
      const angle = s.yaw + (random() - 0.5) * (i < 4 ? 2.6 : 2 * Math.PI);
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      const distance = 1.4 + random() * 5.5;
      let d = 0;
      while (d < distance && clear(s, s.x + dx * (d + 0.25), s.z + dz * (d + 0.25))) d += 0.25;
      if (d < 0.75) continue;
      s.heading = angle;
      s.remaining = d;
      return;
    }
    s.rest = 2;
  }

  function advance(dt: number) {
    for (const s of sheep) {
      if (s.rest > 0) {
        s.rest = Math.max(0, s.rest - dt);
        if (!s.rest) forage(s);
      }
      // Lift the head before walking and ease into each new grazing pose.
      // Keep looking up during short pauses between steps.
      const grazing = !s.walk && s.rest > (s.graze ? 1.35 : 3);
      s.graze = Math.max(0, Math.min(1, s.graze + (grazing ? 1 : -1) * dt * 1.45));
      const walking = s.remaining > 0 && !s.graze;
      s.walk = Math.max(0, Math.min(1, s.walk + (walking ? 1 : -1) * dt * 3.5));
      if (!s.walk) continue;
      const turn = Math.max(-1.7 * dt, Math.min(1.7 * dt, s.heading - s.yaw));
      s.yaw += turn;
      s.stride += 0.24 * Math.abs(turn);
      // Step round on the spot for a sharp turn before moving forward.
      if (Math.abs(s.heading - s.yaw) > 0.55) continue;
      const distance = dt * s.walk * s.pace * s.scale;
      const x = s.x + Math.sin(s.yaw) * distance;
      const z = s.z + Math.cos(s.yaw) * distance;
      if (clear(s, x, z)) {
        s.x = x;
        s.z = z;
        s.stride += distance / s.scale;
        s.remaining = Math.max(0, s.remaining - distance);
      } else s.remaining = 0;
      if (!s.remaining && !s.rest) s.rest = 5 + random() * 10;
    }
  }
  return { sheep, advance };
}
