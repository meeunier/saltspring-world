import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import {
  DEFAULT_SKY,
  DEFAULT_TIDE,
  adaptCameraForViewport,
  buildShareUrl,
  captureCameraSnapshot,
  copyShareUrl,
  encodeShareHash,
  isShareHash,
  nativeShareUrl,
  parseShareHash,
  pickVisibleSpot,
  resolveBoatWorldCamera,
  resolvePinWorldPoint,
  spotHeading,
} from './spot-share.ts';
import { placeCamera } from './camera.ts';
import { passage } from './passage.ts';

function setupCamera(pose, aspect, fov = 44) {
  const camera = new T.PerspectiveCamera(fov, aspect, 0.24, 11000);
  camera.zoom = pose.zoom ?? 1;
  camera.updateProjectionMatrix();
  const axis = new T.Vector3(
    Math.sin(pose.angle) * Math.cos(pose.tilt),
    Math.sin(pose.tilt),
    Math.cos(pose.angle) * Math.cos(pose.tilt),
  );
  camera.position.set(pose.x, pose.y, pose.z).addScaledVector(axis, pose.r);
  camera.lookAt(pose.x, pose.y, pose.z);
  camera.updateMatrixWorld(true);
  return camera;
}

test('spot link roundtrip restores exact camera position, zoom, orientation and pin on selected target', () => {
  const scene = new T.Scene();
  const tideLevel = -0.89;

  // Unmarked building detail on land
  const bench = new T.Mesh(new T.BoxGeometry(2, 1, 1), new T.MeshBasicMaterial());
  bench.position.set(-82.4, 7.2, -161.3);
  scene.add(bench);

  // Floating dock and moored catalog boat (InstancedMesh under tide-anchored group)
  const floats = new T.Group();
  floats.userData.tideAnchored = true;
  floats.position.y = tideLevel;
  const mooredHull = new T.InstancedMesh(new T.BoxGeometry(3.2, 2.4, 9.5), new T.MeshBasicMaterial(), 2);
  mooredHull.userData.boatLabel = 'Catalina 30';
  mooredHull.userData.boatDetail = 'Illustrative boat';
  mooredHull.setMatrixAt(0, new T.Matrix4().makeRotationY(0.4).setPosition(300, 1.2, 304));
  mooredHull.setMatrixAt(1, new T.Matrix4().makeRotationY(-0.2).setPosition(340, 1.2, 330));
  mooredHull.instanceMatrix.needsUpdate = true;
  mooredHull.computeBoundingSphere();
  floats.add(mooredHull);
  scene.add(floats);

  // Water surface at tide level
  const water = new T.Mesh(new T.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), new T.MeshBasicMaterial());
  water.position.y = tideLevel;
  water.userData.tideAnchored = true;
  water.userData.pickSurface = 'water';
  scene.add(water);

  // Sky and hidden helper meshes that must be ignored by picking
  const sky = new T.Mesh(new T.SphereGeometry(5000, 8, 8), new T.MeshBasicMaterial({ side: T.BackSide }));
  sky.userData.ignorePick = true;
  const hiddenBlocker = new T.Mesh(new T.BoxGeometry(50, 50, 50), new T.MeshBasicMaterial());
  hiddenBlocker.position.set(-82.4, 7.2, -161.3);
  hiddenBlocker.visible = false;
  scene.add(sky, hiddenBlocker);

  const cases = [
    {
      name: 'unmarked detail on land',
      pose: { x: -80, y: 7, z: -160, r: 24, angle: 0.52, tilt: 0.34, zoom: 0.86 },
      aimAt: new T.Vector3(-82.4, 7.3, -161.3),
      expectedFrame: 'world',
      sky: 'sunset',
      tide: 72,
    },
    {
      name: 'moored boat',
      pose: { x: 300, y: 1.5, z: 304, r: 28, angle: -0.64, tilt: 0.31, zoom: 1 },
      ndc: [0, 0],
      expectedFrame: 'tide',
      sky: 'day',
      tide: DEFAULT_TIDE,
    },
    {
      name: 'open water',
      pose: { x: 50, y: -0.89, z: 200, r: 160, angle: 0.9, tilt: 0.58, zoom: 1 },
      ndc: [-0.25, 0.15],
      expectedFrame: 'tide',
      sky: 'night',
      tide: 18,
    },
  ];

  const desktopAspect = 1440 / 900;
  for (const c of cases) {
    const originalCam = setupCamera(c.pose, desktopAspect);
    const target = new T.Vector3(c.pose.x, c.pose.y, c.pose.z);
    const [ndcX, ndcY] = c.aimAt
      ? (() => {
          const p = c.aimAt.clone().project(originalCam);
          return [p.x, p.y];
        })()
      : c.ndc;

    // Pick visible spot directly on the 3D scene
    const picked = pickVisibleSpot(scene, originalCam, ndcX, ndcY, tideLevel);
    assert.ok(picked, `${c.name}: should pick visible target`);
    assert.equal(picked.anchor.frame, c.expectedFrame, `${c.name}: anchor frame`);

    const snapshot = captureCameraSnapshot(originalCam, target, {
      aspect: desktopAspect,
      sky: c.sky,
      tide: c.tide,
    });
    const url = buildShareUrl('https://saltspring.world/tour#harbour', {
      kind: 'spot',
      camera: snapshot,
      pin: picked.anchor,
    });

    // Reopen from URL hash
    const parsed = parseShareHash(new URL(url).hash);
    assert.equal(parsed.ok, true, `${c.name}: link should parse cleanly`);
    assert.equal(parsed.payload.kind, 'spot');
    assert.equal(parsed.payload.camera.sky, c.sky);
    assert.equal(parsed.payload.camera.tide, c.tide);

    const reopenedPin = resolvePinWorldPoint(parsed.payload.pin, tideLevel);
    assert.ok(reopenedPin, `${c.name}: reopened pin resolves`);
    assert.ok(
      reopenedPin.distanceTo(picked.worldPoint) < 0.02,
      `${c.name}: reopened 3D pin must match selected target within 2cm (got ${reopenedPin.distanceTo(picked.worldPoint)})`,
    );

    // Reopen on the same viewport -> exact camera position, orientation, zoom, and pin screen point
    const sameViewportPose = adaptCameraForViewport(
      parsed.payload.camera,
      parsed.payload.camera.aspect,
      desktopAspect,
      44,
      reopenedPin,
    );
    const reopenedCam = setupCamera(sameViewportPose, desktopAspect);
    assert.ok(reopenedCam.position.distanceTo(originalCam.position) < 0.03, `${c.name}: camera eye matches`);
    assert.ok(Math.abs(reopenedCam.zoom - originalCam.zoom) < 0.001, `${c.name}: camera zoom matches`);
    const origDir = originalCam.getWorldDirection(new T.Vector3());
    const nextDir = reopenedCam.getWorldDirection(new T.Vector3());
    assert.ok(origDir.dot(nextDir) > 0.99999, `${c.name}: camera orientation matches`);

    const origScreen = picked.worldPoint.clone().project(originalCam);
    const nextScreen = reopenedPin.clone().project(reopenedCam);
    assert.ok(Math.abs(origScreen.x - nextScreen.x) < 0.005, `${c.name}: pin X matches on same viewport`);
    assert.ok(Math.abs(origScreen.y - nextScreen.y) < 0.005, `${c.name}: pin Y matches on same viewport`);
  }
});

