import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { initialView, overviewScale, pillApproach, placeCamera, shoreZoomFloor, streetTilt, storefrontZoom } from './camera.ts';
import { shopStops } from './downtown/stops.ts';
import { estateStops } from './hastings/stops.ts';
import { shorePose } from './waterfront/stops.ts';
import { elevation } from './elevation.ts';
import { decodeGrid } from './terrain/grid.ts';

const { axis, heights } = decodeGrid(readFileSync(new URL('./terrain.bin', import.meta.url)).buffer);
const ground = elevation(axis, heights, 'mesh');
const downtown = shopStops(elevation(axis, heights));

test('the camera samples both triangles of the same terrain cell as the renderer', () => {
  const grid = Int16Array.of(-1, 3);
  const samples = Int16Array.of(10, 30, 50, 100);
  const surface = elevation(grid, samples, 'mesh');
  assert.equal(surface(0, 0), 2.5);
  assert.equal(surface(1, 1), 4);
  assert.equal(surface(2, 2), 7);
  assert.equal(surface(3, 3), 10);
});

test('Salt Spring Books stays in view after tilting down and zooming past the street', () => {
  const shop = downtown.find((s) => s.key === 'salt-spring-books');
  const camera = new PerspectiveCamera();
  const pivot = new Vector3(shop.x, shop.y, shop.z);
  const r = shop.min * 1.25 ** 4;
  const pose = { angle: shop.angle, tilt: -0.12, r };
  assert.ok(shop.y + r * Math.sin(pose.tilt) < ground(shop.x, shop.z));
  for (const tilt of [pose.tilt, streetTilt(pose.tilt, r, shop.min)]) {
    camera.position.copy(pivot);
    placeCamera(camera, { ...pose, tilt }, ground, -0.89);
    const { x, y, z } = camera.position;
    assert.ok(y >= ground(x, z) + 1.5);
    const direction = camera.getWorldDirection(new Vector3());
    assert.ok(direction.dot(pivot.clone().sub(camera.position).normalize()) > 0.999999);
  }
  assert.ok(camera.position.y > shop.y + 8);
  assert.equal(streetTilt(shop.tilt, shop.min, shop.min), shop.tilt);
  assert.ok(streetTilt(-0.1, r, shop.min) > streetTilt(-0.12, r, shop.min));
});

test('all downtown orbits clear the actual ground under the eye and high tide', () => {
  const camera = new PerspectiveCamera();
  for (const s of downtown)
    for (const angle of [s.angle - 0.92, s.angle, s.angle + 0.92])
      for (const r of [3.5, s.min, s.min * 1.25, 50, 200, 2100]) {
        camera.position.set(s.x, s.y, s.z);
        placeCamera(camera, { angle, tilt: -0.12, r }, ground, 0.55);
        const { x, y, z } = camera.position;
        assert.ok(y >= Math.max(ground(x, z), 0.55) + 1.5, s.name);
      }
});

test('shop arrivals leave room around the frontage in portrait and landscape', () => {
  for (const shop of downtown.filter((s) => !s.hash)) {
    for (const aspect of [0.5, 1, 1.6, 2.2]) {
      const camera = new PerspectiveCamera(44, aspect);
      camera.zoom = storefrontZoom(shop.min, shop.width, aspect, camera.fov);
      const height = 2 * shop.min * Math.tan(camera.getEffectiveFOV() * Math.PI / 360);
      assert.ok(height >= 11.49 && height * aspect >= shop.width * 1.21, shop.name);
    }
  }
});

test('the first camera view matches the requested overview or defaults to Harbour', () => {
  for (const hash of ['', '#unknown', '#harbour']) assert.equal(initialView(hash), 'harbour');
  assert.equal(initialView('#Marina'), 'marina');
  assert.equal(initialView('#helm'), 'harbour');
});

