import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sunlight } from './hastings/pasture.ts';
import { pastureGrass } from './hastings/grass.ts';
import { createFlock } from './hastings/flock.ts';
import { crops, estateClearing } from './hastings/layout.ts';
import { estateStops } from './hastings/stops.ts';
import { decodeGrid } from './terrain/grid.ts';
import { elevation } from './elevation.ts';

test('the meadow stop looks across the flock at sheep height', () => {
  const stop = estateStops.find((s) => s.hash === 'hastings-sheep');
  const { axis, heights } = decodeGrid(readFileSync('terrain.bin').buffer);
  const mesh = elevation(axis, heights, 'mesh');
  const focus = stop.y - mesh(stop.x, stop.z);
  assert.ok(focus > 0.3 && focus < 0.9);
  assert.ok(createFlock().sheep.filter((s) => Math.hypot(s.x - stop.x, s.z - stop.z) < 2).length >= 2);
});

test('all 14 sheep keep roaming and grazing clear of each other, trees and crops', () => {
  const { sheep, advance } = createFlock();
  assert.equal(sheep.length, 14);
  const travel = sheep.map(() => 0);
  const grazing = sheep.map(() => 0);
  for (let frame = 0; frame < 3600; frame++) {
    const dt = frame % 2 ? 0.15 : 1 / 30;
    const before = sheep.map((s) => [s.x, s.z]);
    advance(dt);
    sheep.forEach(({ x, z, graze, walk, scale }, i) => {
      assert.ok(estateClearing(x, z));
      assert.ok(x < -73 && x > -113 && z < -344 && z > -401);
      for (let j = 0; j < i; j++) assert.ok(Math.hypot(x - sheep[j].x, z - sheep[j].z) >= 1.48);
      const distance = Math.hypot(x - before[i][0], z - before[i][1]);
      assert.ok(distance <= scale * dt * walk + 1e-10);
      if (graze === 1) {
        assert.equal(distance, 0);
        grazing[i] += dt;
      }
      travel[i] += distance;
    });
    if (frame === 1799 || frame === 3599) {
      assert.ok(travel.every((distance) => distance > 5));
      assert.ok(grazing.every((seconds) => seconds > 10));
      travel.fill(0);
      grazing.fill(0);
    }
  }
});

test('the local sheep asset includes the rig, surface maps and all three poses', () => {
  const data = readFileSync('hastings/sheep.glb');
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  assert.ok(gltf.nodes.some((n) => n.name === 'sheep' && n.skin === 0));
  for (const clip of ['idle', 'walk', 'graze']) assert.ok(gltf.animations.some((a) => a.name === clip));
  assert.ok(gltf.materials[0].normalTexture);
  assert.ok(gltf.materials[0].pbrMetallicRoughness.baseColorTexture);
  assert.ok(gltf.images.every((i) => i.mimeType === 'image/jpeg' && !i.uri));
});

test('the animated hooves meet the ground and the muzzle reaches the grass', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({
    name: 'geometry-only',
    loadTexture: async () => new T.Texture(),
  }));
  const { scene, animations } = await loader.parseAsync(readFileSync('hastings/sheep.glb').buffer, '');
  const body = scene.getObjectByName('sheep');
  const p = body.geometry.attributes.position;
  // Group vertices in the standing pose, then measure the deformed mesh in metres.
  const feet = [[], [], [], []];
  const muzzle = [];
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0.075) feet[(p.getX(i) > 0 ? 2 : 0) + (p.getZ(i) > 0 ? 1 : 0)].push(i);
    if (p.getZ(i) > 0.656) muzzle.push(i);
  }
  const point = new T.Vector3();
  function lowest(vertices) {
    let y = Infinity;
    for (const i of vertices) y = Math.min(y, body.getVertexPosition(i, point).y);
    return y;
  }
  const mixer = new T.AnimationMixer(scene);
  for (const name of ['idle', 'graze', 'walk']) {
    const clip = T.AnimationClip.findByName(animations, name);
    mixer.clipAction(clip).play();
    const lifted = new Set();
    for (let i = 0; i < 24; i++) {
      mixer.setTime((clip.duration * i) / 24);
      scene.updateMatrixWorld(true);
      const heights = feet.map(lowest);
      assert.ok(heights.every((y) => y > -0.01 && y < 0.1));
      assert.ok(heights.filter((y) => y < 0.01).length >= (name === 'walk' ? 2 : 4));
      heights.forEach((y, foot) => {
        if (y > 0.04) lifted.add(foot);
      });
      const nose = lowest(muzzle);
      assert.ok(name === 'graze' ? nose > -0.01 && nose < 0.07 : nose > 0.5);
    }
    if (name === 'walk') assert.equal(lifted.size, 4);
    mixer.stopAllAction();
  }
});

test('the pasture follows the hillside and leaves the angled crop beds clear', () => {
  const { axis, heights } = decodeGrid(readFileSync('terrain.bin').buffer);
  const height = elevation(axis, heights, 'mesh');
  const { group } = pastureGrass(height);
  const pose = new T.Matrix4();
  const c = Math.cos(crops.angle),
    s = Math.sin(crops.angle);
  assert.ok(group.children.length > 0);
  for (const plants of group.children) {
    assert.ok(plants.isInstancedMesh && plants.count > 0);
    for (let i = 0; i < plants.count; i++) {
      plants.getMatrixAt(i, pose);
      const [x, y, z] = pose.elements.slice(12, 15);
      assert.ok(estateClearing(x, z));
      assert.ok(Math.abs(y - height(x, z)) < 0.0001);
      const u = (x - crops.x) * c + (z - crops.z) * s;
      const v = (z - crops.z) * c - (x - crops.x) * s;
      assert.ok(
        !crops.rows.some(
          (row) => u >= row.u && u <= row.u + row.length && v >= row.v && v <= row.v + row.width,
        ),
      );
    }
  }
});

test('grass and terrain shadows fade together at night and before the distance cutoff', () => {
  const { axis } = decodeGrid(readFileSync('terrain.bin').buffer);
  const cast = sunlight(new T.Scene(), axis, () => 0);
  const grass = pastureGrass(() => 0);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  grass.group.children[0].material.onBeforeCompile(shader);
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, render() {} };
  function opacity(phase, distance) {
    cast.update(renderer, new T.Vector3(0, 1, 1).normalize(), phase, distance);
    grass.update(0, distance, cast);
    assert.equal(shader.uniforms.shadowStrength.value, cast.mesh.material.opacity);
    return cast.mesh.material.opacity;
  }
  const day = opacity(0, 10);
  const dusk = opacity(1, 10);
  const night = opacity(2, 10);
  assert.ok(day > dusk && dusk > night && night > 0);
  const fading = opacity(0, 36);
  assert.ok(fading < day && fading > 0);
  assert.equal(opacity(0, 42), 0);
});
