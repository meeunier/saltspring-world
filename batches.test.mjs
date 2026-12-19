import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { HarbourPipeline } from './gpu/batches.ts';
import { waterPatches } from './water/patches.ts';
import { harbourHeight } from './water/harbour.ts';
import { reliefTiles } from './island/tiles.ts';

function lens() {
  const camera = new T.PerspectiveCamera(60, 1.6, 0.1, 10000);
  camera.coordinateSystem = T.WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

function submit(pipeline, camera, objects) {
  const items = [];
  const list = {
    push(...args) {
      items.push(args);
    },
    finish() {},
  };
  pipeline.begin(camera, {});
  for (const object of objects)
    pipeline.pushRenderItem(list, object, object.geometry, object.material, 0, 0, null, null);
  pipeline.finishRenderList(list);
  return items.map(([object]) => object);
}

test('draw batches preserve LOD prefixes, colours, mirror visibility and the full shadow pass', () => {
  const main = lens(),
    mirror = lens(),
    light = lens();
  mirror.lookAt(0, 0, 1);
  mirror.updateMatrixWorld();
  const pipe = new HarbourPipeline(main, mirror, (_o, m) => m);
  pipe.active = true;
  const geometry = new T.BoxGeometry(),
    paint = new T.MeshBasicMaterial();
  const make = (xs) => {
    const mesh = new T.InstancedMesh(geometry, paint, xs.length);
    mesh.userData.rigidBatch = true;
    xs.forEach(([x, z], i) => {
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, z));
      mesh.setColorAt(i, new T.Color(i + 1, 2, 3));
    });
    return mesh;
  };
  const a = make([
      [0, 5],
      [0, -6],
      [8, -10],
    ]),
    b = make([[0, -4]]);
  const [draw] = submit(pipe, main, [a, b]);
  assert.equal(draw.count, 3);
  assert.deepEqual(Array.from(draw.instanceColor.array.slice(0, 9)), [2, 2, 3, 3, 2, 3, 1, 2, 3]);
  assert.equal(submit(pipe, mirror, [a, b])[0].count, 1);
  assert.equal(draw.count, 3);
  assert.deepEqual(submit(pipe, light, [a, b]), [a, b]);
  assert.equal(a.count, 3);
  const version = draw.instanceMatrix.version;
  submit(pipe, main, [a, b]);
  assert.equal(draw.instanceMatrix.version, version);
  a.count = 1;
  assert.equal(submit(pipe, main, [a, b])[0].count, 1);
  assert.equal(submit(pipe, main, [a]).length, 0);
  a.count = 3;
  a.instanceMatrix.needsUpdate = true;
  assert.equal(submit(pipe, main, [a])[0], a);
  b.position.y = 12;
  b.updateMatrixWorld();
  assert.equal(submit(pipe, main, [b])[0], b);
  pipe.dispose();
});
test('relief batches concatenate only submitted draw ranges and update on tile changes', () => {
  const camera = lens(),
    pipeline = new HarbourPipeline(camera, lens(), (_o, m) => m);
  pipeline.active = true;
  const land = new T.Mesh(new T.PlaneGeometry(100, 100, 20, 20).rotateX(-Math.PI / 2));
  reliefTiles(land, 25);
  const tiles = [land, ...land.children];
  const packed = (order) => {
    const [{ geometry }] = submit(pipeline, camera, order);
    const want = order.flatMap(({ geometry: g }) =>
      Array.from(g.index.array.slice(g.drawRange.start, g.drawRange.start + g.drawRange.count)),
    );
    assert.deepEqual(Array.from(geometry.index.array.slice(0, geometry.drawRange.count)), want);
    return geometry.index.version;
  };
  packed([tiles[1]]);
  const version = packed(tiles);
  assert.equal(packed(tiles), version);
  packed(tiles.slice(1, 4));
  packed(tiles.slice(2, 5));
  pipeline.dispose();
});
test('water culling keeps every triangle touching the moving view, in its original order', () => {
  const grid = new T.PlaneGeometry(160, 160, 64, 64);
  const original = grid.index.array.slice();
  const patches = waterPatches(grid);
  const camera = lens(),
    p = grid.getAttribute('position');
  for (const [height, angle, tide] of [
    [1, 0, 0],
    [15, 1, 3],
    [38, 4.2, -2],
    [70, 2, 0],
  ]) {
    camera.position.set(-37, height, 58);
    camera.lookAt(-37 + 30 * Math.sin(angle), tide, 58 - 30 * Math.cos(angle));
    camera.updateMatrixWorld();
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
    );
    const shape = patches.select(camera, tide);
    const visible = shape.index.array.slice(0, shape.drawRange.count);
    assert.ok(visible.length > 0 && visible.length < original.length);
    const vertices = Array.from({ length: p.count }, (_, i) => {
      const x = p.getX(i) - 37,
        z = 58 - p.getY(i);
      return new T.Vector3(x, tide + harbourHeight(x, z, 4, camera.position), z);
    });
    let j = 0;
    for (let i = 0; i < original.length; i += 3) {
      const a = original[i],
        b = original[i + 1],
        c = original[i + 2];
      if (visible[j] === a && visible[j + 1] === b && visible[j + 2] === c) {
        j += 3;
        continue;
      }
      const box = new T.Box3().setFromPoints([vertices[a], vertices[b], vertices[c]]);
      assert.equal(frustum.intersectsBox(box), false);
    }
    assert.equal(j, visible.length);
    const version = shape.index.version;
    assert.equal(patches.select(camera, tide).index.version, version);
  }
  assert.deepEqual(grid.index.array, original);
  patches.dispose();
});