test('tide-anchored pins rise and fall accurately with simulated tide changes', () => {
  const lowTide = -2.65;
  const highTide = 0.55;
  const anchor = { frame: 'tide', x: 12.5, y: 2.1, z: 215.4 };
  const hash = encodeShareHash({
    kind: 'spot',
    camera: { x: 12.5, y: 2.1 + lowTide, z: 215.4, r: 30, angle: 0.4, tilt: 0.3, zoom: 1, aspect: 1.5, sky: DEFAULT_SKY, tide: 0 },
    pin: anchor,
  });
  const parsed = parseShareHash(hash);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload.kind, 'spot');
  const pLow = resolvePinWorldPoint(parsed.payload.pin, lowTide);
  const pHigh = resolvePinWorldPoint(parsed.payload.pin, highTide);
  assert.ok(Math.abs(pHigh.y - pLow.y - (highTide - lowTide)) < 1e-6);
  assert.equal(pLow.x, pHigh.x);
  assert.equal(pLow.z, pHigh.z);
});

test('moving illustrative boat pin uses stable grand-banks-42 identity and stays locked across passage times', () => {
  const scene = new T.Scene();
  const floats = new T.Group();
  floats.userData.tideAnchored = true;
  floats.position.y = -0.89;
  scene.add(floats);

  const launchProxy = new T.Group();
  const hull = new T.Mesh(new T.BoxGeometry(4.1, 3.2, 12.8), new T.MeshBasicMaterial());
  hull.position.set(0, 1.6, 0);
  launchProxy.add(hull);

  const move = passage(floats, launchProxy);
  const movingRoot = launchProxy.parent;
  movingRoot.userData.movingBoat = {
    id: 'grand-banks-42',
    name: 'Grand Banks 42',
    detail: 'Illustrative passage',
  };
  const movingBoats = new Map([['grand-banks-42', movingRoot]]);

  // Advance boat to t = 37s along its illustrative passage
  move(37, 0);
  scene.updateMatrixWorld(true);
  const boatPosAtCapture = new T.Vector3();
  movingRoot.getWorldPosition(boatPosAtCapture);
  const boatYawAtCapture = movingRoot.rotation.y;

  // Frame the starboard bow from close range
  const capturePose = {
    x: boatPosAtCapture.x,
    y: boatPosAtCapture.y + 1.8,
    z: boatPosAtCapture.z,
    r: 26,
    angle: boatYawAtCapture + 0.78,
    tilt: 0.28,
    zoom: 1,
  };
  const camAtCapture = setupCamera(capturePose, 16 / 10);
  const picked = pickVisibleSpot(scene, camAtCapture, 0.08, 0.04, floats.position.y);
  assert.ok(picked, 'should pick moving Grand Banks 42');
  assert.equal(picked.anchor.frame, 'boat');
  assert.equal(picked.anchor.boatId, 'grand-banks-42');
  assert.deepEqual(spotHeading(picked.anchor), {
    title: 'Grand Banks 42',
    subtitle: 'Illustrative passage',
  });

  const snapshot = captureCameraSnapshot(
    camAtCapture,
    new T.Vector3(capturePose.x, capturePose.y, capturePose.z),
    {
      aspect: 16 / 10,
      sky: 'day',
      tide: DEFAULT_TIDE,
      movingBoat: { position: boatPosAtCapture, yaw: boatYawAtCapture },
    },
  );
  const hash = encodeShareHash({ kind: 'spot', camera: snapshot, pin: picked.anchor });
  assert.match(hash, /\bf=b\b/);
  assert.match(hash, /\bb=grand-banks-42\b/);

  // Reopen at t = 0s (completely different position and heading on the loop)
  move(0, 0);
  scene.updateMatrixWorld(true);
  const boatPosAtReopen = new T.Vector3();
  movingRoot.getWorldPosition(boatPosAtReopen);
  const boatYawAtReopen = movingRoot.rotation.y;
  assert.ok(boatPosAtReopen.distanceTo(boatPosAtCapture) > 20, 'boat moved along route');

  const parsed = parseShareHash(hash);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload.kind, 'spot');

  const reopenedPin = resolvePinWorldPoint(parsed.payload.pin, floats.position.y, movingBoats);
  assert.ok(reopenedPin);
  // Pin in boat's local frame must match the picked local point to within 2cm
  const localBack = movingRoot.worldToLocal(reopenedPin.clone());
  assert.ok(
    Math.hypot(localBack.x - picked.anchor.x, localBack.y - picked.anchor.y, localBack.z - picked.anchor.z) < 0.02,
    'reopened pin stays locked to exact local point on moving hull',
  );

  // Reopened camera looks at the same side of the boat and keeps the pin in the same screen region
  const resolvedWorldPose = resolveBoatWorldCamera(parsed.payload.camera, boatPosAtReopen, boatYawAtReopen);
  const adapted = adaptCameraForViewport(resolvedWorldPose, parsed.payload.camera.aspect, 16 / 10, 44, reopenedPin);
  const camAtReopen = setupCamera(adapted, 16 / 10);
  const projectedReopen = reopenedPin.clone().project(camAtReopen);
  const projectedCapture = picked.worldPoint.clone().project(camAtCapture);
  assert.ok(Math.abs(projectedReopen.x - projectedCapture.x) < 0.06, 'pin X matches relative to moving boat');
  assert.ok(Math.abs(projectedReopen.y - projectedCapture.y) < 0.06, 'pin Y matches relative to moving boat');
});

