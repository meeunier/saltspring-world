import * as T from 'three';
import { gradeEstate } from '../hastings/layout';
import type { Grid } from '../terrain/grid';

// Grade the local terrain before sampling it for roads, buildings or trees.
export function gradeShoreline({ axis, heights, n }: Grid) {
  // Shoreline break points in the same UTM grid as the 2025 CRD ortho.
  const bank = [
    [-146, -118],
    [-128, -121],
    [-122, -131],
    [-114, -135],
    [-105, -139],
    [-98, -143],
    [-95, -147],
    [-86, -152],
    [-78, -157],
    [-70, -162],
    [-62, -165],
    [-55, -163],
    [-49, -154],
  ];
  function topOfBank(x: number) {
    const j = bank.findIndex(([u]) => u > x);
    if (j <= 0) return -151;
    const [a, b] = bank[j - 1],
      [c, d] = bank[j];
    return T.MathUtils.lerp(b, d, (x - a) / (c - a));
  }
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      const x = axis[col],
        z = axis[row];
      const idx = row * n + col;
      heights[idx] = Math.round(gradeEstate(x, z, heights[idx] / 10) * 10);
      if (x < -143 || x > -50 || z < -244 || z > -115) continue;
      const edge = Math.min(x + 143, -50 - x, z + 244, -115 - z);
      const dist = z - topOfBank(x);
      const i = row * n + col;
      const grade = T.MathUtils.lerp(40, Math.min(heights[i], 5), T.MathUtils.smoothstep(dist, 0, 7));
      heights[i] = Math.round(T.MathUtils.lerp(heights[i], grade, T.MathUtils.smoothstep(edge, 0, 9)));
    }
  // The curved launch ramp east of the pub follows the outside edge of the cove.
  const slip = new T.CatmullRomCurve3([
    new T.Vector3(-66, 4.08, -178),
    new T.Vector3(-57, 4.04, -171),
    new T.Vector3(-51.5, 3.39, -163),
    new T.Vector3(-47, 1.72, -154),
    new T.Vector3(-45, 0.02, -145),
    new T.Vector3(-44.5, -2.2, -134),
  ]).getSpacedPoints(42);
  for (let row = 0; row < n; row++) {
    const z = axis[row];
    if (z < -179 || z > -132) continue;
    const p = slip.reduce((best, q) => (Math.abs(q.z - z) < Math.abs(best.z - z) ? q : best));
    for (let col = 0; col < n; col++) {
      const offset = Math.abs(axis[col] - p.x);
      if (offset > 6) continue;
      const i = row * n + col;
      heights[i] = Math.min(heights[i], Math.floor(10 * (p.y - 0.31 + Math.max(0, offset - 3) * 0.46)));
    }
  }
  return { topOfBank, slip };
}
