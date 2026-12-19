import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';

for (const zone of ['manor', 'barn', 'pub', 'shops']) {
  test(zone + ' detail fits the index buffer and samples its baked lightmap', () => {
    const bytes = gunzipSync(readFileSync(new URL('./study/' + zone + '.bin', import.meta.url)));
    const stride = 14;
    const data = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    assert.equal(bytes.byteLength % (4 * stride * 4), 0);
    assert.ok(data.length > 0 && data.length / stride <= 65536);
    assert.ok(data.every(Number.isFinite));
    for (let i = 0; i < data.length; i += stride) {
      assert.ok(data[i + 8] > 0 && data[i + 8] < 1);
      assert.ok(data[i + 9] > 0 && data[i + 9] < 1);
    }
    const image = readFileSync(new URL('./study/' + zone + '.webp', import.meta.url));
    assert.equal(image.toString('ascii', 0, 4), 'RIFF');
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    assert.equal(image.readUInt32LE(4) + 8, image.length);
  });
}