test('viewport adaptation keeps edge-pinned desktop spots clearly visible on narrow portrait phones', () => {
  const desktopAspect = 1440 / 900;
  const phoneAspect = 390 / 844;
  const ultrawideAspect = 2560 / 1080;
  const landscapePhoneAspect = 844 / 390;

  // Desktop user views marina and drops a pin near the far right edge of the 16:10 viewport
  const desktopPose = { x: 0, y: 2, z: -20, r: 120, angle: 0.85, tilt: 0.48, zoom: 1 };
  const desktopCam = setupCamera(desktopPose, desktopAspect);

  // Find a 3D point on the ground plane that projects near the right edge on desktop (ndc.x ≈ 0.82)
  const raycaster = new T.Raycaster();
  raycaster.setFromCamera(new T.Vector2(0.82, 0.12), desktopCam);
  const pinWorld = new T.Vector3();
  assert.ok(raycaster.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -2), pinWorld));

  // Verify without adaptation it would be way off-screen on a portrait phone
  const unadaptedPhoneCam = setupCamera(desktopPose, phoneAspect);
  const unadaptedNdc = pinWorld.clone().project(unadaptedPhoneCam);
  assert.ok(Math.abs(unadaptedNdc.x) > 1.5, 'unadapted pin would be off-screen on phone');

  // With viewport adaptation, pin is strictly inside safe screen bounds on every viewport
  for (const targetAspect of [phoneAspect, landscapePhoneAspect, ultrawideAspect, 1]) {
    const adapted = adaptCameraForViewport(desktopPose, desktopAspect, targetAspect, 44, pinWorld, (cam, p) => {
      cam.position.set(p.x, p.y, p.z);
      placeCamera(cam, p, () => 0, -0.89);
    });
    const cam = new T.PerspectiveCamera(44, targetAspect, 0.24, 11000);
    cam.zoom = adapted.zoom;
    cam.updateProjectionMatrix();
    cam.position.set(adapted.x, adapted.y, adapted.z);
    placeCamera(cam, adapted, () => 0, -0.89);
    cam.updateMatrixWorld(true);

    const ndc = pinWorld.clone().project(cam);
    assert.ok(ndc.z >= -1 && ndc.z <= 1, `pin in front of camera at aspect ${targetAspect}`);
    assert.ok(Math.abs(ndc.x) <= 0.74, `pin X inside safe frame at aspect ${targetAspect} (got ${ndc.x})`);
    assert.ok(Math.abs(ndc.y) <= 0.70, `pin Y inside safe frame at aspect ${targetAspect} (got ${ndc.y})`);
    assert.equal(adapted.angle, desktopPose.angle, 'camera azimuth orientation preserved');
    assert.equal(adapted.tilt, desktopPose.tilt, 'camera tilt orientation preserved');
  }
});

