import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { rolldown } from 'rolldown';
import sharp from 'sharp';
import * as T from 'three';
import { marinaFloats } from './boats/salt-spring.ts';
import { detailLevel } from './detail.ts';
import {
  MARINA_SURFACE_CONTRACT,
  buildSaltSpringFloats,
  buildSaltSpringGangway,
  clipBullRailIntervals,
  createMarinaMaterials,
  loadMarinaTextures,
} from './marina/surfaces.ts';
import { unpackOverview } from './overview/codec.ts';
import { packOverview } from './overview/plugin.mjs';
import { pickVisibleSpot } from './spot-share.ts';

async function loadMarinaModule() {
  const build = await rolldown({
    input: fileURLToPath(new URL('./marina.ts', import.meta.url)),
    platform: 'node',
    transform: { define: { 'import.meta.url': JSON.stringify(import.meta.url) } },
    plugins: [
      {
        name: 'stub-glb',
        resolveId(id) {
          if (id.endsWith('.glb?inline')) return '\0unused';
        },
        load(id) {
          if (id === '\0unused') return "export default ''";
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

test('marina reflections use linear sky colours above the horizon and dark water below', () => {
  const { envMap } = createMarinaMaterials();
  assert.equal(envMap.colorSpace, T.LinearSRGBColorSpace);
  assert.equal(envMap.flipY, false);
  const { data, width, height } = envMap.image;
  const sky = (height - 1) * width * 4;
  assert.ok(data[sky + 2] > data[2] + 60);
});

test('packed marina surface maps match the RGB normalXY + roughness contract and have real relief/roughness contrast', async () => {
  const dir = fileURLToPath(new URL('./marina/', import.meta.url));
  const files = [
    ['dock-planks-color.webp', 1024, false],
    ['dock-planks-surface.webp', 1024, true],
    ['gangway-tread-color.webp', 1024, false],
    ['gangway-tread-surface.webp', 1024, true],
    ['aluminum-rail-surface.webp', 512, true],
    ['piling-rust-color.webp', 512, false],
    ['piling-rust-surface.webp', 512, true],
  ];

  for (const [name, expectedSize, isSurface] of files) {
    const img = sharp(dir + name);
    const meta = await img.metadata();
    assert.equal(meta.format, 'webp', name);
    assert.equal(meta.width, expectedSize, name);
    assert.equal(meta.height, expectedSize, name);
    assert.equal(meta.channels, 3, name + ' must be 3-channel RGB');

    const { data } = await img.raw().toBuffer({ resolveWithObject: true });
    if (isSurface) {
      let minNx = 255,
        maxNx = 0,
        minNy = 255,
        maxNy = 0,
        minR = 255,
        maxR = 0;
      for (let i = 0; i < data.length; i += 3) {
        if (data[i] < minNx) minNx = data[i];
        if (data[i] > maxNx) maxNx = data[i];
        if (data[i + 1] < minNy) minNy = data[i + 1];
        if (data[i + 1] > maxNy) maxNy = data[i + 1];
        if (data[i + 2] < minR) minR = data[i + 2];
        if (data[i + 2] > maxR) maxR = data[i + 2];
      }
      assert.ok(maxNx - minNx > 15 && maxNy - minNy > 15, `${name} lacks normal relief variance`);
      assert.ok(maxR - minR > 25, `${name} lacks roughness variation`);
      if (name === 'gangway-tread-surface.webp') {
        // Bare brushed metal land (< 0.45) vs matte dark recessed perforations (> 0.78).
        assert.ok(minR < 115 && maxR > 200, `gangway tread roughness range too narrow: ${minR}..${maxR}`);
      }
    }
  }
});

test('dock deck UVs orient five vertical boards across each float at metric plank scale', () => {
  const floatsGroup = new T.Group();
  const scene = new T.Scene();
  const materials = createMarinaMaterials();
  // Single axis-aligned float: length 10 m along +Z, width 3 m across X.
  buildSaltSpringFloats(floatsGroup, scene, [[[0, 0], [0, 10], 3.0]], materials);

  const deckMesh = floatsGroup.children.find((c) => c.name.startsWith('Salt Spring Marina timber decks'));
  assert.ok(deckMesh instanceof T.Mesh);
  const pos = deckMesh.geometry.attributes.position;
  const nor = deckMesh.geometry.attributes.normal;
  const uv = deckMesh.geometry.attributes.uv;

  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (nor.getY(i) < 0.9) continue; // top face only
    minU = Math.min(minU, uv.getX(i));
    maxU = Math.max(maxU, uv.getX(i));
    minV = Math.min(minV, uv.getY(i));
    maxV = Math.max(maxV, uv.getY(i));
  }
  const expectedU = 10 / MARINA_SURFACE_CONTRACT.dockPlanks.tileAlongMetres;
  const expectedV = 3.08 / MARINA_SURFACE_CONTRACT.dockPlanks.tileAcrossMetres;
  assert.ok(Math.abs(maxU - minU - expectedU) < 1e-4, `U span ${maxU - minU} != ${expectedU}`);
  assert.ok(Math.abs(maxV - minV - expectedV) < 1e-4, `V span ${maxV - minV} != ${expectedV}`);
});

test('each outer junction has one upper deck for the depth buffer', () => {
  const floats = new T.Group();
  buildSaltSpringFloats(floats, new T.Scene(), marinaFloats, createMarinaMaterials());
  const decks = floats.children.filter(c => c.name.startsWith('Salt Spring Marina timber decks'));
  // Interior points where the outer walkways cross one another or meet a short finger.
  for (const [x, z] of [[54.9, 50.1], [68.1, 49.7], [-6.5, 51.9], [17.4, 51.1], [77.1, 31.1]]) {
    const ray = new T.Raycaster(new T.Vector3(x, 2, z), new T.Vector3(0, -1, 0));
    const hits = ray.intersectObjects(decks);
    assert.equal(hits.length, 2, `expected two decks at ${x}, ${z}`);
    assert.ok(hits[1].distance - hits[0].distance >= 0.001, `coplanar decks at ${x}, ${z}`);
  }
});

test('bull-rail clipper removes T/X float junctions and gangway opening while keeping water-facing edges', () => {
  const main = marinaFloats[0];
  const [[ax, az], [bx, bz], width] = main;
  const dx = bx - ax,
    dz = bz - az,
    len = Math.hypot(dx, dz);
  const uv = (t, side) => [ax + dx * t + (dz * side) / len, az + dz * t - (dx * side) / len];
  const intervals = clipBullRailIntervals(uv(0, width / 2), uv(1, width / 2), 0, marinaFloats);
  // Main walkway meets multiple piers on its starboard side, so it splits into several intervals.
  assert.ok(intervals.length >= 4, `expected split intervals, got ${intervals.length}`);
  for (const [t0, t1] of intervals) assert.ok(t0 >= 0 && t1 <= 1 && t1 > t0);
});

test('detailed marina preserves tide motion, picking frames, light halos, distance culling, fallback textures, and overview parity', async () => {
  const { buildDocks } = await loadMarinaModule();
  const sceneOverview = new T.Scene();
  const baseHarbour = buildDocks(sceneOverview, false);

  const sceneDetailed = new T.Scene();
  const detailedHarbour = buildDocks(sceneDetailed, true);
  assert.ok(detailedHarbour.materials);
  assert.equal(sceneDetailed.environment, null, 'must not mutate scene.environment');

  // Verify fallback texture loading in Node (no browser Image/window) returns false cleanly.
  const loaded = await loadMarinaTextures(detailedHarbour.materials, () => {});
  assert.equal(loaded, false);
  assert.equal(detailedHarbour.materials.dockPlanks.normalMap, null);

  // Verify spatially cullable float clusters (not one uncullable giant mesh).
  const deckMeshes = detailedHarbour.floats.children.filter((c) => c.name.startsWith('Salt Spring Marina timber decks'));
  assert.ok(deckMeshes.length >= 3, `expected spatially clustered deck meshes, got ${deckMeshes.length}`);

  // Verify dock lamp bulbs mesh remains directly under floating docks for light.ts night halo discovery.
  const bulbMesh = detailedHarbour.floats.children.find(
    (c) => c.isInstancedMesh && c.material?.isMeshBasicMaterial,
  );
  assert.ok(bulbMesh && bulbMesh.count > 0);
  // A lamp cap's local Z axis must follow its pedestal along the angled main walkway.
  const cap = new T.Matrix4();
  bulbMesh.getMatrixAt(0, cap);
  const [a, b] = marinaFloats[0];
  const along = new T.Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize();
  assert.ok(new T.Vector3().setFromMatrixColumn(cap, 2).normalize().dot(along) > 0.99999);

  // Verify gangway articulates with tide and lighting phase updates envMapIntensity.
  const gangway = sceneDetailed.getObjectByName('Salt Spring Marina gangway');
  assert.ok(gangway);
  detailedHarbour.tide(-1.5, 0, 0);
  const lowTilt = gangway.rotation.x;
  const dayEnv = detailedHarbour.materials.gangwayTread.envMapIntensity;
  detailedHarbour.tide(1.5, 0, 2);
  assert.ok(gangway.rotation.x < lowTilt, 'gangway should flatten as tide rises');
  assert.ok(detailedHarbour.materials.gangwayTread.envMapIntensity < dayEnv * 0.25);

  // Verify distance culling via detail.ts and spot picking frames using direct ESM Three.js instances.
  const pickScene = new T.Scene();
  const pickFloats = new T.Group();
  pickFloats.userData.tideAnchored = true;
  pickScene.add(pickFloats);
  const pickMats = createMarinaMaterials();
  buildSaltSpringFloats(pickFloats, pickScene, marinaFloats, pickMats);
  const setRampTide = buildSaltSpringGangway(pickScene, pickMats);

  const updateDetail = detailLevel(pickScene);
  const bolts = pickFloats.children.find((c) => c.name === 'dock carriage bolts');
  assert.ok(bolts instanceof T.InstancedMesh && bolts.count > 100);
  const fullBolts = bolts.count;
  updateDetail(new T.Vector3(600, 300, 600));
  assert.equal(bolts.count, 0);
  assert.equal(bolts.visible, false);
  updateDetail(new T.Vector3(-75, 4, -105));
  assert.equal(bolts.count, fullBolts);
  assert.equal(bolts.visible, true);

  pickFloats.position.y = 0.5;
  setRampTide(0.5);

  const camera = new T.PerspectiveCamera(44, 1, 0.24, 1000);
  camera.position.set(-55, 6, -85);
  camera.lookAt(-55, 1.2, -85);
  camera.updateMatrixWorld(true);
  const dockHit = pickVisibleSpot(pickScene, camera, 0, 0, 0.5);
  assert.ok(dockHit && dockHit.anchor.frame === 'tide', 'picking float deck must anchor to tide');

  camera.position.set(-78, 8, -110);
  camera.lookAt(-78, 2.2, -110);
  camera.updateMatrixWorld(true);
  const rampHit = pickVisibleSpot(pickScene, camera, 0, 0, 0.5);
  assert.ok(rampHit && rampHit.anchor.frame === 'world', 'picking gangway must anchor to world');

  assert.equal(detailedHarbour.placements.length, baseHarbour.placements.length);

  // The visitor selects the dock detail. An auxiliary camera must neither
  // change that selection nor submit the WebGL reflector to WebGPU.
  const station = detailedHarbour.fuelStation;
  const detail = station.detail;
  const lights = () => {
    let count = 0;
    station.traverseVisible((child) => { if (child.isPointLight) count++; });
    return count;
  };
  camera.position.copy(station.getWorldPosition(new T.Vector3())).y += 90;
  assert.equal(detail.prepare(camera, undefined, false), false);
  const distantLights = lights();
  camera.position.y -= 85;
  assert.equal(detail.prepare(camera, undefined, true), true, 'refresh shadows on arrival');
  assert.equal(detail.prepare(camera, undefined, true), false);
  assert.equal(lights(), distantLights);
  const mirror = detail.levels[0].object.children.find(child => child.isReflector);
  assert.ok(mirror?.userData.ignorePick);
  camera.coordinateSystem = T.WebGPUCoordinateSystem;
  detail.update(camera);
  assert.equal(mirror.visible, false);
  camera.coordinateSystem = T.WebGLCoordinateSystem;
  detail.update(camera);
  assert.equal(mirror.visible, true);
  camera.position.y += 85;
  assert.equal(detail.prepare(camera, undefined, false), true, 'clear close shadows on departure');
});

test('overview bake retains Salt Spring Marina floats and gangway within the 320 kB budget', async () => {
  const body = await packOverview();
  assert.ok(body.length < 320000, String(body.length));
  const { boxes, floating } = unpackOverview(Uint8Array.from(gunzipSync(body)).buffer);
  // Check Salt Spring Marina main walkway box near [-2.5, -20] exists in floating overview boxes.
  let hasMainFloat = false;
  for (let i = 0; i < floating.length; i += 8) {
    const x = floating[i] / 8,
      z = floating[i + 2] / 8;
    if (Math.hypot(x - -2.5, z - -20) < 5) hasMainFloat = true;
  }
  assert.ok(hasMainFloat, 'overview floating docks missing Salt Spring Marina main walkway');

  // Check fixed approach / gangway box near [-95.6, -137] or [-77.5, -110] exists in static overview boxes.
  let hasGangway = false;
  for (let i = 0; i < boxes.length; i += 8) {
    const x = boxes[i] / 8,
      z = boxes[i + 2] / 8;
    if (Math.hypot(x - -77.5, z - -110) < 8 || Math.hypot(x - -95.6, z - -137) < 5) hasGangway = true;
  }
  assert.ok(hasGangway, 'overview static boxes missing Salt Spring Marina gangway/approach');
});
