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
  const [draw] = submit(pipeline, camera, tiles);
  const index = draw.geometry.index;
  index.clearUpdateRanges();
  assert.equal(packed(tiles.slice(0, 2)), version);
  assert.deepEqual(index.updateRanges, []);
  const prefix = draw.geometry.drawRange.count;
  packed([tiles[0], tiles[1], tiles[3]]);
  assert.deepEqual(index.updateRanges, [{ start: prefix, count: tiles[3].geometry.drawRange.count }]);
  packed(tiles.slice(1, 4));
  packed(tiles.slice(2, 5));
  pipeline.dispose();
});
test('water culling keeps every triangle touching the moving view, with its original winding', () => {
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
    const visible = [];
    const side = Math.sqrt(shape.attributes.position.count);
    const width = grid.parameters.widthSegments + 1;
    for (const first of shape.attributes.patchStart.array.slice(0, shape.instanceCount))
      for (const index of shape.index.array)
        visible.push(first + index + Math.floor(index / side) * (width - side));
    const triangles = new Map();
    for (let i = 0; i < visible.length; i += 3)
      triangles.set(visible[i] + ',' + visible[i + 1], visible[i + 2]);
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
      if (triangles.get(a + ',' + b) === c) {
        j += 3;
        continue;
      }
      const box = new T.Box3().setFromPoints([vertices[a], vertices[b], vertices[c]]);
      assert.equal(frustum.intersectsBox(box), false);
    }
    assert.equal(j, visible.length);
    const version = shape.attributes.patchStart.version;
    assert.equal(patches.select(camera, tide).attributes.patchStart.version, version);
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

test('a pan reuses identical visible runs and writes only the changed tail of a rigid batch', () => {
  const camera = lens();
  const pipe = new HarbourPipeline(camera, lens(), (_o, material) => material);
  pipe.active = true;
  const shape = new T.BoxGeometry(), paint = new T.MeshBasicMaterial();
  function post(x) {
    const mesh = new T.InstancedMesh(shape, paint, 1);
    mesh.userData.rigidBatch = true;
    mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(x, 0, -20));
    mesh.setColorAt(0, new T.Color(x, 0, 0));
    mesh.computeBoundingSphere();
    return mesh;
  }
  const a = post(0), b = post(1), c = post(2);
  const [draw] = submit(pipe, camera, [a, b, c]);
  const poses = draw.instanceMatrix, colours = draw.instanceColor;
  poses.clearUpdateRanges();
  colours.clearUpdateRanges();
  const version = poses.version;
  camera.position.x = 3;
  camera.updateMatrixWorld();
  submit(pipe, camera, [a, b, c]);
  assert.equal(poses.version, version);
  assert.deepEqual(colours.updateRanges, []);
  submit(pipe, camera, [a, c, b]);
  assert.deepEqual(poses.updateRanges, [{ start: 16, count: 32 }]);
  assert.deepEqual(colours.updateRanges, [{ start: 3, count: 6 }]);
  assert.equal(poses.array[28], 2);
  assert.equal(colours.getX(1), 2);
  submit(pipe, camera, [a, c]);
  assert.equal(draw.count, 2);
  // Another projection before GPU submission must include the earlier change.
  submit(pipe, camera, [a, c, post(3)]);
  assert.deepEqual(poses.updateRanges, [{ start: 16, count: 32 }]);
  assert.equal(colours.getX(2), 3);
  pipe.dispose();
});

test('dense billboard stands retain their original GPU buffers across camera changes', () => {
  const camera = lens();
  const pipe = new HarbourPipeline(camera, lens(), (_o, material) => material);
  pipe.active = true;
  const shape = new T.PlaneGeometry();
  shape.userData.treeBillboard = true;
  const stand = new T.InstancedMesh(shape, new T.MeshBasicMaterial(), 1000);
  stand.setColorAt(0, new T.Color(0x334411));
  for (const x of [0, 5, 10]) {
    camera.position.x = x;
    camera.updateMatrixWorld();
    assert.equal(submit(pipe, camera, [stand])[0], stand);
  }
  pipe.dispose();
});