test('share view link omits pin and roundtrips camera cleanly across viewports', () => {
  const pose = { x: 87.25, y: 12.4, z: 388.5, r: 420.5, angle: -1.1234, tilt: 0.625, zoom: 1 };
  const cam = setupCamera(pose, 1.6);
  const snapshot = captureCameraSnapshot(cam, new T.Vector3(pose.x, pose.y, pose.z), {
    aspect: 1.6,
    sky: 'day',
    tide: DEFAULT_TIDE,
  });
  const hash = encodeShareHash({ kind: 'view', camera: snapshot });
  assert.ok(hash.startsWith('#view?'));
  assert.doesNotMatch(hash, /[?&]px=/);
  assert.doesNotMatch(hash, /[?&]sky=/);
  assert.doesNotMatch(hash, /[?&]td=/);

  const parsed = parseShareHash(hash);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.payload.kind, 'view');
  assert.ok(Math.abs(parsed.payload.camera.x - pose.x) < 0.02);
  assert.ok(Math.abs(parsed.payload.camera.r - pose.r) < 0.02);
  assert.ok(Math.abs(parsed.payload.camera.angle - pose.angle) < 0.001);
  assert.ok(Math.abs(parsed.payload.camera.tilt - pose.tilt) < 0.001);

  // Portrait viewport pulls back smoothly without exceeding bounds
  const phonePose = adaptCameraForViewport(parsed.payload.camera, 1.6, 390 / 844, 44);
  assert.ok(phonePose.r > pose.r && phonePose.r <= pose.r * 1.75 + 1e-6);
  assert.equal(phonePose.angle, parsed.payload.camera.angle);
  assert.equal(phonePose.tilt, parsed.payload.camera.tilt);

  // Wider desktop viewport keeps exact vertical scale without cropping
  const widePose = adaptCameraForViewport(parsed.payload.camera, 390 / 844, 1.6, 44);
  assert.equal(widePose.r, parsed.payload.camera.r);
});

