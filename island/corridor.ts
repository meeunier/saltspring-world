import type { Grid } from '../terrain/grid.ts';
import { elevation } from '../elevation.ts';

// A 2:1 inset. Boundary vertices on the 40 m lattice reuse the island
// indices. Split each neighbouring face at the intervening 20 m point.
export function corridor(base: Grid, fine: Grid) {
  const { n, axis } = base;
  const m = fine.n, last = m - 1;
  const left = axis.indexOf(0), top = axis.indexOf(5040);
  const right = left + last / 2, bottom = top + last / 2;
  if (left < 1 || top < 1 || axis[right] !== fine.axis[last] || axis[bottom] !== 5040 + fine.axis[last])
    throw Error('Mismatched corridor lattice');
  const sample = elevation(fine.axis, fine.heights, 'mesh');
  const start = n * n;
  function vertex(i: number, j: number) {
    return (i === 0 || i === last || j === 0 || j === last) && !(i % 2 || j % 2)
      ? (top + j / 2) * n + left + i / 2
      : start + j * m + i;
  }
  function stitch(i: number, j: number, out: number[]) {
    const a = j * n + i, b = a + n, c = a + 1, d = b + 1;
    if (i >= left && i < right) {
      if (j >= top && j < bottom) return true;
      const x = (i - left) * 2 + 1;
      if (j === top - 1) {
        const mid = vertex(x, 0);
        out.push(a,b,c, b,mid,c, mid,d,c);
        return true;
      }
      if (j === bottom) {
        const mid = vertex(x, last);
        out.push(a,b,mid, mid,b,c, b,d,c);
        return true;
      }
    } else if (j >= top && j < bottom) {
      const z = (j - top) * 2 + 1;
      if (i === left - 1) {
        const mid = vertex(0, z);
        out.push(a,b,c, b,d,mid, b,mid,c);
        return true;
      }
      if (i === right) {
        const mid = vertex(last, z);
        out.push(a,mid,c, mid,b,c, b,d,c);
        return true;
      }
    }
    return false;
  }
  return { fine, stitch, vertex, height(x: number, z: number) {
    if (x >= 0 && x <= axis[right] && z >= 5040 && z <= axis[bottom]) return sample(x, z - 5040);
  } };
}
