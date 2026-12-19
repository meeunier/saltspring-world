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

test('water, roads and the downtown core stay clear without consuming randomness', () => {
  for (const [x, z, h, mask] of [
    [0, 0, 1, open],
    [45, 420, 5, open],
    [-5, -5, 5, () => true],
  ]) {
    assert.equal(forestTree(x, z, h, true, mask, open, sequence()), undefined);
  }
});

test('check the final tree position against road and estate boundaries', () => {
  const boundary = (x) => x > 100;
  for (const [road, estate] of [
    [boundary, open],
    [open, boundary],
  ]) {
    assert.equal(forestTree(100, 0, 6, false, road, estate, sequence(0, 0.9, 0.5)), undefined);
  }
});

test('roadside and distant forest have different size and detail ranges', () => {
  const sample = () => sequence(0, 0.5, 0.5, 0.5);
  assert.deepEqual(forestTree(-10, 0, 5, true, open, open, sample()), {
    x: -10,
    z: 0,
    height: 12,
    close: true,
  });
  assert.deepEqual(forestTree(1500, 0, 5, false, open, open, sample()), {
    x: 1500,
    z: 0,
    height: 20,
    close: false,
  });
});