test('existing hash links are preserved and never hijacked by share parser', () => {
  const existing = [
    '',
    '#harbour',
    '#marina',
    '#mouats-boardwalk',
    '#place/gallery-8',
    '#grand-banks-42',
    '#saturna-33',
    '#walk',
    '#hastings-house',
    '#fuel-dock',
    '#expedition-yacht',
    '#mobys-pub-photo',
    '#unknown-stop',
  ];
  for (const hash of existing) {
    assert.equal(isShareHash(hash), false, `${hash} must remain an existing route`);
    const parsed = parseShareHash(hash);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.matched, false);
  }
});

test('malformed share URLs are cleanly rejected without throwing', () => {
  const malformed = [
    '#view',
    '#spot',
    '#view?',
    '#spot?',
    '#view?x=NaN&y=0&z=0&r=50&a=0&t=0.5',
    '#view?x=Infinity&y=0&z=0&r=50&a=0&t=0.5',
    '#view?x=10&y=0&z=0&r=-5&a=0&t=0.5',
    '#view?x=10&y=0&z=0&r=0&a=0&t=0.5',
    '#view?x=10&y=0&z=0&r=50000&a=0&t=0.5',
    '#view?x=99999&y=0&z=0&r=50&a=0&t=0.5',
    '#view?x=10&y=0&z=0&r=50&a=0&t=3.14',
    '#view?x=10&y=0&z=0&r=50&a=0&t=0.5&zm=0',
    '#view?x=10&y=0&z=0&r=50&a=0&t=0.5&ar=0',
    '#view?x=10&y=0&z=0&r=50&a=0&t=0.5&sky=midnight',
    '#view?x=10&y=0&z=0&r=50&a=0&t=0.5&td=150',
    '#view?x=10&y=0&z=0&r=50&a=0&t=0.5&x=%E0%A4%A',
    '#view?x=1e5&y=0&z=0&r=50&a=0&t=0.5',
    '#spot?x=10&y=0&z=0&r=50&a=0&t=0.5', // missing pin coords
    '#spot?x=10&y=0&z=0&r=50&a=0&t=0.5&px=10&py=0', // missing pz
    '#spot?x=10&y=0&z=0&r=50&a=0&t=0.5&px=10&py=0&pz=0&f=invalid',
    '#spot?x=10&y=0&z=0&r=50&a=0&t=0.5&px=1&py=1&pz=1&f=b', // missing boat id
    '#spot?x=10&y=0&z=0&r=50&a=0&t=0.5&px=1&py=1&pz=1&f=b&b=fake-ferry', // unknown boat id
    '#spot?x=10&y=0&z=0&r=50&a=0&t=0.5&px=500&py=1&pz=1&f=b&b=grand-banks-42', // boat local coord out of range
    '#view?' + 'x=1&'.repeat(300), // oversized hash
  ];
  for (const hash of malformed) {
    const parsed = parseShareHash(hash);
    assert.equal(parsed.ok, false, `must reject malformed hash: ${hash.slice(0, 60)}`);
    assert.equal(parsed.matched, true, `must recognize share prefix: ${hash.slice(0, 60)}`);
  }
});

test('native share and copy link handle success, cancellation, and fallback cleanly', async () => {
  const url = 'https://saltspring.world/#view?x=1&y=2&z=3&r=50&a=0&t=0.5';

  // Native share succeeds
  let sharedData;
  const okShare = await nativeShareUrl(url, 'Salt Spring World', async (data) => {
    sharedData = data;
  });
  assert.deepEqual(okShare, { outcome: 'shared' });
  assert.deepEqual(sharedData, { title: 'Salt Spring World', url });

  // Native share cancelled by user (AbortError) does not trigger error fallback
  const cancelled = await nativeShareUrl(url, 'Salt Spring World', async () => {
    const err = new Error('User aborted');
    err.name = 'AbortError';
    throw err;
  });
  assert.deepEqual(cancelled, { outcome: 'cancelled' });

  // Native share unavailable -> fallback
  const unavailable = await nativeShareUrl(url, 'Salt Spring World');
  assert.deepEqual(unavailable, { outcome: 'fallback' });

  // Clipboard API succeeds
  let copiedText = '';
  const okCopy = await copyShareUrl(url, {
    writeText: async (text) => {
      copiedText = text;
    },
    execCopy: () => false,
  });
  assert.deepEqual(okCopy, { outcome: 'copied' });
  assert.equal(copiedText, url);

  // Clipboard fails -> execCommand succeeds
  const execOk = await copyShareUrl(url, {
    writeText: async () => {
      throw new Error('Clipboard blocked');
    },
    execCopy: () => true,
  });
  assert.deepEqual(execOk, { outcome: 'copied' });

  // Both fail -> manual input fallback
  const manual = await copyShareUrl(url, {
    writeText: async () => {
      throw new Error('Clipboard blocked');
    },
    execCopy: () => false,
  });
  assert.deepEqual(manual, { outcome: 'fallback' });
});

