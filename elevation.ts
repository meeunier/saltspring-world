const lerp = (a: number, b: number, t: number) => (1 - t) * a + t * b;

// Heights are stored in decimetres on a grid whose spacing changes with distance.
export function elevation(axis: Int16Array, heights: Int16Array, mode: 'smooth' | 'mesh' = 'smooth') {
  function cell(value: number) {
    let lo = 0,
      hi = axis.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (axis[mid] <= value) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  return (x: number, z: number) => {
    const i = cell(x),
      j = cell(z),
      a = j * axis.length + i;
    const u = (x - axis[i]) / (axis[i + 1] - axis[i]),
      v = (z - axis[j]) / (axis[j + 1] - axis[j]);
    if (mode === 'mesh') {
      // Match the diagonal from a+n to a+1 in land.ts. The smooth heights
      // used for placing trees and buildings can cut through a steep face.
      const n = axis.length;
      const base = heights[a];
      const opposite = heights[a + n + 1];
      return (
        (u + v <= 1
          ? base + u * (heights[a + 1] - base) + v * (heights[a + n] - base)
          : opposite + (1 - u) * (heights[a + n] - opposite) + (1 - v) * (heights[a + 1] - opposite)) / 10
      );
    }
    const row = (index: number) => lerp(heights[index], heights[index + 1], u);
    return lerp(row(a), row(a + axis.length), v) / 10;
  };
}
