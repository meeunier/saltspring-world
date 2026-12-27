import * as T from 'three';
import { fitSun } from './lighting/sun.ts';
import { shadowTaps } from './lighting/shading.ts';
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

test('sun projection preserves texel phase through a pan and change in ground height', () => {
  const sun = new T.DirectionalLight();
  sun.shadow.mapSize.set(2048, 2048);
  for (const size of [49, 68, 215, 500, 900]) {
    for (const elevation of [0.28, 0.84]) {
      const direction = new T.Vector3(-0.82, elevation, 0.59).normalize();
      const project = (x, y, z) => {
        sun.target.position.set(x, y, z);
        fitSun(sun, direction, size, 0);
        sun.position.copy(direction).multiplyScalar(915).add(sun.target.position);
        sun.updateMatrixWorld();
        sun.target.updateMatrixWorld();
        sun.shadow.updateMatrices(sun);
        return new T.Vector3(3501, 5, 9800).project(sun.shadow.camera).multiplyScalar(1024);
      };
      const delta = project(3504, 6, 9792).sub(project(3520, 7, 9808));
      for (const n of [delta.x, delta.y]) assert.ok(Math.abs(n - Math.round(n)) < 1e-8);
      const clear = sun.shadow.radius;
      fitSun(sun, direction, size, 1);
      assert.ok(sun.shadow.radius > clear);
    }
  }
});

test('a bare surface that casts and receives stays lit at every scale and cloud cover', () => {
  const sun = new T.DirectionalLight(), { shadow } = sun;
  shadow.mapSize.set(2048, 2048);
  Object.assign(shadow.camera, { near: 10, far: 1800 });
  const direction = new T.Vector3(-0.82, 0.84, 0.59).normalize();
  for (const size of [49, 68, 215, 500, 900]) for (const cloud of [0, 1]) for (const normal of [new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1)]) {
    fitSun(sun, direction, size, cloud);
    sun.position.copy(direction).multiplyScalar(915).add(sun.target.position);
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    shadow.updateMatrices(sun);
    const origin = new T.Vector3().applyMatrix4(shadow.matrix);
    const side = new T.Vector3(1, 0, 0), up = new T.Vector3().crossVectors(normal, side);
    const [a, b] = [side, up].map((v) => v.clone().applyMatrix4(shadow.matrix).sub(origin));
    const det = a.x * b.y - a.y * b.x;
    const depth = (x, y) => {
      const dx = x - origin.x, dy = y - origin.y;
      return origin.z + ((dx * b.y - dy * b.x) * a.z + (dy * a.x - dx * a.y) * b.z) / det;
    };
    let lit = 0, taps = 0;
    for (let n = 0; n < 200; n++) {
      const at = side.clone().multiplyScalar(n * 0.0137 * size / 49).addScaledVector(up, n * 0.0091 * size / 49)
        .addScaledVector(normal, shadow.normalBias).applyMatrix4(shadow.matrix);
      for (const [x, y] of shadowTaps) {
        const u = at.x * 2048 + x * shadow.radius - 0.5, v = at.y * 2048 + y * shadow.radius - 0.5;
        for (const i of [0, 1]) for (const j of [0, 1]) {
          const weight = Math.abs(1 - i - u + Math.floor(u)) * Math.abs(1 - j - v + Math.floor(v));
          if (at.z + shadow.bias <= depth((Math.floor(u) + i + 0.5) / 2048, (Math.floor(v) + j + 0.5) / 2048)) lit += weight;
          taps += weight;
        }
      }
    }
    assert.ok(lit / taps > (normal.y ? 0.97 : 0.9), `${(lit / taps).toFixed(3)} lit at ${size} m, cloud ${cloud}, normal ${normal.toArray()}`);
  }
});
