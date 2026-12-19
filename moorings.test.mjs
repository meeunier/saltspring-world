import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { moorings, mooringBalls, taxiway } from './moorings.ts';

// Fit the centre of the gap in the orthophotos, independent of the marker
// positions. These tolerances are checks on the illustration only.
const across = ([x, z]) => (z - 0.55 * x - 214) / Math.hypot(1, 0.55);

test('six cylindrical markers follow the two sides of the diagonal opening', () => {
  for (const [edge, side] of [
    [taxiway.northeast, -1],
    [taxiway.southwest, 1],
  ]) {
    assert.equal(edge.length, 3);
    for (const [i, p] of edge.entries()) {
      const offset = side * across(p);
      assert.ok(offset > 32 && offset < 44);
      if (i) assert.ok(p[0] > edge[i - 1][0] + 50 && p[1] > edge[i - 1][1]);
    }
  }
});

test('the mooring groups leave the opening clear, including the ends of the hulls', () => {
  assert.ok(moorings.some((p) => across(p) < 0 && p[1] < 300));
  assert.ok(moorings.some((p) => across(p) > 0 && p[1] > 800));
  const items = [...moorings, ...mooringBalls];
  for (const [i, p] of items.entries()) {
    assert.ok(Math.abs(across(p)) > 44 + 8, 'taxiway overlap at ' + p);
    for (const q of items.slice(i + 1))
      assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 22, 'overlap at ' + [p, q]);
  }
});

test('boats and markers stay on water at the lowest illustrated tide', () => {
  const data = new Int16Array(readFileSync(new URL('./terrain.bin', import.meta.url)).buffer);
  const n = data[0],
    axis = data.slice(1, n + 1);
  const grid = data.slice(1 + n);
  for (const [x, z] of [...moorings, ...mooringBalls, ...taxiway.northeast, ...taxiway.southwest]) {
    const i = axis.findIndex((a) => a >= x),
      j = axis.findIndex((a) => a >= z);
    for (const id of [j * n + i, j * n + i - 1, (j - 1) * n + i, (j - 1) * n + i - 1])
      assert.ok(grid[id] < -27, 'shore overlap at ' + [x, z]);
  }
});

test('the satellite reference has a denser group south of Grace Islet', () => {
  assert.equal(moorings.length, 108);
  assert.equal(moorings.filter(([, z]) => z >= 700).length, 64);
  assert.equal(moorings.filter(([, z]) => z <= 400).length, 38);
});
