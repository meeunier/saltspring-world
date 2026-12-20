import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createWake } from './otter-wake.ts';
import { seascape, swell } from './sea.ts';
import { spectrum, supportsHalfFloatRenderTarget } from './water/spectrum.ts';
import { exposure, harbourHeight, harbourWater } from './water/harbour.ts';
import { reflectedCamera, reflectionCache } from './water/mirror.ts';
import { passage } from './passage.ts';

function mockRenderer(extensions = []) {
  const supported = new Set(extensions);
  let target = null;
  let renders = 0;
  return {
    extensions: { has: (name) => supported.has(name) },
    shadowMap: { needsUpdate: true },
    getRenderTarget: () => target,
    setRenderTarget: (next) => { target = next; },
    render: () => { renders++; },
    get renders() { return renders; },
  };
}

function waterScene() {
  const scene = new T.Scene();
  const normals = new T.DataTexture(new Uint8Array(4), 1, 1);
  const sea = seascape(new Int16Array(16), 4, normals, Array.from({ length: 3 }, createWake));
  sea.userData.pickSurface = 'water';
  scene.add(sea);
  return { scene, sea };
}

test('both wind bands are repeatable, have no mean offset and retain their RMS heights', () => {
  const seed = spectrum();
  assert.deepEqual(seed, spectrum());
  assert.deepEqual([...seed.slice(0, 4)], [0, 0, 0, 0]);
  for (const [band, rms] of [0.021, 0.0024].entries()) {
    let variance = 0;
    for (let i = band * 2; i < seed.length; i += 4)
      variance += (seed[i] ** 2 + seed[i + 1] ** 2) / 2;
    assert.ok(Math.abs(Math.sqrt(variance) - rms) < 1e-8);
  }
});

test('the launch and foam sample the same sheltered long waves', () => {
  assert.ok(exposure(50, 200) < exposure(165, 200));
  assert.ok(exposure(165, 200) < exposure(550, 200));
  const floats = new T.Group();
  const model = new T.Group();
  const move = passage(floats, model);
  const wake = floats.children.find(child => child.isMesh).geometry.getAttribute('position');
  for (const t of [0, 6, 35, 91]) {
    const { x, y, z } = move(t, 1, harbourHeight);
    const angle = model.parent.rotation.y;
    const dx = 3 * Math.sin(angle), dz = 3 * Math.cos(angle);
    const expected = (harbourHeight(x + dx, z + dz, t) + harbourHeight(x - dx, z - dz, t)) / 2;
    assert.ok(Math.abs(y - expected) < 1e-8);
    for (let i = 0; i < wake.count; i += 31) {
      const surface = harbourHeight(wake.getX(i), wake.getZ(i), t);
      assert.ok(Math.abs(wake.getY(i) - surface - 0.055) < 0.00001);
    }
  }
  // Distant cameras see a flat mesh beyond 105 m; the hull and wake fade with it.
  const farCamera = { x: 283, z: 1125 };
  const nearCamera = { x: 200, z: 170 };
  const midCamera = { x: 270, z: 175 };
  assert.equal(harbourHeight(195, 175, 6, nearCamera), harbourHeight(195, 175, 6));
  const midFade = harbourHeight(195, 175, 6, midCamera) / harbourHeight(195, 175, 6);
  assert.ok(midFade > 0 && midFade < 1);
  assert.equal(harbourHeight(195, 175, 6, farCamera), 0);
  const { y: farY } = move(6, 1, (x, z, t) => harbourHeight(x, z, t, farCamera));
  assert.equal(farY, 0);
  for (let i = 0; i < wake.count; i++) {
    assert.ok(Math.abs(wake.getY(i) - 0.055) < 1e-6);
  }
});

test('the wave fade follows sub-metre camera motion across grid boundaries', () => {
  const wave = harbourHeight(195, 175, 6);
  for (const x of [270.249, 270.25, 270.251]) {
    const camera = { x, z: 175.12 };
    const fade = 1 - T.MathUtils.smoothstep(Math.hypot(x - 195, camera.z - 175), 44, 105);
    assert.equal(harbourHeight(195, 175, 6, camera), wave * fade);
  }
});

test('tracking refreshes the mirror only for the frames that request it', () => {
  for (const extensions of [[], ['EXT_color_buffer_float']]) {
    const { scene, sea } = waterScene();
    const water = harbourWater(mockRenderer(extensions), scene);
    water.update(6, true);
    assert.equal(sea.userData.refreshReflection, true);
    water.update(6);
    assert.equal(sea.userData.refreshReflection, false);
  }
});

