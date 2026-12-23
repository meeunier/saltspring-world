import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forestTree } from './vegetation/forest.ts';

const open = () => false;
const sequence =
  (...values) =>
  () => {
    assert.ok(values.length, 'unexpected random draw');
    return values.shift();
  };

test('water and the measured village stay clear without consuming randomness', () => {
  for (const [x, z, h, mask] of [
    [0, 0, 1, open],
    [5000, 0, 5, open],
    [-5, -5, 5, () => true],
  ]) {
    assert.equal(forestTree(x, z, h, mask, sequence()), undefined);
  }
});

test('check the final tree position against the edge of the measured area', () => {
  assert.equal(forestTree(1000, 0, 6, (x) => x > 1001, sequence(0, 0.9, 0.5)), undefined);
});

test('the forest thickens on the hills', () => {
  assert.deepEqual(forestTree(1500, 0, 5, open, sequence(0.7, 0.5, 0.5, 0.5)), { x: 1500, z: 0, height: 20 });
  assert.equal(forestTree(850, 0, 5, open, sequence(0.7)), undefined);
});
