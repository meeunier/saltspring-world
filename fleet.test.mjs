import { extents } from './boats/extents.ts';
import { createHash } from 'node:crypto';
import { BoatView } from './boats/lod.ts';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { setImmediate as flush } from 'node:timers/promises';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fleet, silhouettes } from '@boat-catalog/map-fleet';
import { tenders } from './boats/tenders.ts';
import { docked } from './boats/berths.ts';
import { field } from './boats/field.ts';
import { fleetDetail, loadModels } from './boats/fleet.ts';
import { placeCamera } from './camera.ts';
import { inPassage, passage } from './passage.ts';
import { decodeGrid } from './terrain/grid.ts';
import { elevation } from './elevation.ts';

const sites = [...docked, ...field, ...tenders.map(({ site }) => site)];

test('the original eight stay in a mixed field with no nearby copies', () => {
  const byPoint = new Map(field.map((boat) => [[boat.x, boat.z].join(','), boat.key]));
  assert.equal(byPoint.size, 108);
  assert.equal(field.filter((p) => p.key).length, 108);
  assert.ok(field.filter((p) => p.key.startsWith('c')).length >= 30);
  for (const [point, key] of Object.entries({
    '436,220': 'c27',
    '300,304': 'c30',
    '473,230': 'c25',
    '359,557': 'c27',
    '485,769': 'c30',
    '303,874': 'c25',
    '331,1017': 'c22',
    '445,1033': 'c27',
  }))
    assert.equal(byPoint.get(point), key);
  for (const boat of field) {
    const { x, z, yaw, key, length } = boat;
    assert.ok(yaw > -2.54 && yaw < -2.1);
    const reach = length / 2 + 1.65;
    assert.ok(!inPassage(x + Math.sin(yaw) * reach, z + Math.cos(yaw) * reach));

    assert.equal(boat.sail, fleet[key].sail);
    for (const next of field)
      if (boat !== next && next.key === key) assert.ok(Math.hypot(x - next.x, z - next.z) >= 60);
  }
});

test('every berth and mooring has a catalog design at a distinct position', () => {
  assert.equal(tenders.length, 7);
  assert.equal(docked.length, 163);
  assert.equal(new Set(sites.map(({ x, z }) => x + ',' + z)).size, 278);
  assert.deepEqual(new Set(sites.map(({ key }) => key)), new Set(Object.keys(fleet)));
  for (const { x, z, yaw, key } of sites) {
    assert.ok(fleet[key] && [x, z, yaw].every(Number.isFinite));
    assert.ok(!inPassage(x, z));
  }
});

