import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { coarseTile, detailLevel } from './detail.ts';
test('distant terrain preserves every edge vertex, orientation and total area', () => {
  const n = 749;
  for (const start of [0, 704]) {
    const edge = Math.min(64, n - start - 1);
    const tile = coarseTile(new T.BufferGeometry(), start, start, n, new Int16Array(n * n));
    const idx = tile.index.array;
    const used = new Set(idx);
    let area = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = idx.slice(i, i + 3);
      const x = (j) => j % n,
        z = (j) => Math.floor(j / n);
      const double = (z(b) - z(a)) * (x(c) - x(a)) - (x(b) - x(a)) * (z(c) - z(a));
      assert.ok(double > 0);
      area += double / 2;
    }
    assert.equal(area, edge * edge);
    assert.ok(idx.length < (6 * edge * edge) / 3);
    for (let i = 0; i <= edge; i++)
      for (const j of [start, start + edge]) {
        assert.ok(used.has(j * n + i + start));
        assert.ok(used.has((i + start) * n + j));
      }
  }
});
test('returning to a close-up restores hidden detail and full geometry', () => {
  const scene = new T.Scene(),
    full = new T.BoxGeometry(),
    mesh = new T.InstancedMesh(full, new T.MeshBasicMaterial(), 3);
  mesh.userData = { counts: [3, 2, 0], coarse: new T.PlaneGeometry(), switchAt: 200 };
  scene.add(mesh);
  const update = detailLevel(scene);
  for (const [d, count] of [
    [600, 0],
    [170, 2],
    [2, 3],
  ]) {
    update(new T.Vector3(d, 0, 0));
    assert.equal(mesh.count, count);
    assert.equal(mesh.visible, count > 0);
    assert.equal(mesh.geometry, d > 200 ? mesh.userData.coarse : full);
  }
});

test('a long pier cannot keep every fitting active outside its nearest face', () => {
  const scene = new T.Scene();
  const bolts = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 2);
  bolts.setMatrixAt(0, new T.Matrix4().makeTranslation(-160, 0, 0));
  bolts.setMatrixAt(1, new T.Matrix4().makeTranslation(160, 0, 0));
  bolts.userData.counts = [2, 0, 0];
  scene.add(bolts);
  const update = detailLevel(scene);
  update(new T.Vector3(0, 190, 0));
  assert.equal(bolts.count, 0);
  update(new T.Vector3(158, 1, 0));
  assert.equal(bolts.count, 2);
});