test('harbourWater enables spectral water with reflection caching intact and supports comparison toggles', () => {
  assert.equal(supportsHalfFloatRenderTarget(mockRenderer()), false);
  assert.equal(supportsHalfFloatRenderTarget(mockRenderer(['EXT_color_buffer_float'])), true);
  assert.equal(supportsHalfFloatRenderTarget(mockRenderer(['EXT_color_buffer_half_float'])), true);

  const { scene, sea } = waterScene();
  const originalMaterial = sea.material;
  const originalGeometry = sea.geometry;
  const renderer = mockRenderer(['EXT_color_buffer_half_float']);
  const sentinel = {};
  renderer.setRenderTarget(sentinel);

  const water = harbourWater(renderer, scene);
  assert.equal(water.supported, true);
  assert.equal(sea.material.uniforms.mirrorSampler.value.type, T.HalfFloatType);
  assert.notEqual(sea.material, originalMaterial);
  assert.notEqual(sea.geometry, originalGeometry);
  assert.equal(sea.userData.refreshReflection, undefined);
  assert.equal(water.height(), harbourHeight);
  assert.equal(sea.material.uniforms.seconds, originalMaterial.uniforms.seconds);
  assert.equal(sea.material.uniforms.eye, originalMaterial.uniforms.eye);
  assert.equal(sea.material.uniforms.mirrorSampler, originalMaterial.uniforms.mirrorSampler);
  assert.ok(sea.material.uniforms.windMap.value);

  water.update(6);
  assert.equal(renderer.renders, 16);
  assert.equal(renderer.getRenderTarget(), sentinel);
  assert.equal(renderer.shadowMap.needsUpdate, true);

  // Repeated updates at the same timestamp reuse the current slope map.
  water.update(6);
  assert.equal(renderer.renders, 16);

  // Comparison mode can switch back to the original water without draw re-enabling spectral.
  assert.equal(water.select(false, 6), undefined);
  assert.equal(sea.material, originalMaterial);
  assert.equal(sea.geometry, originalGeometry);
  assert.equal(water.height(), undefined);
  water.update(7);
  assert.equal(renderer.renders, 16);

  // Switching back restores spectral water and updates the FFT for the new time.
  assert.equal(water.select(true, 7), harbourHeight);
  assert.notEqual(sea.material, originalMaterial);
  assert.notEqual(sea.geometry, originalGeometry);
  assert.equal(renderer.renders, 32);
});

test('harbourWater falls back to original seascape and swell when half-float render targets are unavailable', () => {
  const { scene, sea } = waterScene();
  const originalMaterial = sea.material;
  const originalGeometry = sea.geometry;
  const renderer = mockRenderer();

  const water = harbourWater(renderer, scene);
  assert.equal(water.supported, false);
  assert.equal(sea.material.uniforms.mirrorSampler.value.type, T.UnsignedByteType);
  assert.equal(sea.material, originalMaterial);
  assert.equal(sea.geometry, originalGeometry);
  assert.equal(sea.userData.refreshReflection, undefined);
  assert.equal(water.height(), undefined);
  assert.equal(water.select(true, 6), undefined);
  water.update(6);
  assert.equal(renderer.renders, 0);

  const floats = new T.Group();
  const model = new T.Group();
  const move = passage(floats, model);
  const wake = floats.children.find(child => child.isMesh).geometry.getAttribute('position');
  const { x, y, z } = move(6, 1, water.height());
  const angle = model.parent.rotation.y;
  const dx = 3 * Math.sin(angle), dz = 3 * Math.cos(angle);
  const expected = (swell(x + dx, z + dz, 6) + swell(x - dx, z - dz, 6)) / 2;
  assert.ok(Math.abs(y - expected) < 1e-8);
  for (let i = 0; i < wake.count; i += 31) {
    const surface = swell(wake.getX(i), wake.getZ(i), 6);
    assert.ok(Math.abs(wake.getY(i) - surface - 0.055) < 0.00001);
  }
});

test('WebGPU reflection clips at the tide plane even with a tilted, zoomed camera', () => {
  const source = new T.PerspectiveCamera(52, 1.6, .2, 10000);
  const mirror = new T.PerspectiveCamera();
  const project = new T.Matrix4();
  for (const level of [-1.7, 0, 2.3]) {
    source.position.set(21, 7, 40);
    source.zoom = 1.4;
    source.lookAt(5, level, -3);
    source.rotateZ(.14);
    source.updateProjectionMatrix();
    source.updateMatrixWorld();
    reflectedCamera(source, level, mirror, project);
    assert.equal(mirror.coordinateSystem, T.WebGPUCoordinateSystem);
    assert.equal(mirror.position.y, 2 * level - source.position.y);
    const point = (y) => new T.Vector3(6, level + y, -2).applyMatrix4(project);
    assert.ok(Math.abs(point(0).z) < 1e-7);
    assert.ok(point(-1).z < 0);
    assert.ok(point(1).z > 0 && point(1).z < 1);
    const direct = new T.Vector3(6, level, -2).project(source);
    assert.ok(Math.abs(point(0).x + direct.x) < 1e-7);
    assert.ok(Math.abs(point(0).y - direct.y) < 1e-7);
  }
});

