import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import {
  apron,
  station,
  stationRoof,
  store,
  storeRoof,
  wharfLocal,
  wharfPoint,
  hinge,
  landing,
  floatEnd,
  firstPile,
} from './waterfront/wharf-layout.ts';
import { officeSite, iceSite, guestLot } from './waterfront/office.ts';

test('the counter faces the gangway and the ice machine clears the rear wall', () => {
  const { x, z, yaw, depth } = officeSite;
  const distance = (u, v) => (u - x) * Math.sin(yaw) + (v - z) * Math.cos(yaw);
  assert.ok(distance(-97.22, -149.18) > depth / 2);
  assert.ok(distance(iceSite.x, iceSite.z) < -depth / 2 - 0.512);
  assert.ok(distance(guestLot.x, guestLot.z) < distance(iceSite.x, iceSite.z));
});

test('the streamed pub model includes the office window and ice chest at the new site', () => {
  const bytes = gunzipSync(readFileSync(new URL('./study/pub.bin', import.meta.url)));
  const data = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  const { x, z, yaw } = officeSite;
  let glazing = 0,
    ice = 0;
  for (let i = 0; i < data.length; i += 14) {
    const dx = data[i] - x,
      dz = data[i + 2] - z;
    const depth = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    if (Math.hypot(dx, dz) < 3 && depth > 2 && data[i + 13] === 3) glazing++;
    if (Math.hypot(data[i] - iceSite.x, data[i + 2] - iceSite.z) < 0.85 && data[i + 1] > 5.2) ice++;
  }
  assert.ok(glazing > 0 && ice > 0, 'Rebuild the pub detail after moving office fixtures');
});

test('the Coast Guard buildings sit on the asphalt and the gangway clears both roofs', () => {
  // The working face and roof centres in the CRD 2025 aerial (metres east and south).
  for (const [[x, z], u, v] of [
    [wharfPoint(...apron[0]), 131, 398],
    [wharfPoint(...apron[1]), 164.5, 424.5],
    [wharfPoint(station.x, station.z), 152, 429],
    [wharfPoint(store.x, store.z), 147, 420],
  ])
    assert.ok(Math.hypot(x - u, z - v) < 1);
  assert.equal(station.width * station.depth, 93);
  const [x, z] = wharfLocal(...hinge);
  const [u, v] = wharfLocal(...landing);
  const length = Math.hypot(u - x, v - z);
  const halfWidth = 2.45 / 2;
  const extent = (halfWidth * Math.abs(v - z)) / length;
  // Both corners of the angled hinge must be supported by the apron.
  assert.ok(z - (halfWidth * Math.abs(u - x)) / length > 0);
  assert.ok(x + extent < apron[1][0]);
  for (const roof of [
    { ...station, width: station.width + 2 * stationRoof.overhang, depth: stationRoof.depth },
    { ...store, ...storeRoof },
  ]) {
    assert.ok(roof.z - roof.depth / 2 > apron[0][1]);
    assert.ok(roof.z + roof.depth / 2 < apron[2][1]);
    assert.ok(x - extent > roof.x + roof.width / 2 + 0.5);
  }
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  assert.ok(distance(landing, firstPile) > 1.5 && distance(landing, floatEnd) > 1.5);
  assert.ok(
    distance(landing, floatEnd) + distance(landing, firstPile) - distance(floatEnd, firstPile) < 0.01,
  );
});
