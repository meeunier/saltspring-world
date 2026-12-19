import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { boardwalk } from './waterfront/boardwalk.ts';
import { pane, shopGlass } from './downtown/mouats-glass.ts';
import { deckBoards, sidingPanel, paving } from './downtown/street-materials.ts';
import { displayKind } from './downtown/shop-displays.ts';
import { readFileSync } from 'node:fs';
import { decodeGrid } from './terrain/grid.ts';
import { elevation } from './elevation.ts';
import { gradeThresholds } from './downtown/thresholds.ts';
import { fronts, local, shops } from './downtown/layout.ts';

test('shop illustrations follow the tenants and fit in three additional rows of the atlas', () => {
  const kinds = new Set(shops.map((s) => displayKind(s.key)));
  assert.equal(kinds.size, 12);
  assert.equal(displayKind('black-sheep-books'), 'books');
  assert.equal(displayKind('barbs-bakery-bistro'), 'bakery');
  assert.equal(displayKind('the-local-bar'), 'bottles');
  assert.equal(displayKind('gallery-8'), 'art');
  assert.equal(displayKind('osisi-boutique'), 'apparel');
});

test('a distant group shares the boardwalk downloads, even if the camera moves during loading', (t) => {
  const scene = new T.Scene(),
    building = new T.Group();
  scene.add(building);
  building.position.set(-112, 4, 650);
  building.rotation.y = 1.38;
  function batch(shape, group = building) {
    const mesh = new T.InstancedMesh(shape, new T.MeshBasicMaterial(), 1);
    group.add(mesh);
    return mesh;
  }
  const deck = batch(deckBoards),
    wall = batch(sidingPanel),
    stone = batch(paving);
  const glass = batch(pane),
    other = batch(pane, scene);
  scene.updateMatrixWorld();
  const requests = [];
  t.mock.method(T.TextureLoader.prototype, 'load', (url, resolve) => {
    const map = new T.Texture();
    requests.push({ url, finish: () => resolve(map), map });
    return map;
  });
  let frames = 0;
  const refresh = () => frames++;
  const timber = boardwalk(scene, () => 0, refresh, new T.BufferGeometry());
  const windows = shopGlass(scene, refresh);
  const move = (eye, phase = 0) => {
    windows(eye, phase);
    timber(eye);
  };
  const overview = new T.Vector3(0, 400, 0);
  move(overview);
  assert.equal(requests.length, 0);
  move(building.position);
  assert.equal(requests.length, 3);
  assert.equal(glass.visible, false);
  assert.equal(deck.material.color.getHexString(), 'a99675');
  move(overview);
  for (const request of requests.reverse()) request.finish();
  assert.equal(frames, 3);
  assert.equal(glass.visible, false);
  move(building.position, 2);
  assert.equal(glass.visible, true);
  assert.equal(glass.material.uniforms.hour.value, 2);
  assert.equal(other.visible, false);
  assert.equal(glass.material, other.material);
  assert.equal(stone.material.map, null);
  const walk = scene.children.at(-1).material;
  assert.ok(walk.normalMap && walk.map);
  for (const mesh of [wall, deck]) {
    assert.equal(mesh.material.map, walk.map);
    assert.equal(mesh.material.normalMap, walk.normalMap);
    assert.equal(mesh.material.roughnessMap, walk.normalMap);
  }
  for (const mesh of [glass, wall, deck, stone]) assert.equal(mesh.userData.ignorePick, true);
  move(new T.Vector3());
  assert.equal(glass.visible, false);
  assert.equal(other.visible, true);
  assert.equal(requests.length, 3);
});

test('uphill shop approaches clear the doors without lowering the rest of town', () => {
  const data = readFileSync(new URL('./terrain.bin', import.meta.url));
  const grid = decodeGrid(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  const { axis, heights, n } = grid;
  const original = heights.slice();
  gradeThresholds(grid);
  const base = elevation(axis, heights),
    mesh = elevation(axis, heights, 'mesh');
  const before = elevation(axis, original);
  for (const f of fronts) {
    const level = Math.max(4.17, base(f.x, f.z) + 0.07);
    assert.ok(Math.abs(before(f.x, f.z) - base(f.x, f.z)) < 0.1, f.name);
    for (let u = -f.width / 2; u <= f.width / 2; u += 0.25) {
      for (const v of [0, 1, 2.3]) {
        const { x, z } = local(f, u, v);
        assert.ok(mesh(x, z) <= level + 0.02, f.name);
      }
    }
  }
  for (let i = 0; i < heights.length; i++) {
    if (original[i] === heights[i]) continue;
    assert.ok(axis[i % n] < -70 && axis[Math.floor(i / n)] > 340);
  }
});