test('the WebGPU mirror refreshes on tracking, tide, paused moves, zoom and clock reset', () => {
  const camera = new T.PerspectiveCamera();
  const refresh = reflectionCache();
  assert.equal(refresh(camera, 1, 0, false), true);
  assert.equal(refresh(camera, 1.1, 0, false), false);
  assert.equal(refresh(camera, 1.23, 0, false), true);
  for (let i = 1; i <= 6; i++) {
    camera.position.x += .05;
    camera.updateMatrixWorld();
    assert.equal(refresh(camera, 1.23 + i / 60, 0, true), true);
  }
  assert.equal(refresh(camera, 1.34, 1, false), true);
  assert.equal(refresh(camera, 1.34, 1, false), false);
  camera.position.x++;
  camera.updateMatrixWorld();
  assert.equal(refresh(camera, 1.34, 1, false), true);
  camera.zoom++;
  camera.updateProjectionMatrix();
  assert.equal(refresh(camera, 1.34, 1, false), true);
  assert.equal(refresh(camera, 0, 1, false), true);
});

test('original water keeps the half-float reflection and skips wind simulation when selected at startup', () => {
  const { scene, sea } = waterScene();
  const material = sea.material;
  const geometry = sea.geometry;
  const renderer = mockRenderer(['EXT_color_buffer_half_float']);
  const water = harbourWater(renderer, scene, false);
  water.update(7, true);
  assert.equal(renderer.renders, 0);
  assert.equal(sea.geometry, geometry);
  assert.equal(sea.material, material);
  assert.equal(sea.userData.refreshReflection, true);
  assert.equal(sea.material.uniforms.mirrorSampler.value.type, T.HalfFloatType);
  assert.equal(water.height(), undefined);
});

test('the launch leaves a delayed crest and trough at the Catalina, even after seeking', () => {
  const { scene } = waterScene();
  const water = harbourWater(mockRenderer(['EXT_color_buffer_float']), scene);
  const eye = new T.Vector3(243, 4, 143);
  const wave = water.wake(eye);
  const at = t => wave(229, 153, t);
  assert.equal(at(94), 0);
  const crest = at(118);
  assert.ok(crest > .06 && crest < .13);
  assert.ok(at(120) < -.05);
  assert.equal(at(140), 0);
  assert.equal(at(118), crest);
  assert.ok(Math.abs(water.height(eye)(229, 153, 118) - harbourHeight(229, 153, 118, eye) - crest) < 1e-10);
  assert.equal(water.wake(new T.Vector3())(229, 153, 118), 0);
  water.interactions(false);
  assert.equal(water.wake(eye), undefined);
  assert.equal(water.height(eye)(229, 153, 118), harbourHeight(229, 153, 118, eye));
  water.interactions(true);
  water.select(false);
  assert.equal(water.wake(eye), undefined);
});

test('older wave fronts do not erase the new bow wave after a turn', () => {
  const { scene } = waterScene();
  const water = harbourWater(mockRenderer(['EXT_color_buffer_float']), scene);
  const move = passage(new T.Group(), new T.Group());
  for (const time of [6, 65, 75, 155]) {
    const p = move(time, 0);
    const sample = water.wake(p);
    assert.ok(sample(p.x, p.z, time) < -.06);
  }
});

test('tracking can read the hull before fitting the foam once to the final camera', () => {
  const { scene } = waterScene();
  const water = harbourWater(mockRenderer(['EXT_color_buffer_float']), scene);
  function launch() {
    const floats = new T.Group();
    const proxy = new T.Group();
    const move = passage(floats, proxy);
    const foam = floats.children.find(child => child.isMesh).geometry.getAttribute('position');
    return { move, foam, hull: proxy.parent };
  }
  const tracked = launch(), direct = launch();
  const previous = water.height({ x: 480, z: 500 });
  for (const time of [32, 65, 118, 155]) {
    const version = tracked.foam.version;
    const p = tracked.move(time, 0, previous, false);
    assert.deepEqual(p, direct.move(time, 0, previous));
    assert.equal(tracked.foam.version, version);

    const final = water.height({ x: p.x + 18, z: p.z - 12 });
    tracked.move(time, 0, final);
    direct.move(time, 0, final);
    assert.equal(tracked.foam.version, version + 1);
    assert.deepEqual(tracked.foam.array, direct.foam.array);
    assert.deepEqual(tracked.hull.position, direct.hull.position);
    assert.ok(tracked.hull.rotation.equals(direct.hull.rotation));
  }
});
