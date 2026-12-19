import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeGrid } from './terrain/grid.ts';
import { elevation } from './elevation.ts';
import * as T from 'three';
import { terrainNormals } from './terrain/normals.ts';

test('a renderer can sample the signed terrain without modifying the source', () => {
  const bytes = Uint8Array.of(2, 0, 255, 255, 3, 0, 246, 255, 20, 0, 30, 0, 40, 0).buffer;
  const { axis, heights } = decodeGrid(bytes);
  assert.deepEqual([...axis], [-1, 3]);
  const ground = elevation(axis, heights);
  assert.equal(ground(-1, -1), -1);
  assert.equal(ground(3, -1), 2);
  assert.equal(ground(-1, 3), 3);
  assert.equal(ground(1, 1), 2);
  heights[0] = 0;
  assert.equal(decodeGrid(bytes).heights[0], -10);
});

test('invalid grids fail before mesh generation', () => {
  assert.throws(() => decodeGrid(new ArrayBuffer(0)), /header/);
  assert.throws(() => decodeGrid(Uint8Array.of(2, 0).buffer), /dimensions/);
  const bytes = new ArrayBuffer(14);
  new DataView(bytes).setInt16(0, 2, true);
  assert.throws(() => decodeGrid(bytes), /axis/);
});

test('direct normals match both triangles of each cell, including nonuniform edges', () => {
  const axis = Int16Array.of(-45, -13, 5, 9, 12);
  const n = axis.length;
  const heights = Int16Array.from({ length: n * n }, (_, i) => (i * 93) % 101 - 35);
  const plane = new T.PlaneGeometry(1, 1, n - 1, n - 1);
  for (let i = 0; i < n * n; i++)
    plane.attributes.position.setXYZ(i, axis[i % n], heights[i] / 10, axis[Math.floor(i / n)]);
  plane.computeVertexNormals();
  const normals = terrainNormals({ axis, heights, n });
  plane.attributes.normal.array.forEach((value, i) => assert.ok(Math.abs(value - normals[i]) < 1e-6));
});
