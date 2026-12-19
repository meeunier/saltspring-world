type Mask = (x: number, z: number) => boolean;

// Keep placement independent of mesh generation. The caller supplies the
// random stream so a change can be reproduced without rendering a frame.
export function forestTree(
  x: number,
  z: number,
  elevation: number,
  town: boolean,
  clear: Mask,
  estateClearing: Mask,
  random: () => number,
) {
  const r = Math.hypot(x, z);
  if (elevation < 1.7 || r > 4100 || clear(x, z)) return;
  if (x > -96 && x < 180 && z > 366 && z < 570) return;
  const roadside = town && z < 360 && x > -300 && z > -185;
  const density = roadside ? 0.085 : town ? 0.095 : r < 290 ? 0.24 : r < 900 ? 0.38 : r < 2300 ? 0.74 : 0.34;
  if (random() >= density) return;
  const radius = r < 290 ? 3 : r < 800 ? 4 : r < 1700 ? 16 : 26;
  const tx = x + (random() - 0.5) * radius;
  const tz = z + (random() - 0.5) * radius;
  if (clear(tx, tz) || estateClearing(tx, tz)) return;
  const height = roadside ? 7 + random() * 10 : town ? 9 + random() * 12 : 11 + random() * 18;
  const close = r < 290 || (z < -205 && z > -470 && Math.abs(x) < 90);
  return { x: tx, z: tz, height, close };
}
