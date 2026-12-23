type Mask = (x: number, z: number) => boolean;

// Grow the hills beyond the measured trees of the village. Keep placement
// independent of mesh generation. The caller supplies the random stream so a
// change can be reproduced without rendering a frame.
export function forestTree(x: number, z: number, elevation: number, clear: Mask, random: () => number) {
  const r = Math.hypot(x, z);
  if (elevation < 1.7 || r > 4100 || clear(x, z)) return;
  if (random() >= (r < 900 ? 0.38 : r < 2300 ? 0.74 : 0.34)) return;
  const radius = r < 800 ? 4 : r < 1700 ? 16 : 26;
  const tx = x + (random() - 0.5) * radius;
  const tz = z + (random() - 0.5) * radius;
  if (clear(tx, tz)) return;
  return { x: tx, z: tz, height: 11 + random() * 18 };
}
