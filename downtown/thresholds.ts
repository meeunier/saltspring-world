import { elevation } from '../elevation.ts';
import type { Grid } from '../terrain/grid.ts';
import { fronts } from './layout.ts';

// The source DEM steps by four metres here. On sloping lots it can cut
// through a level shop window. Grade only the row of cells under the walk.
// Compute every datum first so the order of the shops makes no difference.
export function gradeThresholds({ axis, heights, n }: Grid) {
  const ground = elevation(axis, heights, 'mesh');
  const levels = elevation(axis, heights);
  const lots = fronts.flatMap((f) => {
    if (f.x > -70 || !f.depth) return [];
    const c = Math.cos(f.angle),
      s = Math.sin(f.angle);
    const level = Math.round(levels(f.x, f.z) * 10);
    for (const u of [-f.width / 2, 0, f.width / 2]) {
      for (const v of [0, 2.3]) {
        const h = ground(f.x + c * u + s * v, f.z - s * u + c * v);
        if (h > level / 10 + 0.14) return [{ f, c, s, level }];
      }
    }
    return [];
  });
  for (const { f, c, s, level } of lots) {
    const reach = f.width / 2 + 8;
    const left = axis.findIndex((a) => a >= f.x - reach);
    const top = axis.findIndex((a) => a >= f.z - reach);
    for (let j = top; j < n && axis[j] <= f.z + reach; j++) {
      for (let i = left; i < n && axis[i] <= f.x + reach; i++) {
        const dx = axis[i] - f.x,
          dz = axis[j] - f.z;
        const u = dx * c - dz * s,
          v = dx * s + dz * c;
        if (Math.abs(u) > f.width / 2 + 4.3 || v < -4.3 || v > 6.6) continue;
        heights[j * n + i] = Math.min(heights[j * n + i], level);
      }
    }
  }
}
