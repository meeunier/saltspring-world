import { decodeGrid } from './grid.ts';

// Predict each height from the three preceding corners of its cell. The
// signed residual usually fits in a byte. Bias by 128 and group high bytes
// together so gzip can compress long runs of zeros. Keep the original
// header and axis for decodeGrid's dimension and ordering checks.
function prediction(h: Int16Array, i: number, n: number) {
  const above = i >= n ? h[i - n] : 0;
  if (i % n === 0) return above;
  return h[i - 1] + above - (i >= n ? h[i - n - 1] : 0);
}

export function encodeTerrainDelta(raw: ArrayBuffer) {
  const { n, heights } = decodeGrid(raw);
  const bytes = new Uint8Array(raw.slice(0));
  const start = 2 * (n + 1);
  for (let i = 0; i < heights.length; i++) {
    const residual = heights[i] - prediction(heights, i, n) + 128;
    bytes[start + i] = residual;
    bytes[start + heights.length + i] = residual >> 8;
  }
  return bytes;
}

export async function decodeTerrain(bytes: ArrayBuffer, compressed: boolean) {
  if (!compressed) return decodeGrid(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const delta = await new Response(stream).arrayBuffer();
  const grid = decodeGrid(delta);
  const { n, heights } = grid;
  const packed = new Uint8Array(delta, 2 * (n + 1));
  for (let i = 0; i < heights.length; i++) {
    const residual = packed[i] | (packed[i + heights.length] << 8);
    // Int16Array restores signed heights including differences that wrap.
    heights[i] = prediction(heights, i, n) + residual - 128;
  }
  return grid;
}
