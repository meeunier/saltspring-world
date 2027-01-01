import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { clusters } from './clusters.ts';
import { leanShading } from './lighting/shading.ts';
import { seaDetail } from './sea.ts';
import { standInLayer } from './spot-share.ts';

const eye = (x) => new T.Vector3(x, 0, 0);
function stand(x, close, far, material) {
  const lod = new T.LOD();
  const batch = (shape) => {
    const mesh = new T.InstancedMesh(shape, material, 2);
    mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(x, 0, 0));
    mesh.setMatrixAt(1, new T.Matrix4().makeTranslation(x + 3, 0, 0));
    return mesh;
  };
  // The batches hold world positions, and the parent measures distance.
  lod.addLevel(batch(close), 0);
  lod.addLevel(batch(far), 100);
  return lod;
}

test('Distant stands draw together and separate again on approach', () => {
  const root = new T.Group(), material = new T.MeshLambertMaterial();
  const close = new T.SphereGeometry(1), far = new T.BoxGeometry();
  const stands = [10, 20, 30].map((x) => stand(x, close, far, material));
  root.add(...stands);
  const gather = clusters(root);
  const simple = stands.map((s) => s.levels[1].object);

  gather(eye(50));
  assert.equal(root.getObjectByName('Distant cluster'), undefined);

  gather(eye(500));
  const merged = root.getObjectByName('Distant cluster');
  assert.equal(merged.count, 6);
  assert.equal(merged.geometry, far);
  assert.equal(merged.material, material);
  assert.ok(merged.userData.ignorePick);
  const matrix = new T.Matrix4(), xs = [];
  for (let i = 0; i < 6; i++) {
    merged.getMatrixAt(i, matrix);
    xs.push(matrix.elements[12]);
  }
  assert.deepEqual(xs, [10, 13, 20, 23, 30, 33]);
  // Cameras skip the members. The pointer still finds them.
  const camera = new T.Camera(), pointer = new T.Raycaster();
  pointer.layers.enable(standInLayer);
  for (const mesh of simple) {
    assert.equal(mesh.layers.test(camera.layers), false);
    assert.equal(mesh.layers.test(pointer.layers), true);
  }

  // A long lens brings the close models back from the same spot.
  gather(eye(500), 8);
  assert.equal(merged.visible, false);
  gather(eye(500));
  assert.equal(merged.visible, true);

  gather(eye(50));
  assert.equal(merged.visible, false);
  for (const mesh of simple) assert.equal(mesh.layers.test(camera.layers), true);
});

test('Moving, floating and close-up batches never join a cluster', () => {
  const root = new T.Group(), material = new T.MeshLambertMaterial(), shape = new T.BoxGeometry();
  for (const mark of [{ closeUp: true }, { tideAnchored: true }, { movingBoat: true }])
    for (let i = 0; i < 2; i++) {
      const parent = new T.Group(), mesh = new T.InstancedMesh(shape, material, 1);
      mesh.setMatrixAt(0, new T.Matrix4());
      mesh.userData.rigidBatch = true;
      Object.assign(mark.closeUp ? mesh.userData : parent.userData, mark);
      parent.add(mesh);
      root.add(parent);
    }
  clusters(root)(eye(5000));
  assert.equal(root.getObjectByName('Distant cluster'), undefined);
});

test('Three still has every line that the lean lighting edits', () => {
  assert.equal(leanShading(), true);
});

test('The sea drops the otter wake only while no otter disturbs it', () => {
  const material = new T.ShaderMaterial({ defines: { OTTERS: '' }, uniforms: { time: { value: 0 } } });
  const sea = new T.Mesh(new T.PlaneGeometry(10, 10, 288, 288), material);
  const still = { bounds: new T.Vector4(1e6, 1e6, -1e6, -1e6), impact: new T.Vector4(0, 0, -1, 0) };
  const swimmer = { ...still };
  const detail = seaDetail(sea, [still, swimmer]), camera = new T.PerspectiveCamera();

  camera.position.y = 20;
  detail.update(camera);
  assert.equal('OTTERS' in sea.material.defines, false);
  assert.equal(sea.material.uniforms, material.uniforms);
  assert.ok(detail.spare.children.some((mesh) => mesh.material === material));
  const near = sea.geometry;

  swimmer.bounds = new T.Vector4(-1, -1, 1, 1);
  camera.position.y = 500;
  detail.update(camera);
  assert.equal(sea.material, material);
  assert.ok(sea.geometry.index.count < near.index.count / 3);
  assert.equal(sea.geometry.attributes.position, near.attributes.position);
});

test('The waves give way to the plain sea from the air', () => {
  const uniforms = { time: { value: 0 } };
  const plain = new T.ShaderMaterial({ defines: { OTTERS: '' }, uniforms });
  const rough = new T.ShaderMaterial({ defines: { OTTERS: '' }, uniforms: { ...uniforms, windMap: { value: null } } });
  const grid = new T.PlaneGeometry(10, 10, 12, 12), dense = new T.PlaneGeometry(10, 10, 24, 24);
  const sea = new T.Mesh(grid, plain), share = { value: 1 };
  const waves = { share, select(on) { sea.material = on ? rough : plain; sea.geometry = on ? dense : grid; } };
  const still = { bounds: new T.Vector4(1, 1, -1, -1), impact: new T.Vector4(0, 0, -1, 0) };
  const detail = seaDetail(sea, [still], waves), camera = new T.PerspectiveCamera();
  assert.equal(detail.spare.children.length, 4);
  const at = (y) => { camera.position.y = y; detail.update(camera); return share.value; };

  assert.equal(at(20), 1);
  assert.equal(sea.geometry, dense);
  assert.equal(sea.material.uniforms, rough.uniforms);
  assert.equal('OTTERS' in sea.material.defines, false);
  assert.ok(at(90) > 0 && share.value < 1);
  assert.equal(at(300), 0);
  assert.equal(sea.material.uniforms, plain.uniforms);
  assert.notEqual(sea.geometry, dense);
  // The water study holds either one at any height.
  detail.update(camera, 'waves');
  assert.equal(share.value, 1);
  assert.equal(sea.geometry, dense);
  camera.position.y = 20;
  detail.update(camera, 'plain');
  assert.equal(share.value, 0);
  assert.equal(sea.material.uniforms, plain.uniforms);
  still.bounds.set(-1, -1, 1, 1);
  at(20);
  assert.equal(sea.material, rough);
});
