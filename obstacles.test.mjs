import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { Obstacles } from './obstacles.ts';
import { placeCamera } from './camera.ts';

function instance(geometry, x, y, z) {
  const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), 1);
  mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(x, y, z));
  return mesh;
}

test('mapped roofs respect the footprint and leave the opposite corner open', () => {
  const obstacles = new Obstacles();
  obstacles.roof([-6, -6], [12, -6], [-6, 12], 9);
  assert.ok(obstacles.height(0, 0, 0) > 9);
  assert.equal(obstacles.height(9, 9, 0, 2), 2);
  assert.equal(obstacles.height(0, 0, 0, 34), 34);
});

test('shop groups retain their rotation, and only the floating office follows the tide', () => {
  const obstacles = new Obstacles();
  const shop = new T.Group();
  shop.position.set(-24, 4, 24);
  shop.rotation.y = Math.PI / 4;
  shop.add(instance(new T.BoxGeometry(16, 6, 2), 2, 3, 0));
  obstacles.collect(shop);
  obstacles.collect(instance(new T.BoxGeometry(5, 4, 5), 0, 2, 0), true);
  for (const tide of [-2.65, 0.55]) {
    assert.ok(obstacles.height(-18, 18, tide) > 10);
    assert.equal(obstacles.height(-18, 30, tide, 6), 6);
    assert.ok(Math.abs(obstacles.height(0, 0, tide) - tide - 4.88) < 1e-6);
  }
});

test('trees block the trunk and canopy across cell boundaries but ground cover stays clear', () => {
  const obstacles = new Obstacles();
  const tree = instance(new T.ConeGeometry(3, 15, 8), 23, 8, 1);
  tree.userData.tree = true;
  obstacles.collect(tree);
  const grass = instance(new T.BoxGeometry(20, 2, 10), 31, 1, 1);
  grass.userData.groundCover = true;
  obstacles.collect(grass);
  assert.ok(obstacles.height(25.5, 1, 0) > 15.5);
  const ramp = obstacles.height(27.2, 1, 0, 2);
  assert.ok(ramp > 2 && ramp < 15.5);
  assert.equal(obstacles.height(28, 1, 0, 2), 2);
});

test('a single large gesture clears intervening walls and trees and settles at its destination', () => {
  const obstacles = new Obstacles();
  obstacles.collect(instance(new T.BoxGeometry(0.1, 7, 10), -4, 3.5, 1));
  const tree = instance(new T.ConeGeometry(2, 14, 8), 3, 7, 1);
  tree.userData.tree = true;
  obstacles.collect(tree);
  const previous = new T.Vector3(-10, 2, 1);
  const goal = new T.Vector3(10, 2, 1);
  for (let step = 0; step < 3; step++) {
    const eye = goal.clone();
    assert.equal(obstacles.clear(eye, previous, 0), step < 2);
    for (let i = 0; i <= 200; i++) {
      const p = previous.clone().lerp(eye, i / 200);
      assert.ok(p.y >= obstacles.height(p.x, p.z, 0));
    }
    previous.copy(eye);
  }
  assert.deepEqual(previous, goal);
});

test('zooming in under a shop canopy stops in front and a high orbit passes above it', () => {
  const obstacles = new Obstacles();
  obstacles.collect(instance(new T.BoxGeometry(12, 0.4, 6), 0, 7, 0));
  const camera = new T.PerspectiveCamera();
  const street = { angle: 0, min: 12, tilt: 0 };
  const target = new T.Vector3(0, 3, 0);
  for (const r of [3.5, 25]) {
    camera.position.copy(target);
    placeCamera(camera, { angle: 0, tilt: 1.52, r }, () => 0, 0, obstacles, undefined, street);
    if (r === 3.5) {
      assert.ok(camera.position.z > 3.7 && camera.position.y < 7);
    } else {
      assert.ok(camera.position.z < 2 && camera.position.y > 25);
    }
    const aim = camera.getWorldDirection(new T.Vector3());
    assert.ok(aim.dot(target.clone().sub(camera.position).normalize()) > 0.99999);
  }
});

test('a low inland orbit clears the trees between the eye and the marina without changing street views', () => {
  const obstacles = new Obstacles();
  const tree = instance(new T.ConeGeometry(4, 20, 8), 0, 10, 80);
  tree.userData.tree = true;
  obstacles.collect(tree);
  for (const openWater of [true, false]) {
    const camera = new T.PerspectiveCamera();
    placeCamera(
      camera,
      { angle: 0, tilt: 0.06, r: 160 },
      () => 0,
      0,
      obstacles,
      undefined,
      undefined,
      openWater,
    );
    const sightHeight = (camera.position.y * 80) / camera.position.z;
    if (openWater) assert.ok(sightHeight > 20);
    else assert.ok(sightHeight < 6);
  }
});

test('high camera sweeps skip low cells and still clear floating obstacles at high tide', () => {
  const obstacles = new Obstacles();
  obstacles.collect(instance(new T.BoxGeometry(8, 6, 6), 80, 3, 0), true);
  const target = new T.Vector3();
  const eye = new T.Vector3(100, 14, 0);
  obstacles.sightline(eye, target, -2);
  assert.equal(eye.y, 14);
  obstacles.sightline(eye, target, 2);
  assert.ok(eye.y > 16);
  const from = new T.Vector3(40, 8, 0);
  const to = new T.Vector3(120, 8, 0);
  assert.equal(obstacles.clear(to, from, -2), false);
  assert.equal(obstacles.clear(to, from, 2), true);
  assert.ok(Math.abs(to.y - 8.88) < 1e-6);
  assert.equal(to.x, from.x);
});
