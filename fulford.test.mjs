import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  DEFAULT_FOV,
  DEFAULT_STOP_ID,
  FULFORD_STOPS,
  WORLD_ORIGIN,
  adaptFovForAspect,
  buildShareHash,
  clampCameraView,
  formatCustomViewHash,
  formatStopHash,
  getFulfordStop,
  parseFulfordHash,
} from './fulford/views.ts';
import { car, parking } from './downtown/car.ts';
import dimensions from './downtown/vehicles.json' with { type: 'json' };
import { floatTide } from './fulford/floats.ts';
import { offshore, shoreline } from './fulford/shore.ts';
import { gunzipSync } from 'node:zlib';
import {
  crossingLift,
  nearFulford,
  travelDuration,
  east,
  fulford,
  islandView,
  legacyView,
  lens,
  south,
  worldPose,
} from './island/navigation.ts';
import { islandTerrain } from './island/land.ts';
import { decodeGrid } from './terrain/grid.ts';
import { elevation } from './elevation.ts';
import { encodeShareHash, parseShareHash } from './spot-share.ts';
import { rewritePath } from './vite.config.mjs';

test('old Fulford and driving links open the common map without rewriting assets', () => {
  const redirects = readFileSync(new URL('./public/_redirects', import.meta.url), 'utf8');
  for (const name of ['fulford', 'drive'])
    for (const suffix of ['', '/', '.html']) {
      const path = '/' + name + suffix;
      assert.equal(rewritePath(path + '?from=map#street'), '/index.html?from=map#street');
      assert.ok(redirects.includes(path + ' /index.html 200'));
      assert.equal(legacyView(path, '#street'), name === 'drive' ? '#fulford' : '#fulford-street');
    }
  assert.equal(rewritePath('/fulford.glb'), '/fulford.glb');
  assert.equal(rewritePath('/fulford/scene.ts'), '/fulford/scene.ts');
  assert.equal(legacyView('/', '#walk'), undefined);
  assert.equal(legacyView('/fulford', '#walk'), '#fulford-pedestrian');
});

test('all original cameras and shared views reopen in the Ganges coordinate system', () => {
  for (const [i, stop] of FULFORD_STOPS.entries()) {
    assert.equal(legacyView('/fulford', '#' + stop.id), '#' + fulford[i].hash);
    const pose = worldPose(stop);
    const eye = new T.Vector3().setFromSphericalCoords(pose.r, Math.PI / 2 - pose.tilt, pose.angle);
    eye.add(new T.Vector3(pose.x - east, pose.y, pose.z - south));
    assert.ok(eye.distanceTo(new T.Vector3(...stop.position)) < 1e-6);
    assert.deepEqual(legacyView('/fulford', formatCustomViewHash(stop)).position, stop.position);
    const camera = { ...pose, zoom: lens(stop.fov, 390 / 844), sky: 'sunset', tide: 28 };
    const parsed = parseShareHash(encodeShareHash({ kind: 'view', camera }));
    assert.ok(parsed.ok);
    assert.equal(parsed.payload.camera.z, pose.z);
  }
});

test('island approaches stay short and low crossings retain their climb', () => {
  const island = islandView(16 / 9);
  assert.equal(travelDuration(5100, island.r, 990), 1450);
  assert.equal(travelDuration(5100, 210, island.r), 1450);
  assert.equal(travelDuration(10000, 990, 210), 3350);
  assert.equal(travelDuration(50, 42, 32), 475);
  assert.equal(travelDuration(500, 990, 309), 780);
  assert.equal(nearFulford(island), false);
  assert.equal(nearFulford({ x: 87, z: 388 }), false);
  for (const stop of fulford) assert.ok(nearFulford(stop));
});

