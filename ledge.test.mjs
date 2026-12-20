import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
for (const lod of ['near', 'far'])
  test('Fulford ' + lod + ' ledges decode and stay in the north cove', async () => {
    await MeshoptDecoder.ready;
    const data = readFileSync(new URL('./fulford/ledge-' + lod + '.bin', import.meta.url));
    const count = data.readUInt32LE(),
      size = data.readUInt32LE(4),
      split = data.readUInt32LE(8);
    assert.ok(data.length < (lod === 'near' ? 650000 : 100000));
    assert.ok(size > 30000 && size <= (lod === 'near' ? 570000 : 75000));
    assert.equal(size % 3, 0);
    const p = new Int16Array(count * 4),
      indices = new Uint32Array(size);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(p.buffer), count, 8, data.subarray(12, 12 + split));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer), size, 4, data.subarray(12 + split));
    assert.ok(indices.every((i) => i < count));
    for (let i = 0; i < count; i++) {
      const x = p[i * 4] / 200,
        y = p[i * 4 + 1] / 200,
        z = p[i * 4 + 2] / 200;
      assert.ok(x >= -138 && x <= 41 && y >= -2 && y < 5 && z >= -67 && z < 34);
    }
  });
