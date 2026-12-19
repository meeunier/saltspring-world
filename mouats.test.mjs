import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileFunction } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import * as T from 'three';

async function bundleHarness() {
  const rootDir = fileURLToPath(new URL('.', import.meta.url));
  const build = await rolldown({
    input: '\0mouats-test-harness',
    cwd: rootDir,
    platform: 'node',
    plugins: [
      {
        name: 'mouats-test-harness',
        resolveId(id) {
          if (id === '\0mouats-test-harness') return id;
          if (id.endsWith('.glb?inline')) return '\0unused';
        },
        load(id) {
          if (id === '\0unused') return "export default ''";
          if (id === '\0mouats-test-harness') {
            return `
              export * as THREE from 'three';
              export { mouats, harbourBuilding } from './downtown/mouats';
              export { CLAPBOARD_GEO, CORBEL_GEO, AWNING_CHEEK_GEO, detailHash } from './downtown/mouats-detail';
              export { Front } from './waterfront/front';
              export { Signs } from './downtown/signs';
              export { Model, random } from './model';
              export { Obstacles } from './obstacles';
            `;
          }
        },
      },
    ],
  });
  try {
    const { output } = await build.generate({ format: 'cjs', codeSplitting: false });
    const mod = { exports: {} };
    compileFunction(output[0].code, ['module', 'exports', 'Path2D', 'document'])(mod, mod.exports, Path2D, {
      createElement: () => createCanvas(1, 1),
    });
    return mod.exports;
  } finally {
    await build.close();
  }
}

function signedVolume(geo) {
  const pos = geo.getAttribute('position');
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    cross = new T.Vector3();
  let vol = 0;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    cross.crossVectors(b, c);
    vol += a.dot(cross) / 6;
  }
  return vol;
}

test('custom Mouat’s architectural geometries have closed outward winding and unit bounds', async () => {
  const { CLAPBOARD_GEO, CORBEL_GEO, AWNING_CHEEK_GEO, detailHash } = await bundleHarness();
  for (const [name, geo] of [
    ['CLAPBOARD_GEO', CLAPBOARD_GEO],
    ['CORBEL_GEO', CORBEL_GEO],
    ['AWNING_CHEEK_GEO', AWNING_CHEEK_GEO],
  ]) {
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    assert.ok(pos.count > 0 && pos.count % 3 === 0, `${name} triangle count`);
    assert.equal(norm.count, pos.count, `${name} normals`);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      assert.ok(Math.abs(len - 1) < 1e-4, `${name} unit normal at ${i}`);
    }
    const vol = signedVolume(geo);
    assert.ok(vol > 0.1 && vol < 1, `${name} positive outward volume (${vol})`);
    geo.computeBoundingBox();
    const min = geo.boundingBox.min,
      max = geo.boundingBox.max;
    assert.ok(Math.abs(min.x + 0.5) < 1e-5 && Math.abs(max.x - 0.5) < 1e-5, `${name} x bounds`);
    assert.ok(Math.abs(min.y + 0.5) < 1e-5 && Math.abs(max.y - 0.5) < 1e-5, `${name} y bounds`);
    assert.ok(Math.abs(min.z + 0.5) < 1e-5 && Math.abs(max.z - 0.5) < 1e-5, `${name} z bounds`);
  }
  assert.equal(detailHash(11, 22, 33), detailHash(11, 22, 33));
  assert.notEqual(detailHash(11, 22, 33), detailHash(11, 23, 33));
});

test('mouats() batches cleanly, preserves signs, never advances random(), and keeps canopy walkways clear', async () => {
  const { THREE, mouats, Front, Signs, Model, random, Obstacles } = await bundleHarness();
  const baselineRng = (await bundleHarness()).random();
  const scene = new THREE.Scene();
  const model = new Model();
  const signs = new Signs();
  const addedSigns = [];
  const origAdd = signs.add.bind(signs);
  signs.add = (...args) => {
    addedSigns.push({
      x: args[1],
      y: args[2],
      z: args[3],
      text: typeof args[6] === 'string' ? args[6] : args[11] ?? 'custom',
    });
    return origAdd(...args);
  };

  const front = new Front(scene, 'Mouat’s Home Hardware', 0, 0, 0, 0);
  front.root.updateMatrix();
  mouats(front, signs);
  front.appendTo(model, front.root.matrix);
  scene.remove(front.root);
  model.bake(scene);
  signs.finish(scene);

  // Shared random() sequence must remain untouched.
  assert.equal(random(), baselineRng, 'mouats() must not call shared random()');

  // Count instanced draw calls and total instances.
  const instanced = [];
  let totalInstances = 0;
  scene.traverse((obj) => {
    if (obj.isInstancedMesh) {
      instanced.push(obj);
      totalInstances += obj.count;
    }
  });
  assert.ok(instanced.length <= 14, `expected compact draw call batching, got ${instanced.length}`);
  assert.ok(totalInstances > 2000 && totalInstances < 10000, `reasonable instance budget (${totalInstances})`);

  // Landmark signs and displays stay intact.
  const labels = addedSigns.map((s) => s.text);
  assert.equal(labels.filter((t) => t === 'MOUAT’S').length, 2);
  assert.equal(labels.filter((t) => t === 'Dragonfly Art Supplies').length, 1);
  assert.equal(labels.filter((t) => t === 'canada').length, 6);
  assert.equal(labels.filter((t) => t === 'hardware' || t === 'garden-tools').length, 14);
  assert.equal(labels.filter((t) => t === 'gifts').length, 1);

  // Pedestrian clearance under the Purvis canopy (z = 1.2 in front of wall at z = -0.9 -> z = 0.3).
  const obstacles = new Obstacles();
  obstacles.collect(scene);
  for (const x of [-10, -4.5, 2, 11]) {
    const hit = obstacles.resolvePedestrian(x, 0.4, 0.05, 0.42, 1.75);
    assert.ok(
      Math.hypot(hit.x - x, hit.z - 0.4) < 0.01,
      `Purvis walkway under canopy at x=${x} should stay unobstructed`,
    );
  }
  // Pedestrian clearance under the West forecourt canopy (local x = -19.5, z = -7.5).
  for (const z of [-11, -7.5, -4]) {
    const hit = obstacles.resolvePedestrian(-19.5, z, 0.05, 0.42, 1.75);
    assert.ok(
      Math.hypot(hit.x + 19.5, hit.z - z) < 0.01,
      `West forecourt walkway under canopy at z=${z} should stay unobstructed`,
    );
  }
});