test('high-altitude place pill taps zoom to a moderate view first, then open on the next tap', () => {
  const targets = [
    { name: 'Fuel Dock', x: -6.05, y: 4, z: 259 },
    { name: 'Grace Point Square', x: 135, y: Math.max(1, ground(135, 528)) + 6, z: 528 },
    { name: 'Dinghy Dock', x: 32.5, y: 4, z: 377.2 },
    { name: 'Floatplane dock', x: 180, y: 4, z: 385 },
    { name: 'ArtSpring', x: -232, y: Math.max(1, ground(-232, 633)) + 6, z: 633 },
  ];
  for (const aspect of [1280 / 800, 390 / 844]) {
    const scale = overviewScale(aspect);
    const harbour = { x: 87, y: 0, z: 388, r: 990 * scale, angle: 0.26, tilt: 0.69 };
    const camera = new PerspectiveCamera(44, aspect, 0.24, 11000);
    camera.position.set(harbour.x, harbour.y - 0.89, harbour.z);
    placeCamera(camera, harbour, ground, -0.89);
    camera.updateMatrixWorld();

    for (const target of targets) {
      const first = pillApproach(camera.position, target, harbour, aspect);
      assert.ok(first, `${target.name} should approach from harbour overview`);
      assert.equal(first.x, target.x);
      assert.equal(first.y, target.y);
      assert.equal(first.z, target.z);
      assert.equal(first.angle, harbour.angle);
      assert.ok(first.r >= 200 && first.r <= 300, `${target.name} should use moderate framing`);
      assert.ok(first.tilt >= 0.52 && first.tilt <= 0.85);

      const arrived = new PerspectiveCamera(44, aspect, 0.24, 11000);
      arrived.position.set(first.x, first.y - 0.89, first.z);
      placeCamera(arrived, first, ground, -0.89);
      arrived.updateMatrixWorld();
      const ndc = new Vector3(target.x, target.y, target.z).project(arrived);
      assert.ok(Math.abs(ndc.x) < 0.05 && Math.abs(ndc.y) < 0.05, `${target.name} stays centered`);
      assert.equal(
        pillApproach(arrived.position, target, first, aspect),
        undefined,
        `${target.name} opens its original action once closer`,
      );
    }
  }

  // High-altitude panoramas clamp extreme tilts into a moderate aerial angle.
  const fuelDock = targets[0];
  for (const [name, pose, expectedTilt] of [
    ['Overhead', { x: 61, y: 0, z: 168, r: 1210, angle: 0, tilt: 1.49 }, 0.85],
    ['Harbour entrance', { x: 253, y: 0, z: 431, r: 1090, angle: 0.97, tilt: 0.295 }, 0.52],
    ['Outer harbour', { x: 376, y: 0, z: 623, r: 1160, angle: -2.27, tilt: 0.405 }, 0.52],
  ]) {
    for (const aspect of [1280 / 800, 390 / 844]) {
      const camera = new PerspectiveCamera(44, aspect, 0.24, 11000);
      camera.position.set(pose.x, pose.y - 0.89, pose.z);
      placeCamera(camera, pose, ground, -0.89);
      const next = pillApproach(camera.position, fuelDock, pose, aspect);
      assert.ok(next, `Fuel Dock should approach from ${name}`);
      assert.equal(next.tilt, expectedTilt);
    }
  }
});