test('all three levels match the manifest, decode in metres and clear the model terrain at low tide', async (t) => {
  const file = readFileSync(new URL('./terrain.bin', import.meta.url));
  const { axis, heights } = decodeGrid(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  const ground = elevation(axis, heights, 'mesh');
  const manifest = JSON.parse(
    readFileSync(new URL('./packages/boat-catalog/models/manifest.json', import.meta.url)),
  );
  const files = [
    manifest.silhouettes,
    ...Object.values(manifest.fleet).flatMap(({ mid, detail }) => [mid, detail]),
  ];
  assert.deepEqual(Object.keys(manifest.fleet), Object.keys(fleet));
  t.mock.method(GLTFLoader.prototype, 'loadAsync', function (url) {
    const bytes = readFileSync(new URL(url));
    const meta = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    assert.match(meta.asset.copyright, /Boat Catalog/);
    assert.doesNotMatch(JSON.stringify(meta), /"extras"|"uri"|\/Users\/|\/Volumes\//);
    const file = files.find((entry) => url.endsWith('/' + entry.file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256);
    assert.equal(bytes.length, file.bytes);
    assert.ok(bytes.length < (url === silhouettes ? 10000 * Object.keys(fleet).length : url.includes('.mid.') ? 50000 : 140000));
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  });
  const low = await loadModels(silhouettes);
  assert.equal(low.size, Object.keys(fleet).length);
  const p = new T.Vector3();
  for (const [id, design] of Object.entries(fleet)) {
    const entry = manifest.fleet[id];
    const bounds = [entry.overview, entry.mid, entry.detail].map(level => level.bounds);
    const outward = get => Math.ceil(1000 * Math.max(...bounds.map(get))) / 1000;
    assert.deepEqual(extents[id], [
      outward(b => b.max[2]), outward(b => -b.min[2]), outward(b => Math.max(-b.min[0], b.max[0])),
    ], id);
    for (const field of ['id', 'length', 'beam', 'stem', 'sail']) assert.equal(entry[field], design[field]);
    const middle = await loadModels(design.mid);
    const high = await loadModels(design.url);
    for (const [level, expected, budget] of [
      [low, entry.overview, 4000],
      [middle, entry.mid, 12000],
      [high, entry.detail, 40000],
    ]) {
      const shape = level.get(id);
      assert.equal(shape.index.count / 3, expected.triangles);
      assert.ok(expected.triangles < budget);
      assert.equal(shape.attributes.position.count, expected.vertices);
      assert.ok(shape.attributes.color.normalized && !shape.attributes._finish.normalized);
      const pos = shape.attributes.position;
      for (const name of ['_finish', 'color', 'normal'])
        assert.equal(shape.attributes[name].count, pos.count);
      shape.computeBoundingBox();
      const { min, max } = shape.boundingBox;
      for (const side of ['min', 'max'])
        shape.boundingBox[side]
          .toArray()
          .forEach((n, i) => assert.ok(Math.abs(n - expected.bounds[side][i]) < 1e-5, id));
      assert.ok(Math.abs(max.x - min.x - design.beam) < 0.13, id);
      assert.ok(max.z >= design.length / 2 - 0.02 && min.z <= -design.length / 2 + 0.02, id);
      if (id === 'tender') assert.ok(min.y < -0.2 && max.y > 0.5);
      // The Sundancer's low radar arch sits below the flybridge cruiser range.
      else if (id === 'sr340') assert.ok(min.y < -0.3 && Math.abs(max.y - 3.734) < .01);
      else assert.ok(min.y < -0.3 && max.y > design.length * (design.sail ? 1.2 : 0.35), id);
      for (const { x, z, yaw } of sites.filter((site) => site.key === id)) {
        const pose = new T.Matrix4().makeRotationY(yaw).setPosition(x, -2.65, z);
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(pose);
          assert.ok(p.y > ground(p.x, p.z), id + ' at ' + [x, z]);
          if (z < 280) assert.ok(!inPassage(p.x, p.z), id);
        }
      }
    }
  }
});

function scene(load) {
  const floats = new T.Group(),
    launch = new T.Group();
  const move = passage(floats, launch);
  const paint = fleetDetail(floats, field, launch, low, load);
  const view = new BoatView();
  function update(camera, now = 0, reduced = true) {
    view.set(camera, 844, now, reduced);
    paint(view);
    view.queue.run(() => {});
  }
  return { floats, launch, update, move };
}

const low = new Map(Object.keys(fleet).map((key) => [key, new T.BoxGeometry()]));
function above(x, height, z) {
  const camera = new T.PerspectiveCamera(44, 390 / 844, 0.24, 11000);
  camera.position.set(x, height, z);
  camera.lookAt(x, 0, z);
  return camera;
}

function draws(group, start) {
  return group.children.filter((p) => p.isInstancedMesh && p.visible && p.name.startsWith(start));
}

test('late detail keeps the right level, paint and tide through zoom reversals', async () => {
  const requests = [],
    pending = Promise.withResolvers();
  const { floats, launch, move, update } = scene(async (url) => {
    requests.push(url);
    return url === fleet.c22.url ? pending.promise : low;
  });
  await flush();
  assert.deepEqual(requests, []);
  floats.position.y = 1.3;
  const zoom = (y, ...timing) => update(above(331, y + floats.position.y, 1017), ...timing);
  const visible = () => draws(floats, 'Catalina 22');
  zoom(24);
  assert.equal(visible()[0].name, 'Catalina 22');
  await flush();
  zoom(24);
  assert.equal(visible()[0].name, 'Catalina 22 · mid');
  zoom(180);
  pending.resolve(low);
  await flush();
  zoom(180);
  assert.equal(visible()[0].name, 'Catalina 22');
  zoom(24, 0, false);
  zoom(24, 125, false);
  const [a, b] = visible();
  assert.deepEqual(
    [a, b].map((m) => m.geometry.attributes.coverage.getX(0)),
    [-0.5, 0.5],
  );
  assert.equal(a.count, 1);
  assert.equal(b.count, 1);
  assert.deepEqual(a.instanceMatrix.array.slice(0, 16), b.instanceMatrix.array.slice(0, 16));
  assert.deepEqual(a.instanceColor.array.slice(0, 3), b.instanceColor.array.slice(0, 3));
  assert.deepEqual(
    a.geometry.attributes.cover.array.slice(0, 3),
    b.geometry.attributes.cover.array.slice(0, 3),
  );
  zoom(24, 250, false);
  assert.equal(visible()[0].name, 'Catalina 22 · detail');
  const away = above(331, 25, 1017);
  away.lookAt(331, 100, 1017);
  update(away, 260, false);
  update(away, 550, false);
  assert.equal(visible().length, 0);
  zoom(24, 560, false);
  assert.equal(visible()[0].name, 'Catalina 22 · detail');
  assert.equal(requests.filter((url) => url === fleet.c22.url).length, 1);

  // The moving launch shares both downloads with the moored Grand Banks.
  await flush();
  const boat = move(0, 0);
  const camera = new T.PerspectiveCamera(44, 390 / 844, 0.24, 11000);
  camera.position.set(boat.x, floats.position.y + 1.9, boat.z);
  placeCamera(camera, { angle: -1.13, tilt: 0.22, r: 28 * 1.95 }, () => -10, floats.position.y);
  update(camera);
  await flush();
  update(camera);
  assert.equal(draws(launch, 'Grand Banks')[0].name, 'Grand Banks 42 Classic · detail');
  move(45, 0);
  update(above(257, 25, 228));
  assert.equal(draws(launch, 'Grand Banks').length, 0);
  assert.equal(draws(floats, 'Grand Banks')[0].name, 'Grand Banks 42 Classic · detail');
  assert.equal(requests.filter((url) => url === fleet.banks.url).length, 1);
});

test('every design must have a bundled silhouette before the first frame', () => {
  const shapes = new Map(low);
  shapes.delete('banks');
  assert.throws(
    () => fleetDetail(new T.Group(), field, new T.Group(), shapes),
    /Missing overview: banks/,
  );
});

test('failed detail requests leave catalog silhouettes on moorings and the moving launch', async () => {
  const failed = async () => {
    throw new Error('offline');
  };
  const simple = scene(failed);
  const camera = above(331, 24, 1017);
  simple.update(camera);
  await flush();
  simple.update(camera);
  assert.deepEqual(
    draws(simple.floats, 'Catalina 22').map((m) => m.name),
    ['Catalina 22'],
  );
  const boat = simple.move(0, 0);
  simple.update(above(boat.x, 20, boat.z));
  assert.deepEqual(
    draws(simple.launch, 'Grand Banks').map((m) => m.name),
    ['Grand Banks 42 Classic'],
  );
});

test('a passing crest tilts the moored hull while preserving its position and heading', () => {
  const floats = new T.Group(), launch = new T.Group();
  passage(floats, launch);
  const site = field.find(p => p.x === 229 && p.z === 153);
  const paint = fleetDetail(floats, [site], launch, low);
  const view = new BoatView();
  view.set(above(site.x, 22, site.z), 700, 0, true);
  function pose(wave) {
    paint(view, wave);
    const matrix = new T.Matrix4();
    draws(floats, 'Catalina 25')[0].getMatrixAt(0, matrix);
    return matrix;
  }
  const flat = pose();
  const raised = pose((x, z) => .03 + (x - site.x) * .02);
  const angles = new T.Euler().setFromRotationMatrix(raised, 'YXZ');
  assert.ok(Math.abs(angles.y - site.yaw) < 1e-6);
  assert.ok(Math.abs(angles.x) > .005 && Math.abs(angles.z) > .005);
  assert.ok(new T.Vector3().setFromMatrixPosition(raised).distanceTo(new T.Vector3(site.x, .03, site.z)) < 1e-6);
  assert.ok(pose().equals(flat));
});
