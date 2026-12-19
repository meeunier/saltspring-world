import type { Grid } from './grid';

// PlaneGeometry splits each cell along its lower-left to upper-right diagonal.
// Accumulate the same area-weighted face normals directly from the elevation
// grid. No temporary plane, full-resolution index or per-vertex objects.
export function terrainNormals({ axis, heights, n }: Grid) {
  const normals = new Float32Array(n * n * 3);
  function add(i: number, x: number, y: number, z: number) {
    normals[3 * i] += x;
    normals[3 * i + 1] += y;
    normals[3 * i + 2] += z;
  }
  for (let row = 0; row < n - 1; row++) {
    const dz = axis[row + 1] - axis[row];
    for (let col = 0; col < n - 1; col++) {
      const dx = axis[col + 1] - axis[col];
      const a = row * n + col, b = a + n, c = a + 1, d = b + 1;
      // Heights are decimetres, so scale the vertical component by ten too.
      const y = 10 * dx * dz;
      const x1 = dz * (heights[a] - heights[c]), z1 = dx * (heights[a] - heights[b]);
      const x2 = dz * (heights[b] - heights[d]), z2 = dx * (heights[c] - heights[d]);
      add(a, x1, y, z1);
      add(b, x1 + x2, 2 * y, z1 + z2);
      add(c, x1 + x2, 2 * y, z1 + z2);
      add(d, x2, y, z2);
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i], y = normals[i + 1], z = normals[i + 2];
    const scale = 1 / Math.sqrt(x * x + y * y + z * z);
    normals[i] *= scale;
    normals[i + 1] *= scale;
    normals[i + 2] *= scale;
  }
  return normals;
}
