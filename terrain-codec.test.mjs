import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { decodeGrid } from './terrain/grid.ts';
import { decodeTerrain, encodeTerrainDelta } from './terrain/codec.ts';

function pack(raw) {
  return Uint8Array.from(gzipSync(encodeTerrainDelta(raw), { level: 9 })).buffer;
}

test('the production terrain is below 200 kB and reproduces every signed sample', async () => {
  const raw = Uint8Array.from(readFileSync(new URL('./terrain.bin', import.meta.url))).buffer;
  const expected = decodeGrid(raw);
  const packed = pack(raw);
  assert.ok(packed.byteLength < 200_000, String(packed.byteLength));
  assert.deepEqual(await decodeTerrain(packed, true), expected);
  assert.deepEqual(await decodeTerrain(raw, false), expected);
  await assert.rejects(decodeTerrain(packed.slice(0, -5), true));
});

test('extreme slopes wrap reversibly and invalid axes still fail validation', async () => {
  const raw = Int16Array.of(2, -1, 1, -32768, 32767, 32767, -32768).buffer;
  assert.deepEqual(await decodeTerrain(pack(raw), true), decodeGrid(raw));
  assert.throws(() => pack(Int16Array.of(2, 0, 0, 1, 2, 3, 4).buffer), /axis/);
});