test('pill approach uses actual camera distance and preserves nearby overviews', () => {
  // Zoomed in over downtown: nearby village pills open immediately, distant ones across the bay approach first.
  const aspect = 1280 / 800;
  const nearVillage = { x: 44, y: 10, z: 464, r: 210, angle: 0.26, tilt: 0.69 };
  const villageCam = new PerspectiveCamera(44, aspect, 0.24, 11000);
  villageCam.position.set(nearVillage.x, nearVillage.y - 0.89, nearVillage.z);
  placeCamera(villageCam, nearVillage, ground, -0.89);
  assert.equal(
    pillApproach(villageCam.position, { x: 135, y: 10, z: 528 }, nearVillage, aspect),
    undefined,
  );
  assert.ok(pillApproach(villageCam.position, { x: -197, y: 16, z: -169 }, nearVillage, aspect));

  // Marina overview keeps direct interaction for its nearby pills on desktop and phone.
  const marinaPins = [
    { name: 'Fuel Dock', x: -6.05, y: 4, z: 259 },
    { name: 'Moby’s Pub', x: -81, y: 4, z: -174 },
    { name: 'Gangway', x: -72, y: 4, z: -104 },
    { name: 'Guest docks', x: -42, y: 4, z: -27 },
    { name: 'Breakwater', x: 61, y: 4, z: 51 },
  ];
  for (const viewAspect of [1280 / 800, 390 / 844]) {
    const marina = { x: -8, y: 0, z: -30, r: 309 * overviewScale(viewAspect), angle: 1.19, tilt: 0.61 };
    const cam = new PerspectiveCamera(44, viewAspect, 0.24, 11000);
    cam.position.set(marina.x, marina.y - 0.89, marina.z);
    placeCamera(cam, marina, ground, -0.89);
    for (const pin of marinaPins) {
      assert.equal(
        pillApproach(cam.position, pin, marina, viewAspect),
        undefined,
        `${pin.name} stays direct in marina overview`,
      );
    }

    // Zooming far out from marina view re-engages moderate approach.
    const farMarina = { ...marina, r: 1200 };
    cam.position.set(farMarina.x, farMarina.y - 0.89, farMarina.z);
    placeCamera(cam, farMarina, ground, -0.89);
    assert.ok(pillApproach(cam.position, marinaPins[0], farMarina, viewAspect));
  }

  // Downtown local overview keeps its shops direct even on a narrow phone, unless zoomed far out.
  const phoneAspect = 390 / 844;
  const d0 = downtown[0];
  const rPhone = Math.max(d0.min, d0.width / (0.804 * phoneAspect));
  const shop = downtown.find((s) => s.key === 'pvs-patate');
  const target = { x: shop.x, y: shop.y + 2.2, z: shop.z };
  const phoneCam = new PerspectiveCamera(44, phoneAspect, 0.24, 11000);
  phoneCam.position.set(d0.x, d0.y, d0.z);
  placeCamera(phoneCam, { ...d0, r: rPhone }, ground, -0.89);
  assert.equal(pillApproach(phoneCam.position, target, d0, phoneAspect, rPhone * 1.4), undefined);
  phoneCam.position.set(d0.x, d0.y, d0.z);
  placeCamera(phoneCam, { ...d0, r: 1400 }, ground, -0.89);
  assert.ok(pillApproach(phoneCam.position, target, d0, phoneAspect, rPhone * 1.4));
});

test('the shore zoom limit preserves the George close-up and storefront framing', () => {
  const { min } = estateStops.find(s => s.hash === 'hastings-george');
  assert.equal(shoreZoomFloor(min, false), min);
  assert.equal(shoreZoomFloor(23, false), 3.5);
  assert.equal(shoreZoomFloor(6, true), 6 * 0.82);
});

test('portrait Arrival stays in the lane with George in frame', () => {
  const arrival = estateStops.find(s => s.hash === 'hastings-arrival');
  const george = estateStops.find(s => s.hash === 'hastings-george');
  const cat = new Vector3(george.x, george.y, george.z);
  for (const [w, h] of [[390, 844], [360, 800], [768, 1024]]) {
    const { x, y, z, r, tilt, angle } = shorePose(arrival, w / h, h);
    const camera = new PerspectiveCamera(44, w / h, 0.24, 11000);
    camera.position.setFromSphericalCoords(r, Math.PI / 2 - tilt, angle).add(new Vector3(x, y, z));
    camera.lookAt(x, y, z);
    camera.updateMatrixWorld();
    assert.ok(camera.position.y < 18 && camera.position.distanceTo(cat) < 38);
    const point = cat.clone().project(camera);
    assert.ok(Math.abs(point.x) < 0.85 && Math.abs(point.y) < 0.85 && Math.abs(point.z) < 1);
  }
});
