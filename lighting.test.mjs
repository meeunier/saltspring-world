import * as T from 'three';
import { reliefTiles } from './island/tiles.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harbourField, islandField } from './lighting/fields.mjs';

const empty = { boxes: [], lamps: [], trees: [], ground: () => 0 };
const bake = (changes) => harbourField({ ...empty, ...changes }, 32, -16, -16);
const at = (data, x, z, channel) => data[4 * ((16 + z) * 32 + x + 16) + channel];

test('daylight is neutral on open ground and picks up the wall colour in shade', () => {
  const wall = (colour) => bake({ boxes: [0, 32, 0, colour, 32, 128, 192, 0] });
  const black = wall(0);
  const red = wall(31 << 10);
  assert.equal(at(bake({}), 2, 0, 0), 255);
  assert.ok(at(black, 2, 0, 0) < at(black, 12, 0, 0));
  assert.ok(at(red, 2, 0, 0) > at(black, 2, 0, 0));
  assert.equal(at(red, 2, 0, 1), at(black, 2, 0, 1));
  assert.deepEqual(red, wall(31 << 10));
});

test('light pools preserve lamp height, decay with distance and never wrap', () => {
  const data = bake({ lamps: [[-15.5, 8, 4.5, 1]] });
  assert.equal(at(data, -16, 4, 2), 51);
  assert.ok(at(data, -16, 4, 3) > at(data, -11, 4, 3));
  assert.equal(at(data, 15, 4, 3), 0);
  assert.equal(at(data, -16, -12, 3), 0);
  assert.equal(at(data, -16, 4, 0), 255);
});

test('the coast fades offshore on both sides of a ridge and its slopes face opposite directions', () => {
  const n = 32;
  const data = islandField((x) => 4000 - Math.abs(x), n);
  const row = (x, c) => data[(n * 16 + x) * 3 + c];
  assert.ok(row(11, 0) > row(10, 0));
  assert.equal(row(11, 0), row(20, 0));
  assert.equal(row(11, 1), 128);
  assert.ok(row(12, 1) > 128 && row(19, 1) < 128);
  assert.ok(row(12, 2) > row(15, 2));
});

test('outer hill batches conserve triangles, shared vertices and complete edge bounds', () => {
  const shape = new T.PlaneGeometry(500, 500, 10, 10).rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(shape);
  const triangles = (index) =>
    Array.from({ length: index.length / 3 }, (_, i) => Array.from(index.slice(i * 3, i * 3 + 3)).join(','));
  const expected = triangles(shape.index.array);
  reliefTiles(mesh, 110);
  const seen = [];
  assert.ok(mesh.children.length > 1);
  mesh.traverse(({ geometry: g }) => {
    assert.equal(g.attributes.position, shape.attributes.position);
    assert.equal(g.index, shape.index);
    const { start, count } = g.drawRange;
    const sub = g.index.array.slice(start, start + count);
    for (const vertex of sub) {
      assert.ok(
        g.boundingBox.containsPoint(new T.Vector3().fromBufferAttribute(g.attributes.position, vertex)),
      );
    }
    seen.push(...triangles(sub));
  });
  assert.deepEqual(seen.sort(), expected.sort());
});
