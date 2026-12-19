import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { centre, georgePose, scale } from './hastings/george-pose.ts';
import { cycle, georgeAt } from './hastings/george-path.ts';
import { site, gradeEstate } from './hastings/layout.ts';
import { estateStops } from './hastings/stops.ts';

test('George pauses along the porch and turns only by walking', () => {
  const { x, z, yaw } = site.office;
  let previous = georgeAt(0);
  for (let i = 1; i <= cycle * 100; i++) {
    const p = georgeAt(i / 100);
    const along = (p.x - x) * Math.cos(yaw) - (p.z - z) * Math.sin(yaw);
    const out = (p.x - x) * Math.sin(yaw) + (p.z - z) * Math.cos(yaw);
    assert.ok(Math.abs(along) < 3);
    assert.ok(out > 5.28 && out < 7);
    const distance = Math.hypot(p.x - previous.x, p.z - previous.z);
    assert.ok(distance < 0.005);
    const turn = Math.acos(Math.min(1, Math.cos(p.yaw - previous.yaw)));
    assert.ok(turn <= distance / 0.77 + 1e-7);
    previous = p;
  }
  assert.deepEqual(previous, georgeAt(0));
  assert.equal(georgeAt(2).sit, 1);
  assert.equal(georgeAt(16).inspect, 1);
  assert.equal(georgeAt(10).walk, 1);
  for (const t of [1, 15, 26, 42, 60]) {
    assert.equal(georgeAt(t).distance, georgeAt(t + 2).distance);
  }
});

test('arrival, reception and George are consecutive stops with distinct links', () => {
  const start = estateStops.findIndex((s) => s.hash === 'hastings-arrival');
  assert.deepEqual(
    estateStops.slice(start, start + 3).map((s) => s.hash),
    ['hastings-arrival', 'hastings-reception', 'hastings-george'],
  );
});

test('reception and barn foundations retain their height and the remote meadow is untouched', () => {
  for (const p of [site.office, site.barn]) assert.equal(gradeEstate(p.x, p.z, 18), p.level - 0.27);
  assert.equal(gradeEstate(-86, -373, 17), 17);
});

test('George has 4K colour and normal maps and plants his paws in each pose', async () => {
  const bytes = readFileSync('hastings/george.glb');
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const bin = 28 + bytes.readUInt32LE(12);
  const material = doc.materials[0];
  for (const map of [material.normalTexture, material.pbrMetallicRoughness.baseColorTexture]) {
    const image = doc.images[doc.textures[map.index].source];
    const { byteOffset = 0, byteLength } = doc.bufferViews[image.bufferView];
    const { width, height } = await sharp(
      bytes.subarray(bin + byteOffset, bin + byteOffset + byteLength),
    ).metadata();
    assert.deepEqual([width, height], [4096, 4096]);
  }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({
    name: 'geometry-only',
    loadTexture: async () => new T.Texture(),
  }));
  const { scene, animations } = await loader.parseAsync(bytes.buffer, '');
  const body = scene.getObjectByName('George');
  assert.ok(body.skeleton.getBoneByName('head'));
  assert.equal(body.geometry.index.count / 3, 300000);
  const pose = georgePose(scene, body, T.AnimationClip.findByName(animations, 'sit'));
  const point = new T.Vector3();
  const paws = [[], [], [], []];
  scene.updateMatrixWorld(true);
  for (let i = 0; i < body.geometry.attributes.position.count; i++) {
    body.getVertexPosition(i, point);
    if (point.y < 0.01) paws[(point.x > 0 ? 2 : 0) + (point.z > 0.13 ? 1 : 0)].push(i);
  }
  assert.ok(paws.every((paw) => paw.length > 0));
  const toes = ['rearToeR', 'frontToeR', 'rearToeL', 'frontToeL'].map((name) =>
    body.skeleton.getBoneByName(name),
  );
  const lifted = new Set();
  const last = [];
  for (let frame = 0; frame <= cycle * 12; frame++) {
    const t = frame / 12;
    const p = georgeAt(t);
    pose(p);
    scene.updateMatrixWorld(true);
    const heights = paws.map(
      (paw) => Math.min(...paw.map((v) => body.getVertexPosition(v, point).y)) * scale,
    );
    assert.ok(
      heights.every((y) => y > -0.009 && y < 0.04),
      t + 's paw heights ' + heights,
    );
    assert.ok(heights.filter((y) => y < 0.008).length >= 2, t + 's support ' + heights);
    toes.forEach((toe, i) => {
      if (heights[i] > 0.018) lifted.add(i);
      const pos = toe.getWorldPosition(new T.Vector3()).multiplyScalar(scale);
      pos.z -= centre;
      pos.applyAxisAngle(T.Object3D.DEFAULT_UP, p.yaw);
      pos.x += p.x;
      pos.z += p.z;
      // A supporting paw should stay on the same patch of gravel through a bend.
      if (p.walk === 1 && last[i]?.walk === 1 && heights[i] < 0.003 && last[i].height < 0.003) {
        const drift = pos.distanceTo(last[i].pos);
        assert.ok(drift < 0.009, t + 's toe ' + i + ' slipped ' + drift);
      }
      last[i] = { pos, height: heights[i], walk: p.walk };
    });
  }
  assert.equal(lifted.size, 4);
});
