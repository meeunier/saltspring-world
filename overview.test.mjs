import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { unpackOverview, isOverview } from './overview/codec.ts';
import { packOverview } from './overview/plugin.mjs';
import { rescueLaunch } from './boats/rescue-launch.ts';
import { expedition } from './boats/expedition.ts';
import { sloop } from './boats/sloop.ts';
import { cruiser } from './boats/cruiser.ts';
import { ketch } from './boats/ketch.ts';
import { pilothouse } from './boats/pilothouse.ts';

test('only aerial entry points request the opening mesh', () => {
  for (const hash of ['', '#harbour', '#marina', '#Marina']) assert.ok(isOverview(hash));
  for (const hash of [
    '#walk',
    '#ketch',
    '#place/harbour-house-hotel',
    '#village',
    '#marina-waterfront',
    '#spot?x=0&y=1&z=2',
    '#view?x=0&y=1&z=2',
  ])
    assert.ok(!isOverview(hash));
});

test('the built harbour includes the village, forest and current berths within 320 kB', async () => {
  const body = await packOverview();
  assert.ok(body.length < 320000, String(body.length));
  const data = Uint8Array.from(gunzipSync(body)).buffer;
  const { grid, faces, boxes, floating, trees, image } = unpackOverview(data);
  assert.ok(grid.n > 160 && grid.heights.length === grid.n ** 2);
  assert.ok(faces.length / 12 > 10000);
  assert.ok(boxes.length / 8 > 1500);
  assert.ok(trees.length / 4 > 10000);
  assert.equal(Buffer.from(image.subarray(8, 12)).toString(), 'WEBP');
  const compact = await packOverview(true);
  assert.ok(compact.length < 96000, String(compact.length));
  const opening = unpackOverview(Uint8Array.from(gunzipSync(compact)).buffer);
  assert.equal(opening.grid.axis[0], grid.axis[0]);
  assert.equal(opening.grid.axis.at(-1), grid.axis.at(-1));
  assert.equal(opening.grid.heights.length, opening.grid.n ** 2);
  assert.ok(opening.faces.length / 12 > 2000);
  assert.ok(opening.boxes.length / 8 > 1500);
  assert.ok(opening.trees.length / 4 > 2500);
  assert.equal(Buffer.from(opening.image.subarray(8, 12)).toString(), 'WEBP');
  assert.deepEqual(opening.floating, floating);
  for (const boat of [rescueLaunch, expedition, sloop, cruiser, ketch, pilothouse]) {
    const { x, z } = boat.berth;
    assert.ok(
      floating.some(
        (v, i) =>
          i % 8 === 0 &&
          floating[i + 4] < 0 &&
          v === Math.round(x * 8) &&
          floating[i + 2] === Math.round(z * 8) &&
          floating[i + 6] === Math.round(boat.length * 16),
      ),
      boat.name,
    );
  }
  // Keep both masts and the radar above the pilothouse on the opening tide layer.
  for (const [boat, offset, top] of [[ketch, 4.6, 35.58], [ketch, -7.6, 25.58], [pilothouse, -3.5, 8.95]]) {
    const hull = floating.findIndex((x, i) => i % 8 === 0 && x === Math.round(boat.berth.x * 8) &&
      floating[i + 2] === Math.round(boat.berth.z * 8) && floating[i + 4] < 0);
    const angle = floating[hull + 7] / 1000;
    assert.ok(floating.some((x, i) => i % 8 === 0 &&
      Math.abs(x / 8 - boat.berth.x - offset * Math.sin(angle)) < 0.08 &&
      Math.abs(floating[i + 2] / 8 - boat.berth.z - offset * Math.cos(angle)) < 0.08 &&
      Math.abs(floating[i + 1] / 8 + floating[i + 5] / 32 - top) < 0.08));
  }
  assert.throws(() => unpackOverview(data.slice(0, data.byteLength - image.length)), /texture/);
  new Uint32Array(data, 0, 5)[1] -= 2;
  assert.throws(() => unpackOverview(data), /mesh/);
});
