import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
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

test('the opening pictures were taken from the opening camera', () => {
  const shots = JSON.parse(readFileSync(new URL('./overview/shots.json', import.meta.url)));
  // Keep in step with overview('harbour') in tour.ts, or run overview/photograph.mjs again.
  const tour = readFileSync(new URL('./tour.ts', import.meta.url), 'utf8');
  const pose = tour.match(/'harbour'\) return \{ x: ([\d.]+), z: ([\d.]+), y: 0, r: ([\d.]+) \* scale, angle: ([\d.]+), tilt: ([\d.]+) \}/);
  assert.ok(pose, 'The harbour pose moved');
  const [x, z, r, angle, tilt] = pose.slice(1).map(Number);
  const level = -2.65 + 55 * 0.032;
  for (const [name, scale] of [['wide', 1], ['tall', 1.86]]) {
    const { matrix: m, eye } = shots[name];
    const [a, b, , w] = [0, 1, 2, 3].map(i => m[i] * x + m[i + 4] * level + m[i + 8] * z + m[i + 12]);
    assert.ok(Math.hypot(a, b) / w < 1e-3, name + ' looks elsewhere');
    const away = [Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt)];
    [x, level, z].forEach((v, i) => assert.ok(Math.abs(v + away[i] * r * scale - eye[i]) < 0.1, name + ' eye'));
  }
});