test('island view keeps both village pins clear of the navigation bars', () => {
  for (const aspect of [390 / 844, 320 / 480, 16 / 9]) {
    const pose = islandView(aspect);
    const camera = new T.PerspectiveCamera(44, aspect, 1, 130000);
    camera.position.setFromSphericalCoords(pose.r, Math.PI / 2 - pose.tilt, pose.angle);
    const target = new T.Vector3(pose.x, pose.y, pose.z);
    camera.position.add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const [x, z] of [
      [87, 388],
      [3586, 9840],
    ]) {
      const point = new T.Vector3(x, 5, z).project(camera);
      assert.ok(Math.abs(point.y) < 0.65 && Math.abs(point.x) < 0.65 && point.z < 1);
    }
    const cameraData = { ...pose, zoom: 1, sky: 'day', tide: 55 };
    const pin = { frame: 'world', x: 3586, y: 4, z: 9840 };
    const shared = parseShareHash(encodeShareHash({ kind: 'spot', camera: cameraData, pin }));
    assert.ok(shared.ok);
    assert.equal(shared.payload.camera.r, pose.r);
    assert.equal(shared.payload.pin.z, pin.z);
  }
  assert.equal(crossingLift(10000, 0), 0);
  assert.equal(crossingLift(10000, 1), 0);
  assert.ok(crossingLift(10000, 0.5) > 5000);
  assert.equal(crossingLift(450, 0.5), 0);
});

test('the island mesh extends the local terrain without extrapolating the Ganges grid', () => {
  const local = decodeGrid(readFileSync('terrain.bin').buffer);
  const height = elevation(local.axis, local.heights, 'mesh');
  const island = islandTerrain({ bytes: gunzipSync(readFileSync('island/relief.bin')).buffer }, height);
  assert.equal(island.ground(34, 456), height(34, 456));
  assert.equal(island.ground(east + 65, south + 100), 3);
  assert.ok(island.ground(1900, 5900) > 10);
  assert.equal(island.ground(45000, 42000), -15);
  assert.ok(island.land.geometry.index.count > 100000);
  assert.ok(island.wide.children[0].geometry.index.count > island.land.geometry.index.count);
});

test('world origin and named camera stops match UTM 466900 E, 5402000 N and stay above sea level', () => {
  assert.deepEqual(WORLD_ORIGIN, {
    crs: 'NAD83(CSRS) / UTM zone 10N',
    easting: 466900,
    northing: 5402000,
    seaLevel: 0,
    axes: { east: '+X', south: '+Z', up: '+Y' },
  });

  const ids = FULFORD_STOPS.map((s) => s.id);
  for (const required of ['aerial', 'ferry-approach', 'street', 'pedestrian', 'pottery', 'wardrobe', 'morningside']) {
    assert.ok(ids.includes(required), `Expected stop ${required}`);
  }
  assert.equal(DEFAULT_STOP_ID, 'aerial');

  for (const stop of FULFORD_STOPS) {
    assert.equal(stop.estimated, true);
    assert.ok(stop.position[1] > WORLD_ORIGIN.seaLevel, `${stop.id} eye should stay above sea`);
    assert.ok(stop.target[1] >= WORLD_ORIGIN.seaLevel, `${stop.id} target should stay at/above sea`);
    assert.ok(stop.fov >= 24 && stop.fov <= 70, `${stop.id} fov should stay within safe bounds`);
  }
});