test('a camera can cross a visibility boundary without losing a post or exposing stale buffers', () => {
  const camera = lens(),
    pipeline = new HarbourPipeline(camera, lens(), (_o, m) => m);
  pipeline.active = true;
  const posts = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 201);
  posts.userData.rigidBatch = true;
  for (let i = 0; i < posts.count; i++) {
    posts.setMatrixAt(i, new T.Matrix4().makeTranslation(i - 100, 0, -15));
    posts.setColorAt(i, new T.Color(i, 0, 0));
  }
  const frustum = new T.Frustum();
  const pos = new T.Vector3();
  const revisions = new Set();
  const one = new T.Vector3(0.5, 0.5, 0.5);
  for (let frame = 0; frame < 120; frame++) {
    camera.position.x = frame * 0.14;
    camera.rotation.y = Math.sin(frame / 24) * 0.44;
    camera.zoom = 1 + frame / 200;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
    );
    const [draw] = submit(pipeline, camera, [posts]);
    revisions.add(draw.instanceMatrix.version);
    const visible = new Set();
    for (let i = 0; i < draw.count; i++) visible.add(draw.instanceColor.getX(i));
    for (let i = 0; i < posts.count; i++) {
      pos.set(i - 100, 0, -15);
      const box = new T.Box3(pos.clone().sub(one), pos.clone().add(one));
      if (frustum.intersectsBox(box)) assert.ok(visible.has(i), 'missing post ' + i + ' at frame ' + frame);
    }
  }
  assert.ok(revisions.size < 120 && revisions.size > 1);
  pipeline.dispose();
});

test('harbour compilation can draw a fleet proxy without overwriting the WebGL boat', () => {
  const camera = lens(), mirror = lens();
  const gl = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 1);
  gl.setColorAt(0, new T.Color(0x226688));
  const tint = gl.instanceColor;
  const gpu = new T.InstancedMesh(gl.geometry.clone(), new T.MeshLambertNodeMaterial(), 1);
  gpu.geometry.setAttribute('hullTint', tint);
  const pipeline = new HarbourPipeline(camera, mirror, () => gpu);
  pipeline.active = true;
  for (const view of [camera, mirror, lens()]) {
    const [boat] = submit(pipeline, view, [gl]);
    assert.equal(boat, gpu);
    assert.equal(boat.geometry.getAttribute('hullTint'), tint);
  }
  pipeline.active = false;
  assert.equal(submit(pipeline, camera, [gl])[0], gl);
  assert.equal(gl.instanceColor, tint);
  assert.equal(gl.geometry.hasAttribute('hullTint'), false);
});
