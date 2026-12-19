import { gunzipSync, gzipSync } from 'node:zlib';
import { decodeGrid } from '../terrain/grid.ts';

// At the opening harbour scale only the distant skyline is visible. Keep the
// four rows that meet Ganges, plus the extremes, when thinning the outer DEM.
export function skyline(compressed) {
  const { n, axis, heights } = decodeGrid(Uint8Array.from(gunzipSync(compressed)).buffer);
  const rows = Array.from(axis.keys()).filter(
    (i) => i % 5 === 0 || i === n - 1 || Math.abs(axis[i]) === 4840 || Math.abs(axis[i]) === 4880,
  );
  const grid = [rows.length, ...rows.map((i) => axis[i])];
  for (const j of rows) for (const i of rows) grid.push(heights[j * n + i]);
  return gzipSync(new Uint8Array(Int16Array.from(grid).buffer), { level: 9 });
}
