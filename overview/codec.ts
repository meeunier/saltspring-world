import { decodeGrid } from '../terrain/grid.ts';

export const isOverview = (hash: string) => /^#?(harbour|marina)?$/i.test(hash);

// Byte lengths for five contiguous signed 16-bit arrays, then a WebP texture.
// The grid uses the terrain wire format. The other sections are interleaved
// vertex/instance attributes that WebGL can read without unpacking each row.
export function unpackOverview(buffer: ArrayBuffer) {
  const sizes = new Uint32Array(buffer, 0, 5);
  let offset = sizes.byteLength;
  function section(index: number, stride: number) {
    const size = sizes[index];
    if (!size || size % (2 * stride)) throw Error('Invalid harbour mesh');
    const part = new Int16Array(buffer, offset, size / 2);
    offset += size;
    return part;
  }
  const grid = decodeGrid(buffer.slice(offset, offset + sizes[0]));
  offset += sizes[0];
  const faces = section(1, 12);
  const boxes = section(2, 8);
  const floating = section(3, 8);
  const trees = section(4, 4);
  if (offset >= buffer.byteLength) throw Error('Missing harbour texture');
  return { grid, faces, boxes, floating, trees, image: new Uint8Array(buffer, offset) };
}
