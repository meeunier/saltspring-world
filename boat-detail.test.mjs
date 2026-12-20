import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { loadModels } from './boats/fleet.ts';
import { setImmediate as flush } from 'node:timers/promises';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { placeCamera } from './camera.ts';
import { boatDetail } from './boats/detail.ts';
import { BoatLod, BoatView } from './boats/lod.ts';
import { ketch } from './boats/ketch.ts';
import { pilothouse } from './boats/pilothouse.ts';

async function read(url) {
  const bytes = await readFile(new URL(url));
  // Study 03 includes a hull texture. Node only needs its geometry for these checks.
  const loader = new GLTFLoader().register(() => ({
    name: 'geometry-only',
    loadTexture: async () => new T.Texture(),
  }));
  return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
}

test('both berths remain occupied across the old cutoff, delayed loads, failures and zoom reversals', async (t) => {
  const { scene } = await read(new URL('./boats/silhouettes.glb', import.meta.url));
  const floats = new T.Group();
  let shadows = 0;
  const update = boatDetail(floats, () => shadows++, scene, [ketch, pilothouse]);
  const mids = new Map(await Promise.all([ketch, pilothouse].map(async ({ mid }) => [mid, await read(mid)])));
  const delay = Promise.withResolvers();
  const requests = t.mock.method(GLTFLoader.prototype, 'loadAsync', async (url) => {
    if (url === ketch.full) throw Error('offline');
    if (url === pilothouse.full) return delay.promise;
    return mids.get(url);
  });
  const camera = new T.PerspectiveCamera(44, 390 / 780, 0.24, 11000);
  const view = new BoatView();
  const visible = () =>
    floats.children
      .filter((c) => c.visible)
      .map((c) => c.name)
      .sort();
  // Align the portrait view with the two berths.
  const a = ketch.berth, b = pilothouse.berth;
  const centre = new T.Vector3((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
  camera.up.set(b.x - a.x, 0, b.z - a.z).normalize();
  function frame(y, now) {
    camera.position.set(centre.x, y, centre.z);
    camera.lookAt(centre);
    view.set(camera, 780, now);
    update(view);
    view.queue.run(() => {});
    for (const design of [ketch, pilothouse]) assert.ok(visible().some((name) => name.startsWith(design.name)));
  }
  const far = ['Ketch overview', 'Pilothouse overview'];
  for (const y of [1000, 675, 610, 700]) {
    frame(y, 0);
    assert.deepEqual(visible(), far);
  }
  assert.deepEqual(
    requests.mock.calls.map((c) => c.arguments[0]),
    [ketch.mid],
  );
  await flush();
  frame(75, 1);
  await flush();
  frame(75, 10);
  frame(75, 260);
  assert.deepEqual(visible(), ['Ketch mid', 'Pilothouse mid']);
  assert.equal(shadows, 2);
  frame(1000, 270);
  frame(1000, 360);
  assert.equal(visible().length, 4);
  frame(75, 470);
  assert.deepEqual(visible(), ['Ketch mid', 'Pilothouse mid']);
  frame(1000, 480);
  frame(1000, 750);
  delay.resolve(await read(pilothouse.full));
  await flush();
  frame(1000, 800);
  assert.deepEqual(visible(), far);
  frame(75, 810);
  frame(75, 1070);
  assert.deepEqual(visible(), ['Ketch mid', 'Pilothouse']);
  assert.equal(requests.mock.callCount(), 4);
  const beforePan = shadows;
  camera.lookAt(centre.x, 200, centre.z);
  for (const now of [1100, 1400]) {
    view.set(camera, 780, now);
    update(view);
  }
  frame(75, 1410);
  assert.deepEqual(visible(), ['Ketch mid', 'Pilothouse']);
  assert.equal(shadows, beforePan);
  for (const tide of [-2.65, 0.55]) {
    floats.position.y = tide;
    for (const root of floats.children) {
      const design = root.name.startsWith('Ketch') ? ketch : pilothouse;
      const mid = root.localToWorld(new T.Vector3(design.length / 2, 0, 0));
      assert.ok(mid.distanceTo(new T.Vector3(design.berth.x, tide, design.berth.z)) < 1e-5);
      if (root.name !== design.name) {
        const centre = root.children[0].localToWorld(new T.Vector3());
        assert.ok(centre.distanceTo(mid) < 1e-5);
        const bow = root.children[0].localToWorld(new T.Vector3(0, 0, design.length / 2));
        assert.ok(bow.distanceTo(root.localToWorld(new T.Vector3(design.length, 0, 0))) < 1e-5);
      }
    }
  }
});

test('screen size, preloading priority and the two-download limit follow the visible frame', async () => {
  const view = new BoatView();
  const camera = new T.PerspectiveCamera(44, 0.5, 0.1, 10000);
  view.set(camera, 800, 0);
  const size = view.project(0, 0, -100, 10).pixels;
  assert.equal(view.project(0, 0, 100, 10).visible, false);
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  view.set(camera, 800, 1);
  assert.equal(view.project(0, 0, -100, 10).pixels, 2 * size);
  const loaded = [];
  const slot = (id) => ({
    load: async () => {
      loaded.push(id);
    },
  });
  view.queue.preload({ pixels: 80, visible: true, onScreen: true }, slot('small'), slot('unused'));
  view.queue.preload({ pixels: 220, visible: true, onScreen: true }, slot('middle'), slot('close'));
  view.queue.run(() => {});
  assert.deepEqual(loaded, ['middle', 'close']);
  await flush();
  view.queue.run(() => {});
  assert.equal(loaded.length, 2);
});

test('250 ms complementary masks reverse continuously and hysteresis holds each level', () => {
  const lod = new BoatLod();
  const frame = (px, now, reduced) => {
    lod.update(px, true, true, now, reduced);
    return [0, 1, 2].map((level) => lod.coverage(level));
  };
  assert.deepEqual(frame(60, 0), [1, 0, 0]);
  frame(65, 10);
  assert.deepEqual(frame(60, 135), [-0.5, 0.5, 0]);
  assert.deepEqual(frame(45, 197.5), [-0.75, 0.25, 0]);
  assert.deepEqual(frame(65, 385), [0, 1, 0]);
  assert.deepEqual(frame(170, 400), [0, 1, 0]);
  assert.deepEqual(frame(200, 410, true), [0, 0, 1]);
  assert.deepEqual(frame(170, 600), [0, 0, 1]);
});

test('the Ketch camera loads the centred hull before Pilothouse behind the eye', async (t) => {
  const { scene } = await read(new URL('./boats/silhouettes.glb', import.meta.url));
  const requests = t.mock.method(GLTFLoader.prototype, 'loadAsync', () => new Promise(() => {}));
  const camera = new T.PerspectiveCamera(44, 1440 / 900, 0.24, 11000);
  const pose = { ...ketch.berth, y: 3.6, r: 34, angle: -1.42, tilt: 0.09 };
  camera.position.set(pose.x, pose.y, pose.z);
  placeCamera(camera, pose, () => -10, 0);
  const view = new BoatView();
  view.set(camera, 900, 0);
  // Keep the hull centre behind the eye but its bounding sphere in the frustum.
  const { x, z } = camera.localToWorld(new T.Vector3(-9, -7, 5));
  const behind = { ...pilothouse, berth: { x, z } };
  const projection = view.project(x, 0, z, behind.length);
  assert.ok(projection.visible && !projection.onScreen && !projection.nearFrame);
  assert.ok(projection.pixels > view.project(ketch.berth.x, 0, ketch.berth.z, ketch.length).pixels);
  const update = boatDetail(new T.Group(), () => {}, scene, [ketch, behind]);
  update(view);
  view.queue.run(() => {});
  assert.deepEqual(
    requests.mock.calls.map((c) => c.arguments[0]),
    [ketch.mid, ketch.full],
  );
});

test('reversing across both thresholds fades back to mid before leaving it', () => {
  for (const [start, end, level] of [
    [200, 20, 2],
    [20, 200, 0],
  ]) {
    const lod = new BoatLod();
    lod.update(100, true, true, 0, true);
    lod.update(start, true, true, 100);
    lod.update(start, true, true, 200);
    assert.equal(lod.coverage(level), 0.4);
    lod.update(end, true, true, 250);
    assert.equal(lod.coverage(level), 0.2);
    lod.update(end, true, true, 300);
    assert.equal(lod.coverage(1), 1);
    lod.update(end, true, true, 310);
    lod.update(end, true, true, 560);
    assert.equal(lod.coverage(2 - level), 1);
  }
});

test('a failed load retries 30 seconds after the failure', async (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const view = new BoatView();
  const middle = {
    load: t.mock.fn(async () => {
      throw Error('offline');
    }),
  };
  function frame() {
    view.queue.preload({ pixels: 80, visible: true, onScreen: true }, middle, {});
    view.queue.run(() => {});
  }
  frame();
  now = 5000;
  await flush();
  now = 34999;
  frame();
  assert.equal(middle.load.mock.callCount(), 1);
  now = 35000;
  frame();
  assert.equal(middle.load.mock.callCount(), 2);
  await flush();
});

test('a fly-by loads mid models but only the centred boat gets full detail on arrival', async (t) => {
  const { scene } = await read(new URL('./boats/silhouettes.glb', import.meta.url));
  const update = boatDetail(new T.Group(), () => {}, scene, [ketch, pilothouse]);
  const requests = t.mock.method(GLTFLoader.prototype, 'loadAsync', async url => read(url));
  const camera = new T.PerspectiveCamera(44, 1440 / 900, 0.24, 11000);
  const view = new BoatView();
  async function frame(moving) {
    view.set(camera, 900, 0);
    update(view);
    view.queue.run(() => {}, moving);
    await Promise.all(requests.mock.calls.map(call => call.result));
    await flush();
  }
  const x = (ketch.berth.x + pilothouse.berth.x) / 2;
  const z = (ketch.berth.z + pilothouse.berth.z) / 2;
  camera.position.set(x, 75, z);
  camera.lookAt(x, 0, z);
  await frame(true);
  const urls = () => requests.mock.calls.map(call => call.arguments[0]);
  assert.deepEqual(urls().sort(), [ketch.mid, pilothouse.mid].sort());
  const pose = { ...ketch.berth, y: 3.6, r: 34, angle: -1.42, tilt: 0.09 };
  camera.position.set(pose.x, pose.y, pose.z);
  placeCamera(camera, pose, () => -10, 0);
  await frame(false);
  await frame(false);
  // The phone tour backs up to fit the selected boat into portrait.
  camera.aspect = 390 / 844;
  camera.updateProjectionMatrix();
  pose.r = 34 * 1.95;
  camera.position.set(pose.x, pose.y, pose.z);
  placeCamera(camera, pose, () => -10, 0);
  await frame(false);
  assert.deepEqual(urls().slice(2), [ketch.full]);
});

test('only one close model loads at once and stale priorities expire', async () => {
  const view = new BoatView();
  const busy = Promise.withResolvers();
  const starts = [];
  const first = { load: () => { starts.push(1); return busy.promise; } };
  const second = { load: async () => { starts.push(2); } };
  const preload = (pixels, slot) =>
    view.queue.preload({ pixels, visible: true, onScreen: true }, { started: true }, slot);
  preload(300, second);
  preload(400, first);
  view.queue.run(() => {});
  assert.deepEqual(starts, [1]);
  busy.resolve();
  await flush();
  view.queue.run(() => {});
  assert.deepEqual(starts, [1]);
  preload(300, second);
  view.queue.run(() => {});
  assert.deepEqual(starts, [1, 2]);
});

test('a bow can fill a portrait frame with the centre of the boat well outside it', async () => {
  const camera = new T.PerspectiveCamera(44, 390 / 844, 0.24, 11000);
  const model = new T.Group();
  ketch.place(model);
  const along = new T.Vector3(1, 0, 0).applyQuaternion(model.quaternion);
  const bow = model.position.clone().addScaledVector(along, ketch.length);
  camera.position.copy(bow).add(new T.Vector3(-along.z * 32, 4, along.x * 32));
  camera.lookAt(bow);
  const view = new BoatView();
  view.set(camera, 844, 0);
  const hull = view.project(ketch.berth.x, 0, ketch.berth.z, ketch.length);
  assert.ok(!hull.onScreen && hull.pixels > 900);
  const close = { load: async () => {} };
  view.queue.preload(hull, { started: true }, close);
  view.queue.run(() => {});
  assert.ok(close.started);
  await flush();
});

test('a constrained link finishes the largest visible hull before starting another', async () => {
  const view = new BoatView();
  const starts = [];
  const near = {
    load: async () => {
      starts.push('near');
    },
  };
  const far = {
    load: async () => {
      starts.push('far');
    },
  };
  function frame() {
    view.queue.beginFrame();
    view.queue.preload({ pixels: 46, visible: true, onScreen: true }, far, {});
    view.queue.preload({ pixels: 92, visible: true, onScreen: true }, near, {});
    view.queue.run(() => {}, false, true);
  }
  frame();
  assert.deepEqual(starts, ['near']);
  await flush();
  frame();
  assert.deepEqual(starts, ['near', 'far']);
});

test('a named destination gets both levels during a flight, before its berth is visible', async (t) => {
  const { scene } = await read(new URL('./boats/silhouettes.glb', import.meta.url));
  const floats = new T.Group();
  const update = boatDetail(floats, () => {}, scene, [ketch, pilothouse]);
  const requests = t.mock.method(GLTFLoader.prototype, 'loadAsync', async (url) => read(url));
  const camera = new T.PerspectiveCamera(44, 390 / 844, 0.24, 11000);
  const view = new BoatView();
  camera.position.set(0, 400, -900);
  view.set(camera, 844, 0, false, { ...pilothouse.berth, r: 24 * 1.95, tracking: false });
  assert.equal(view.project(pilothouse.berth.x, 0, pilothouse.berth.z, pilothouse.length).visible, false);
  update(view);
  view.queue.run(() => {}, true);
  assert.deepEqual(
    requests.mock.calls.map((c) => c.arguments[0]),
    [pilothouse.mid, pilothouse.full],
  );
  await Promise.all(requests.mock.calls.map((c) => c.result));
  await flush();
  assert.deepEqual(
    floats.children.filter((c) => c.visible).map((c) => c.name),
    ['Ketch overview', 'Pilothouse overview'],
  );
});

test('portrait view displays both intermediate designs without requesting the close models', async (t) => {
  const { scene } = await read(new URL('./boats/silhouettes.glb', import.meta.url));
  const floats = new T.Group();
  const update = boatDetail(floats, () => {}, scene, [ketch, pilothouse]);
  const requests = t.mock.method(GLTFLoader.prototype, 'loadAsync', async (url) => read(url));
  const camera = new T.PerspectiveCamera(44, 390 / 844, 0.24, 11000);
  camera.position.set(-40, 0, 0);
  placeCamera(camera, { r: 309 * 1.86, angle: 1.19, tilt: 0.61 }, () => -10, 0);
  const view = new BoatView();
  for (const now of [0, 100]) {
    view.set(camera, 844, now, true);
    update(view);
    view.queue.run(() => {});
    await Promise.all(requests.mock.calls.map((c) => c.result));
    await flush();
  }
  assert.deepEqual(
    requests.mock.calls.map((c) => c.arguments[0]),
    [ketch.mid, pilothouse.mid],
  );
  assert.deepEqual(
    floats.children
      .filter((c) => c.visible)
      .map((c) => c.name)
      .sort(),
    ['Ketch mid', 'Pilothouse mid'],
  );
});

test('changing the selected boat interrupts a slow download and permits an immediate return', async () => {
  const { queue } = new BoatView();
  const starts = [];
  const original = {
    load(signal) {
      starts.push('Ketch');
      if (starts.length > 1) return Promise.resolve();
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    },
  };
  const middle = {
    load: async () => {
      starts.push('Pilothouse mid');
    },
  };
  const close = {
    load: async () => {
      starts.push('Pilothouse');
    },
  };
  const ready = { started: true };
  const frame = async (first) => {
    queue.beginFrame();
    queue.preload({ pixels: 500, visible: true, onScreen: true }, ready, original, first ? 500 : 0);
    queue.preload({ visible: false }, middle, close, first ? 0 : 450);
    queue.run(() => {}, true, true);
    await flush();
  };
  await frame(true);
  await frame(true);
  assert.deepEqual(starts, ['Ketch']);
  await frame(false);
  assert.equal(original.started, false);
  assert.equal(original.retryAt, undefined);
  await frame(false);
  assert.deepEqual(starts, ['Ketch', 'Pilothouse mid']);
  await frame(false);
  await frame(true);
  assert.deepEqual(starts, ['Ketch', 'Pilothouse mid', 'Pilothouse', 'Ketch']);
  await frame(false);
});

test('a manual pan replaces an offscreen close download only after motion stops', async () => {
  const { queue } = new BoatView();
  const ready = { started: true };
  const seen = [];
  const old = {
    load: (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener('abort', () => {
          seen.push('abort');
          reject(signal.reason);
        });
      }),
  };
  const next = {
    load: async () => {
      seen.push('start');
    },
  };
  async function frame(slot, moving) {
    queue.beginFrame();
    queue.preload({ visible: true, onScreen: true, pixels: 300 }, ready, slot);
    const busy = queue.run(() => {}, moving, true);
    await flush();
    return busy;
  }
  assert.ok(await frame(old, false));
  await frame(next, true);
  assert.deepEqual(seen, []);
  await frame(next, false);
  await frame(next, false);
  assert.deepEqual(seen, ['abort', 'start']);
  assert.equal(await frame(next, false), false);
});

const pair = new URL('./boats/pair.local/', import.meta.url);
if (existsSync(pair)) {
  test('optional compressed meshes use the fleet fade and keep the same waterline across levels', async (t) => {
    const bytes = readFileSync(new URL('manifest.json', pair));
    const manifest = JSON.parse(bytes);
    const files = [manifest.silhouettes, ...Object.values(manifest.fleet).flatMap((m) => [m.mid, m.detail])];
    const requests = t.mock.method(GLTFLoader.prototype, 'loadAsync', function (url) {
      const entry = files.find((file) => new URL(file.file, pair).href === url);
      const data = readFileSync(new URL(url));
      assert.equal(createHash('sha256').update(data).digest('hex'), entry.sha256);
      return this.parseAsync(Uint8Array.from(data).buffer, '');
    });
    const low = await loadModels(new URL(manifest.silhouettes.file, pair).href);
    for (const boat of [ketch, pilothouse]) {
      const key = boat.name.toLowerCase();
      const { mid, detail } = manifest.fleet[key];
      const floats = new T.Group();
      const update = boatDetail(floats, () => {}, new T.Group(), [
        {
          ...boat,
          mid: new URL(mid.file, pair).href,
          full: new URL(detail.file, pair).href,
          packed: { key, overview: low.get(key) },
        },
      ]);
      const view = new BoatView();
      const camera = new T.PerspectiveCamera(44, 1.5, 0.24, 11000);
      camera.position.set(boat.berth.x, 26, boat.berth.z);
      camera.lookAt(boat.berth.x, 0, boat.berth.z);
      function frame(now) {
        view.set(camera, 800, now);
        update(view);
        view.queue.run(() => {});
      }
      frame(0);
      await flush();
      await Promise.all(requests.mock.calls.map((c) => c.result));
      await flush();
      frame(50);
      frame(175);
      assert.equal(floats.children.length, 3);
      const weights = [];
      for (const root of floats.children) {
        const mesh = root.children[0];
        assert.ok(mesh.isInstancedMesh && mesh.instanceColor && mesh.geometry.hasAttribute('cover'));
        const centre = mesh.localToWorld(new T.Vector3());
        assert.ok(centre.distanceTo(new T.Vector3(boat.berth.x, 0, boat.berth.z)) < 1e-5);
        if (root.visible) weights.push(mesh.geometry.getAttribute('coverage').getX(0));
      }
      assert.deepEqual(weights.sort(), [-0.5, 0.5]);
      frame(300);
      assert.deepEqual(
        floats.children.filter((c) => c.visible).map((c) => c.name),
        [boat.name],
      );
    }
  });
}
