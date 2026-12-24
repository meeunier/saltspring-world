import * as T from 'three';
import { gradeEstate } from '../hastings/layout.ts';
import type { Grid } from '../terrain/grid';

const { lerp, smoothstep } = T.MathUtils;

// Upper Ganges Road runs above the marina lot and comes down to meet it at the
// driveway by the shops. Metres east of its centre line at a given point.
export const pastRoad = (x: number, z: number) => x + 135.8 + Math.max(0, z + 129) * 0.408;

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
    return lerp(b, d, (x - a) / (c - a));
  }
  for (let row = 0; row < n; row++)
    for (let col = 0; col < n; col++) {
      const x = axis[col],
        z = axis[row];
      const i = row * n + col;
      let h = Math.round(gradeEstate(x, z, heights[i] / 10) * 10);
      const edge = Math.min(x + 143, -50 - x, z + 244, -115 - z);
      if (edge >= 0) {
        const dist = z - topOfBank(x);
        const grade = lerp(40, Math.min(h, 5), smoothstep(dist, 0, 7));
        h = lerp(h, grade, smoothstep(edge, 0, 9));
      }
      if (x > -165 && x < -115 && z > -186 && z < -88) {
        const level = 40 + 21 * smoothstep(z, -186, -148) * (1 - smoothstep(z, -106, -88));
        h = Math.max(h, lerp(level, h, smoothstep(pastRoad(x, z), 5.4, 9.6)));
      }
      heights[i] = Math.round(h);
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