test('shareable stop hashes and custom orbit hashes roundtrip cleanly and reject invalid input', () => {
  for (const stop of FULFORD_STOPS) {
    const hash = formatStopHash(stop.id);
    const parsed = parseFulfordHash(hash);
    assert.equal(parsed.kind, 'stop');
    assert.equal(parsed.matched, true);
    assert.equal(parsed.stop.id, stop.id);
    assert.equal(buildShareHash(stop, stop.id), hash);
  }

  const aerial = FULFORD_STOPS[0];
  assert.match(buildShareHash({ ...aerial, fov: 53 }, 'aerial'), /^#view\?/);

  // Case-insensitive & alias lookups
  assert.equal(parseFulfordHash('#FERRY-APPROACH').kind, 'stop');
  assert.equal(getFulfordStop('ferry')?.id, 'ferry-approach');
  assert.equal(getFulfordStop('walk')?.id, 'pedestrian');

  // Custom camera pose roundtrip
  const custom = {
    position: [124.4, 38.245, 162.8],
    target: [-14.2, 5.5, 11.1],
    fov: 50,
  };
  const customHash = buildShareHash(custom, 'aerial');
  assert.match(customHash, /^#view\?/);
  const parsedCustom = parseFulfordHash(customHash);
  assert.equal(parsedCustom.kind, 'custom');
  if (parsedCustom.kind === 'custom') {
    assert.deepEqual(parsedCustom.camera.position, [124.4, 38.245, 162.8]);
    assert.deepEqual(parsedCustom.camera.target, [-14.2, 5.5, 11.1]);
    assert.equal(parsedCustom.camera.fov, 50);
  }

  // Default FOV omits redundant fov param
  const defaultFovHash = formatCustomViewHash({
    position: [50, 20, 80],
    target: [0, 3, 0],
    fov: DEFAULT_FOV,
  });
  assert.equal(defaultFovHash.includes('fov='), false);

  // Underwater / degenerate custom values are safely clamped
  const clamped = clampCameraView({
    position: [10, -12, 10],
    target: [10, -5, 10],
    fov: 120,
  });
  assert.ok(clamped.position[1] >= 1.1);
  assert.ok(clamped.target[1] >= 0);
  assert.equal(clamped.fov, 70);

  // Malformed or unknown hashes fall back safely without throwing
  for (const bad of [
    '',
    '#',
    '#does-not-exist',
    '#view?p=NaN,1,2&t=0,0,0',
    '#view?p=1,,2&t=0,0,0',
    `#${'a'.repeat(600)}`,
  ]) {
    const fallback = parseFulfordHash(bad);
    assert.equal(fallback.kind, 'stop');
    assert.equal(fallback.matched, false);
    assert.equal(fallback.stop.id, DEFAULT_STOP_ID);
  }
});

test('portrait viewport FOV adaptation preserves desktop framing and widens narrow phone views', () => {
  assert.equal(adaptFovForAspect(44, 16 / 9), 44);
  assert.equal(adaptFovForAspect(44, 1.0), 44);
  const phoneFov = adaptFovForAspect(44, 390 / 844);
  assert.ok(phoneFov > 75 && phoneFov <= 89);
});

test('fulford/fulford.glb parses cleanly with GLTFLoader and MeshoptDecoder', async () => {
  const glbUrl = new URL('./fulford/fulford.glb', import.meta.url);

  await MeshoptDecoder.ready;
  const raw = readFileSync(glbUrl);
  const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(buffer, '');

  let meshCount = 0;
  gltf.scene.traverse((obj) => {
    if (obj instanceof T.Mesh) meshCount++;
  });
  assert.ok(meshCount >= 6, 'required landscape and landmark meshes');
  for (const name of ['Village shops', 'Fulford ferry landing', 'Tidal rock and village roads']) {
    const mesh = gltf.scene.getObjectByName(name.replaceAll(' ', '_'));
    assert.ok(mesh instanceof T.Mesh && mesh.geometry.hasAttribute('color'), name);
  }
  const streets = gltf.scene.getObjectByName('Village_streetscape').userData;
  const planting = JSON.parse(streets.planting);
  const spots = JSON.parse(streets.vehicles);
  assert.equal(spots.length, 36);
  assert.equal(new Set(spots.map(([, x, , z]) => x + ',' + z)).size, spots.length);
  assert.equal(gltf.scene.getObjectByName('Finish_parking'), undefined);
  const detailed = new URL('./downtown/parked.glb', import.meta.url);
  if (existsSync(detailed)) {
    const fleet = readFileSync(detailed);
    const { nodes } = JSON.parse(fleet.subarray(20, 20 + fleet.readUInt32LE(12)));
    assert.deepEqual(new Set(nodes.map(node => node.name)), new Set(Object.keys(dimensions)));
  }
  for (const [name, x, y, z, yaw, colour] of spots) {
    assert.ok(Object.hasOwn(dimensions, name));
    assert.ok([x, y, z, yaw].every(Number.isFinite));
    assert.match(colour, /^#[0-9a-f]{6}$/i);
  }
  // The first SUV points west and south along lane one, towards the ramp.
  const lead = spots.find(row => row[5] === '#2b4a6f');
  assert.ok(Math.cos(lead[4]) < -0.8 && -Math.sin(lead[4]) < -0.5);
  const species = new Set(['fir', 'maple', 'arbutus', 'douglas', 'shrub', 'grass', 'bloom', 'crimson']);
  assert.deepEqual(new Set(planting.map((row) => row[0])), species);
  assert.ok(planting.every((row) => row.length === 5 && row.slice(1).every(Number.isInteger) && row[4] > 0));
  for (const kind of ['wood', 'wood_vertical', 'roof', 'glass', 'asphalt', 'rock', 'steel', 'bulbs']) {
    const mesh = gltf.scene.getObjectByName('Finish_' + kind);
    assert.ok(mesh instanceof T.Mesh && mesh.geometry.hasAttribute('color'), kind);
    if (['wood', 'wood_vertical', 'roof'].includes(kind)) {
      const uv = mesh.geometry.getAttribute('uv');
      const metres = mesh.geometry.getAttribute('uv1');
      assert.equal(uv.count, mesh.geometry.getAttribute('position').count);
      assert.equal(metres.count, uv.count);
      assert.ok(uv.array.every((v) => v >= 0 && v <= 1));
      assert.ok(
        uv.array.some((v) => v > 0 && v < 1),
        kind + ' uses the light atlas',
      );
      assert.ok(
        metres.array.some((v) => Math.abs(v) > 1),
        kind + ' uses metre-scale grain',
      );
    }
  }
  // No triangle on a float or the fixed shore may stretch as the tide changes.
  // Only the two gangways span a fixed hinge and a moving float.
  const tide = floatTide(gltf.scene);
  for (const name of ['Fulford_ferry_landing', 'Finish_wood']) {
    const {
      index,
      attributes: { position },
    } = gltf.scene.getObjectByName(name).geometry;
    const rest = position.clone();
    for (const level of [-2.65, 0.55]) {
      tide(level);
      const offsets = Array.from({ length: position.count }, (_, i) => position.getY(i) - rest.getY(i));
      const moved = (i) => Math.abs(offsets[i] - level) < 1e-5;
      assert.ok(offsets.filter((_, i) => moved(i)).length > 400);
      for (let i = 0; i < index.count; i += 3) {
        const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        if (!face.some(moved) || face.every(moved)) continue;
        for (const j of face) {
          const x = position.getX(j),
            z = position.getZ(j);
          const north = moved(j) ? [-28.2, 20.4] : [-21.5, 26.2];
          const south = moved(j) ? [5, 136.5] : [14.8, 142.7];
          assert.ok([north, south].some(([u, v]) => Math.hypot(x - u, z - v) < 1));
        }
      }
    }
    tide(0);
    assert.deepEqual(position.array, rest.array);
  }
  const box = new T.Box3().setFromObject(gltf.scene);
  assert.equal(box.isEmpty(), false);
  assert.ok(box.max.y > WORLD_ORIGIN.seaLevel, 'scene geometry should extend above sea level');
});

test('Fulford signs hang clear of the walls and boards behind them', async () => {
  await MeshoptDecoder.ready;
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const root = (await io.read('fulford/signs-willow.glb')).getRoot();
  assert.deepEqual(root.listNodes().map((n) => n.getName()).sort(), ['signs', 'willow']);
  const raw = readFileSync('fulford/fulford.glb');
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '');
  scene.updateMatrixWorld(true);
  const backing = [];
  scene.traverse((o) => { if (o instanceof T.Mesh && !/rock|ridges|meadow/i.test(o.name)) backing.push(o); });
  const node = root.listNodes().find((n) => n.getName() === 'signs');
  const [position, normal] = ['POSITION', 'NORMAL'].map((k) => node.getMesh().listPrimitives()[0].getAttribute(k));
  const [scale] = node.getScale(), origin = new T.Vector3(...node.getTranslation());
  // A plane has four corners. A ray from just in front must not meet anything in the
  // first few centimetres, or the panel would be inside a wall.
  for (let i = 0; i < position.getCount(); i += 4) {
    const centre = new T.Vector3();
    for (let j = 0; j < 4; j++) centre.add(new T.Vector3(...position.getElement(i + j, [])));
    centre.multiplyScalar(scale / 4).add(origin);
    const out = new T.Vector3(...normal.getElement(i, [])).normalize();
    const ray = new T.Raycaster(centre.clone().addScaledVector(out, 0.04), out.clone().negate(), 0, 0.039);
    const hits = ray.intersectObjects(backing);
    assert.equal(hits.length, 0, `sign ${i / 4} is covered at ${centre.toArray().map((v) => v.toFixed(2))}`);
  }
});

// Rebuilding fulford.glb with a moved shoreline or wharf, without running
// build-bank.mjs again, would leave bare core, or boulders in the road or the water.
test('the scanned boulders cover the shore in fulford.glb and stay off the land', async () => {
  await MeshoptDecoder.ready;
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const [village, bank] = await Promise.all(['fulford/fulford.glb', 'fulford/bank.glb'].map((file) => io.read(file)));
  const [part] = village.getRoot().listNodes().find((n) => n.getName() === 'Finish rock').getMesh().listPrimitives();
  const rock = new T.BufferGeometry().setIndex(new T.BufferAttribute(part.getIndices().getArray(), 1));
  rock.setAttribute('position', new T.BufferAttribute(part.getAttribute('POSITION').getArray(), 3));
  const { slope, line } = shoreline(rock);
  // Two triangles for each length, and none of the faceted stones.
  assert.equal(slope.length, line.length * 6);
  const covered = new Set();
  for (const node of bank.getRoot().listNodes().filter((n) => /^boulder\d$/.test(n.getName()))) {
    const poses = node.getExtension('EXT_mesh_gpu_instancing').getAttribute('TRANSLATION');
    for (let i = 0; i < poses.getCount(); i++) {
      const [x, y, z] = poses.getElement(i, []);
      const { out, crown, along } = offshore(line, x, z);
      assert.ok(out > -0.3 && y < crown + 0.5, `boulder inland at ${x}, ${y}, ${z}`);
      if (out < 2.5) covered.add(Math.floor(along / 3));
    }
  }
  let start = 0;
  for (const [[a, , b], [c, , d]] of line) {
    const length = Math.hypot(c - a, d - b);
    for (let s = 1.5; s < length; s += 3) {
      const x = a + ((c - a) * s) / length;
      if (x > -133 && x < 151) assert.ok(covered.has(Math.floor((start + s) / 3)), `bare bank near ${x}`);
    }
    start += length;
  }
});

test('everything along Morningside Road stays off the pavement and out of the harbour', async () => {
  await MeshoptDecoder.ready;
  const { NodeIO } = await import('@gltf-transform/core');
  const { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const shore = await io.read('fulford/morningside.glb');
  // The centre line and half width from coast.py.
  const road = [[65, 100], [85, 117], [106, 134], [127, 151], [135, 156], [156, 169], [195, 190]];
  const fromRoad = (x, z) => Math.min(...road.slice(1).map(([c, d], i) => {
    const [a, b] = road[i], u = c - a, v = d - b, t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (u * u + v * v)));
    return Math.hypot(x - a - t * u, z - b - t * v);
  })) - 3.25;
  let count = 0;
  for (const node of shore.getRoot().listNodes()) {
    const poses = node.getExtension('EXT_mesh_gpu_instancing')?.getAttribute('TRANSLATION');
    for (let i = 0; i < (poses?.getCount() ?? 0); i++) {
      const [x, y, z] = poses.getElement(i, []);
      count++;
      assert.ok(fromRoad(x, z) > 0.15, `${node.getName()} on the road at ${x}, ${z}`);
      if (/weed|log|drift/.test(node.getName())) continue;
      const hill = 3 + Math.max(0, x - 144) * 0.27;
      assert.ok(y > hill - 0.6 && y < hill + 3.2, `${node.getName()} off the ground at ${x}, ${y}, ${z}`);
    }
  }
  assert.ok(count > 5000);
});

test('the Mercantile stop keeps the full porch fascia in frame on portrait phones', () => {
  const { position, target, fov } = getFulfordStop('mercantile');
  // Outer corners of the 13.2 m flashing in shops.py, in the store's local frame.
  const corners = [-6.65, 6.55].map((x) =>
    new T.Vector3(x, 2.87, 6.51)
      .applyAxisAngle(new T.Vector3(0, 1, 0), -2.088)
      .add(new T.Vector3(107.8, 4.25, 106.9)),
  );
  for (const [width, height] of [
    [390, 844],
    [360, 512],
    [320, 480],
  ]) {
    const aspect = width / height;
    const camera = new T.PerspectiveCamera(adaptFovForAspect(fov, aspect), aspect, 0.1, 2000);
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    for (const corner of corners) {
      const point = corner.clone().project(camera);
      assert.ok(
        Math.abs(point.x) < 0.95 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1,
        `Fascia outside the safe frame at ${width}×${height}`,
      );
    }
  }
});

test('both villages share one car decode and switch detail in world coordinates', async (t) => {
  const source = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  source.name = 'saloon';
  const load = t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => ({
    scene: new T.Group().add(source),
  }));
  const lots = [new T.Vector3(), new T.Vector3(east, 0, south)].map((origin) => {
    const group = new T.Group();
    group.position.copy(origin);
    const matrix = new T.Matrix4().makeRotationY(0.42).setPosition(11, 3, 4);
    const colour = new T.Color('#556976');
    const model = { add(shape, x, y, z, w, h, d, paint, angle) {
      assert.equal(shape.name, 'saloon');
      const far = new T.InstancedMesh(shape, new T.MeshBasicMaterial(), 1);
      far.setMatrixAt(0, new T.Matrix4().makeRotationY(angle).setPosition(x, y, z));
      far.setColorAt(0, new T.Color(paint));
      group.add(far);
    } };
    car(model, 11, 3, 4, '#556976', 0.42, { model: 'saloon', noseIn: true });
    const { promise, resolve } = Promise.withResolvers();
    const radius = origin.x === east ? 320 : 76;
    const update = parking(group, resolve, radius, 'https://example.org/vehicles.glb');
    const eye = origin.clone().add(new T.Vector3(11, 3, 4));
    update(eye.clone().setY(350));
    return { group, eye, matrix, colour, radius, update, ready: promise };
  });
  assert.equal(load.mock.callCount(), 0);
  for (const lot of lots) lot.update(lot.eye);
  await Promise.all(lots.map(lot => lot.ready));
  assert.equal(load.mock.callCount(), 1);
  for (const { group, eye, matrix, colour, radius, update } of lots) {
    const [far, near] = group.children;
    assert.equal(near.geometry, source.geometry);
    assert.equal(near.material, source.material);
    assert.equal(near.count, 1);
    assert.equal(far.visible, false);
    assert.deepEqual(near.instanceMatrix.array, Float32Array.from(matrix.elements));
    assert.deepEqual(near.instanceColor.array, Float32Array.from(colour.toArray()));
    for (const [distance, count] of [[radius + 4, 1], [radius + 11, 0], [radius + 4, 0], [radius - 1, 1]]) {
      update(eye.clone().add(new T.Vector3(distance, 0, 0)));
      assert.equal(near.count, count);
      assert.equal(far.count, 1 - count);
    }
  }
});