test('index.html wires dismissible spot pin, spot share card, and separate Share view popover', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const id of [
    'spot-pin',
    'spot-card',
    'spot-title',
    'spot-subtitle',
    'spot-dismiss',
    'spot-native-share',
    'spot-copy-link',
    'spot-fallback',
    'spot-url-input',
    'share-view',
    'share-view-popover',
    'view-share-status',
    'view-url-input',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html must include #${id}`);
  }
});

test('a transparent gap in a leaf quad exposes the surface behind it', (t) => {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 100);
  const pixels = { width: 2, height: 1, data: Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 255) };
  t.after(() => { delete globalThis.document; });
  globalThis.document = { createElement: () => ({
    getContext: () => ({ drawImage() {}, getImageData: () => pixels }),
  }) };
  const leaves = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({
    alphaTest: 0.3, map: new T.Texture(pixels),
  }));
  leaves.position.z = -2;
  const wall = new T.Mesh(new T.PlaneGeometry(6, 6));
  wall.position.z = -4;
  scene.add(leaves, wall);
  assert.equal(pickVisibleSpot(scene, camera, -0.5, 0, 0).worldPoint.z, -4);
  assert.equal(pickVisibleSpot(scene, camera, 0.5, 0, 0).worldPoint.z, -2);
});

test('distant tree picks face the viewer and sample the shader’s restored UVs', (t) => {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 3000);
  const pixels = { width: 2, height: 1, data: Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 255) };
  t.after(() => { delete globalThis.document; });
  globalThis.document = { createElement: () => ({
    getContext: () => ({ drawImage() {}, getImageData: () => pixels }),
  }) };
  const distant = new T.PlaneGeometry();
  distant.userData.treeBillboard = true;
  const uv = distant.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) - 2);
  const trees = new T.InstancedMesh(distant, new T.MeshLambertMaterial({
    alphaTest: 0.32, map: new T.Texture(pixels), side: T.DoubleSide,
  }), 1);
  trees.setMatrixAt(0, new T.Matrix4().makeRotationY(Math.PI / 2)
    .scale(new T.Vector3(20, 40, 20)).setPosition(0, 0, -1000));
  scene.add(trees);
  assert.equal(pickVisibleSpot(scene, camera, -0.01, 0, 0), undefined);
  assert.ok(Math.abs(pickVisibleSpot(scene, camera, 0.01, 0, 0).worldPoint.z + 1000) < 1e-6);
  assert.equal(uv.getX(0), -2);
});

test('shrinking a distant tree replaces opaque pixels under transparent gaps', (t) => {
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 3000);
  // One opaque corner out of four averages to 25% coverage, below the cutoff.
  const image = { width: 2, height: 2, data: new Uint8ClampedArray(16) };
  image.data[3] = 255;
  let alpha = 255;
  const ctx = {
    globalCompositeOperation: 'source-over',
    drawImage(source) {
      if (source === image) return;
      const coverage = 0.25;
      alpha = 255 * coverage + (this.globalCompositeOperation === 'copy' ? 0 : alpha * (1 - coverage));
    },
    getImageData(_x, _y, width, height) {
      return width === 2 ? image : { width, height, data: Uint8ClampedArray.of(0, 0, 0, alpha) };
    },
  };
  t.after(() => { delete globalThis.document; });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const distant = new T.PlaneGeometry();
  distant.userData.treeBillboard = true;
  const trees = new T.InstancedMesh(distant, new T.MeshLambertMaterial({
    alphaTest: 0.32, map: new T.Texture(image), side: T.DoubleSide,
  }), 1);
  trees.position.z = -1000;
  assert.equal(pickVisibleSpot(trees, camera, 0, 0, 0, 500), undefined);
  assert.equal(alpha, 63.75);
});

test('map help opens from More and explains how to share a spot or a view', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const panel = html.match(/<section id="more"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(panel, /<button id="help-button" popovertarget="help-panel">/);
  const controls = html.match(/<section id="help-panel"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(controls, /<h2 id="help-title">Map help<\/h2>/);
  // Buttons for people who cannot pinch, drag or scroll.
  for (const id of ['in', 'out', 'north', 'orbit']) assert.ok(controls.includes(`id="${id}"`), id);
  assert.match(controls, /Right-click or press and hold/);
  assert.match(controls, /without a pin/);
});