test('dense trees share one GPU draw only when the complete matching stands are in view', () => {
  const main = lens(), mirror = lens(), light = lens();
  const pipe = new HarbourPipeline(main, mirror, (_o, m) => m);
  pipe.active = true;
  const shape = new T.PlaneGeometry(), paint = new T.MeshBasicMaterial();
  shape.userData.treeBillboard = true;
  function stand(x, count) {
    const mesh = new T.InstancedMesh(shape, paint, count);
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, -10 - i));
      mesh.setColorAt(i, new T.Color(x, 1, 0));
    }
    return mesh;
  }
  const a = stand(1, 300), b = stand(2, 400), c = stand(3, 500);
  const [packed] = submit(pipe, main, [a, b, c]);
  assert.equal(packed.count, 1200);
  for (const key of ['instanceMatrix', 'instanceColor']) {
    assert.deepEqual(packed[key].array, Float32Array.from([a, b, c].flatMap(o => Array.from(o[key].array))));
  }
  assert.deepEqual(submit(pipe, mirror, [a, c]), [a, c]);
  assert.equal(submit(pipe, mirror, [a, b, c])[0], packed);
  assert.deepEqual(submit(pipe, light, [a, b, c]), [a, b, c]);
  assert.deepEqual(submit(pipe, main, [b, a, c]), [b, a, c]);
  b.material = new T.MeshBasicMaterial();
  assert.deepEqual(submit(pipe, main, [a, b, c]), [a, b, c]);
  b.material = paint;
  b.count--;
  assert.deepEqual(new Set(submit(pipe, main, [a, b, c])), new Set([a, b, c]));
  b.count++;
  b.instanceMatrix.needsUpdate = true;
  assert.deepEqual(new Set(submit(pipe, main, [a, b, c])), new Set([a, b, c]));
  let disposed = 0;
  packed.addEventListener('dispose', () => disposed++);
  pipe.dispose();
  assert.equal(disposed, 1);
});

test('thin terrain tiles outside the view are rejected without clipping edge tiles', () => {
  const camera = lens();
  const pipe = new HarbourPipeline(camera, lens(), (_o, m) => m);
  pipe.active = true;
  const shape = new T.BoxGeometry(100, 1, 2).translate(0, 15, -10);
  shape.computeBoundingBox();
  const tile = new T.Mesh(shape, new T.MeshBasicMaterial());
  tile.userData.reliefTile = true;
  pipe.begin(camera, {});
  assert.equal(pipe.isCulled(tile, camera), true);
  tile.frustumCulled = false;
  assert.equal(pipe.isCulled(tile, camera), false);
  tile.frustumCulled = true;
  camera.position.y = 9;
  camera.updateMatrixWorld();
  pipe.begin(camera, {});
  assert.equal(pipe.isCulled(tile, camera), false);
  camera.position.y = 0;
  camera.updateMatrixWorld();
  pipe.begin(camera, {});
  tile.position.y = -15;
  tile.updateMatrixWorld();
  assert.equal(pipe.isCulled(tile, camera), false);
  pipe.dispose();
});

test('resident geometry shares poses while each camera selects its own visible parts', async () => {
  const { ResidentModels } = await import('./gpu/resident.ts');
  const main = lens(), mirror = lens(), scene = new T.Scene();
  mirror.lookAt(0, 0, 1);
  mirror.updateMatrixWorld();
  const shape = new T.BoxGeometry(), paint = new T.MeshLambertMaterial();
  function building(z) {
    const source = new T.InstancedMesh(shape, paint, 2);
    source.position.z = z;
    source.rotation.y = Math.PI / 2;
    source.scale.set(2, 3, 1);
    for (let i = 0; i < 2; i++) {
      source.setMatrixAt(i, new T.Matrix4().makeTranslation(i, 0, 0));
      source.setColorAt(i, new T.Color(i, 0.5, 1));
    }
    scene.add(source);
    return source;
  }
  const a = building(-10), b = building(12), c = building(-15);
  scene.updateMatrixWorld();
  const models = new ResidentModels(scene, paint);
  const pipe = new HarbourPipeline(main, mirror, (_o, m) => m, models);
  pipe.active = true;
  const slots = (draw) => Array.from(draw.geometry.attributes.modelSlot.array.slice(0, draw.geometry.instanceCount));
  const [draw] = submit(pipe, main, [a, b, c]);
  assert.deepEqual(slots(draw), [0, 1, 4, 5]);
  assert.deepEqual(slots(submit(pipe, mirror, [a, b, c])[0]), [2, 3]);
  assert.deepEqual(slots(draw), [0, 1, 4, 5]);
  assert.deepEqual(submit(pipe, lens(), [a, b, c]), [a, b, c]);
  const version = draw.geometry.attributes.modelSlot.version;
  submit(pipe, main, [a, b, c]);
  assert.equal(draw.geometry.attributes.modelSlot.version, version);
  b.position.z = -12;
  b.updateMatrixWorld();
  b.count = 1;
  assert.deepEqual(slots(submit(pipe, main, [a, b, c])[0]), [0, 1, 2, 4, 5]);
  a.instanceColor.needsUpdate = true;
  assert.deepEqual(submit(pipe, main, [a]), [a]);
  c.material = new T.MeshBasicMaterial();
  assert.deepEqual(submit(pipe, main, [c]), [c]);
  b.geometry = new T.SphereGeometry();
  assert.deepEqual(submit(pipe, main, [b]), [b]);
  pipe.dispose();
});
