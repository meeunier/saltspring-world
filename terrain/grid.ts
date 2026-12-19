// Shared by the renderer and Node tests. No WebGL or DOM required.
// The first signed 16-bit value is the side length. The same nonuniform
// axis in metres is used along X and Z. Heights are row-major decimetres.
export type Grid = { n: number; axis: Int16Array; heights: Int16Array };

export function decodeGrid(bytes: ArrayBuffer): Grid {
  const data = new DataView(bytes);
  if (bytes.byteLength < 2) throw Error('Missing terrain header');
  const n = data.getInt16(0, true);
  if (n < 2 || bytes.byteLength !== 2 * (1 + n + n * n)) throw Error('Invalid terrain dimensions');
  const axis = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    axis[i] = data.getInt16(2 * (i + 1), true);
    if (i && axis[i] <= axis[i - 1]) throw Error('Terrain axis must increase');
  }
  const heights = new Int16Array(n * n);
  for (let i = 0; i < heights.length; i++) heights[i] = data.getInt16(2 * (1 + n + i), true);
  return { n, axis, heights };
}
