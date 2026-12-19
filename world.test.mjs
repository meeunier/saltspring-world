import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { shops } from './downtown/layout.ts';
import {
  WORLD_LIMITS,
  blankPlace,
  buildWorldUrl,
  fromBuild,
  isWorldHash,
  mountWorld,
  parseWorld,
  swans,
  worldHash,
} from './world/index.ts';

const flatGround = () => 5;

test('swans, blankPlace, and fromBuild factories cover Fulford water coords and all 50 Ganges storefronts', () => {
  const fulfordSwans = swans(3564.29, 9896.14);
  assert.equal(fulfordSwans.kind, 'swans');
  assert.equal(fulfordSwans.label, 'Swans');
  assert.equal(fulfordSwans.x, 3564.29);
  assert.equal(fulfordSwans.y, 0);
  assert.equal(fulfordSwans.z, 9896.14);
  assert.equal(fulfordSwans.water, true);
  assert.equal(fulfordSwans.yaw, 0);
  assert.equal(fulfordSwans.scale, 1);
  assert.equal(fulfordSwans.count, 2);

  assert.throws(() => swans(Number.NaN, 0));
  assert.throws(() => swans(25000, 0));
  assert.throws(() => swans(0, 0, { count: 99 }));
  assert.throws(() => swans(0, 0, { scale: 0.01 }));

  const waterSpot = blankPlace(3564.29, 0, 9896.14, true);
  assert.equal(waterSpot.kind, 'place');
  assert.equal(waterSpot.water, true);
  assert.equal(waterSpot.buildHash, undefined);
  assert.equal(waterSpot.x, 3564.29);
  assert.equal(waterSpot.z, 9896.14);

  const groundSpot = blankPlace(120.456, 6.234, 450.789, false);
  assert.equal(groundSpot.kind, 'place');
  assert.equal(groundSpot.water, false);
  assert.equal(groundSpot.x, 120.46);
  assert.equal(groundSpot.y, 6.23);
  assert.equal(groundSpot.z, 450.79);
  assert.throws(() => blankPlace(Infinity, 0, 0, false));

  assert.ok(shops.length >= 50, 'expected all real Ganges storefronts');
  for (const shop of shops) {
    const hash =
      `#build?s=${shop.key}&t=Porch+Sign&n=Private+note+should+vanish&g=` +
      'box,0,1.2,1.1,0.2,2.4,0.2,cedar,m:wood';
    const item = fromBuild(hash, flatGround);
    assert.ok(item, `fromBuild should succeed for storefront ${shop.key}`);
    assert.equal(item.kind, 'build');
    assert.equal(item.label, 'Porch Sign');
    assert.equal(item.water, false);
    assert.equal(item.scale, 1);
    assert.ok(item.buildHash.startsWith(`#build?s=${shop.key}&`));
    assert.equal(item.buildHash.includes('Private+note'), false, 'private note must be stripped');
    assert.equal(item.buildHash.includes('&n='), false, 'note parameter must be stripped');
  }

  assert.equal(fromBuild('#build?s=unknown-shop&g=box,0,1,1,1,1,1,cedar', flatGround), null);
  assert.equal(fromBuild('#not-a-build', flatGround), null);
});

test('compact human-writable single-item and multi-item #world? links parse and roundtrip cleanly', () => {
  // Hand-written compact single addition from an ordinary AI chat (no v=, default y/yaw/sc).
  const aiPlaceHash =
    '#world?k=place&l=Fulford+Cedar+Bench&x=3580.5&y=2.4&z=9882.25&g=' +
    'box,0,0.45,0,1.8,0.1,0.5,cedar,m:wood;box,-0.75,0.22,0,0.1,0.44,0.44,iron,m:metal,rep:2,dx:1.5';
  assert.equal(isWorldHash(aiPlaceHash), true);
  const parsedPlace = parseWorld(aiPlaceHash);
  assert.ok(parsedPlace);
  assert.equal(parsedPlace.items.length, 1);
  assert.equal(parsedPlace.items[0].kind, 'place');
  assert.equal(parsedPlace.items[0].label, 'Fulford Cedar Bench');
  assert.equal(parsedPlace.items[0].x, 3580.5);
  assert.equal(parsedPlace.items[0].y, 2.4);
  assert.equal(parsedPlace.items[0].z, 9882.25);
  assert.equal(parsedPlace.items[0].water, false);
  assert.equal(parsedPlace.items[0].yaw, 0);
  assert.equal(parsedPlace.items[0].scale, 1);

  // Full multi-addition snapshot: Fulford swans + custom water lantern + Ganges storefront build.
  const storefrontItem = fromBuild(
    '#build?s=tree-house-cafe&t=Caf%C3%A9+%26+Garden&n=Secret+draft+note&g=' +
      'box,-1.4,1.3,1.2,0.14,2.6,0.14,cedar,m:wood,rep:2,dx:2.8;' +
      'sign,0,3.1,1.65,2.4,0.48,pine,cream,TEA+%26+CAKE,side:both,anim:sway',
    flatGround,
  );
  assert.ok(storefrontItem);

  const swanPair = swans(3564.29, 9896.14, { label: 'Fulford Swans', yaw: 0.75, scale: 1.15, count: 2 });
  const waterPlace = {
    ...parsedPlace.items[0],
    label: 'Harbour & Lantern Café',
    x: 3570.12,
    y: 0.05,
    z: 9890.4,
    water: true,
    yaw: -1.25,
    scale: 0.9,
    buildHash: '#build?g=box,0,0.2,0,1.6,0.2,1.6,cedar,m:wood;sign,0,1.2,0,1.8,0.45,pine,cream,DOCK+%26+TEA',
  };

  const snapshot = { items: [swanPair, waterPlace, storefrontItem] };
  const hash = worldHash(snapshot);
  assert.ok(hash.startsWith('#world?v=1&'));
  assert.doesNotMatch(hash, /[ ()"<>`{}|]/, 'world hash must remain Markdown-link safe');
  assert.doesNotMatch(hash.slice(1), /#/, 'world hash must not contain extra # characters');
  assert.equal(hash.includes('Secret'), false, 'private notes must never appear in world URLs');

  const roundtripped = parseWorld(hash);
  assert.ok(roundtripped);
  assert.deepEqual(roundtripped, snapshot);

  const fullUrl = buildWorldUrl('https://saltspring.world/?utm=1#old', snapshot);
  assert.equal(fullUrl, `https://saltspring.world/${hash}`);
});

test('worldHash throws and parseWorld returns null on malformed, private, injection, or over-limit inputs', () => {
  const badHashes = [
    '',
    '#harbour',
    '#build?s=tree-house-cafe&g=box,0,1,1,1,1,1,cedar',
    '#spot?x=0&y=1&z=2',
    '#world',
    '#world?',
    '#world?v=1',
    '#world?v=2&k=swans&x=0&z=0', // unsupported version
    '#world?v=abc&k=swans&x=0&z=0',
    '#world?v=1&k=swans&x=0&z=0&n=private+note', // private note forbidden
    '#world?v=1&k=swans&x=0&z=0&author=Alice', // author name forbidden
    '#world?v=1&k=swans&x=0&z=0&email=a@example.com', // account detail forbidden
    '#world?v=1&k=swans&x=0&z=0&note=secret',
    '#world?v=1&k=swans&x=0&z=0&x=10', // duplicate key
    '#world?v=1&k=swans&x=0&z=0&k0=swans&x0=1&z0=1', // mixed bare and indexed
    '#world?v=1&k0=swans&x0=0&z0=0&k2=swans&x2=1&z2=1', // non-contiguous index gap
    '#world?v=1&k=swans&x=99999&z=0', // x out of range
    '#world?v=1&k=swans&x=0&z=0&c=10', // too many swans
    '#world?v=1&k=swans&x=0&z=0&g=box,0,1,0,1,1,1,cedar', // swans cannot carry geometry
    '#world?v=1&k=place&x=0&z=0', // place missing geometry
    '#world?v=1&k=place&x=0&z=0&g=eval,0,1,0,1,1,1,red', // unknown primitive
    '#world?v=1&k=place&x=0&z=0&g=box,15,1,0,1,1,1,cedar', // exceeds symmetric place bounds (±10 m)
    '#world?v=1&k=place&x=0&z=0&g=sign,0,2,0,2,0.5,navy,cream,<script>alert(1)</script>', // XSS rejected
    '#world?v=1&k=swans&l=<img+src=x>&x=0&z=0', // HTML in label rejected
    '#world?v=1&k=build&s=not-a-shop&x=0&z=0&g=box,0,1,1,1,1,1,cedar',
    '#world?v=1&k=swans&x=0&z=0&l=%E0%A4%A', // malformed percent encoding
    '#world?v=1&k=place&x=0&z=0&g=' + 'box,0,1,0,0.2,0.2,0.2,cedar;'.repeat(400), // exceeds maxHashLength
  ];

  for (const bad of badHashes) {
    assert.equal(parseWorld(bad), null, `expected bad hash to fail: ${bad.slice(0, 90)}`);
  }

  // worldHash must throw on empty world, blank place, invalid item, or exceeding URL/item limits.
  assert.throws(() => worldHash({ items: [] }));
  assert.throws(() => worldHash({ items: [blankPlace(10, 2, 20, false)] }));
  assert.throws(() =>
    worldHash({
      items: Array.from({ length: WORLD_LIMITS.maxItems + 1 }, (_, i) => swans(i * 5, 0, { count: 1 })),
    }),
  );
  // Exceeding total swans cap (5 items x 6 swans = 30 > 24).
  assert.throws(() =>
    worldHash({
      items: Array.from({ length: 5 }, (_, i) => swans(i * 5, 0, { count: 6 })),
    }),
  );
  // Exceeding hash length cap.
  const longPlace = {
    kind: 'place',
    label: 'Dense Sculpture',
    x: 100,
    y: 4,
    z: 200,
    water: false,
    yaw: 0,
    scale: 1,
    buildHash:
      '#build?g=' +
      Array.from(
        { length: 40 },
        (_, i) => `box,${((i % 8) - 3.5).toFixed(2)},${(0.5 + Math.floor(i / 8)).toFixed(2)},0.25,0.45,0.45,0.45,cedar,m:wood`,
      ).join(';'),
  };
  assert.throws(() =>
    worldHash({
      items: Array.from({ length: 6 }, (_, i) => ({ ...longPlace, x: 100 + i * 10 })),
    }),
  );
});

test('mountWorld renders articulated outward-facing swans, custom places, storefront builds, tide, daylight, reduced motion, and clean remounts', () => {
  const swanItem = swans(3564.29, 9896.14, { label: 'Fulford Swans', count: 2 });
  const waterPlace = parseWorld(
    '#world?v=1&k=place&l=Buoy+Lantern&x=3570&y=0.1&z=9892&w=1&g=' +
      'cyl,0,0.3,0,0.4,0.6,cedar,m:wood;light,0,0.8,0,0.18,0.18,0.18,warm,anim:pulse;sph,0,1.2,0,0.2,gold,anim:bob',
  ).items[0];
  const groundPlace = parseWorld(
    '#world?v=1&k=place&l=Hill+Bench&x=3590&y=4.5&z=9870&g=box,0,0.45,0,1.8,0.1,0.5,cedar,m:wood',
  ).items[0];
  const shopBuild = fromBuild(
    '#build?s=salt-spring-books&t=Reading+Lantern&g=light,0,2.5,1.2,0.16,0.16,0.16,warm,anim:pulse',
    flatGround,
  );
  assert.ok(shopBuild);

  const scene = new T.Scene();
  const mounted = mountWorld(scene, {
    items: [swanItem, waterPlace, groundPlace, shopBuild, blankPlace(0, 0, 0, false)],
  });

  assert.equal(scene.children.includes(mounted.group), true);
  // Blank place without geometry is skipped safely; 4 rendered items mount.
  assert.equal(mounted.group.children.length, 4);

  const swansGroup = mounted.group.children[0];
  const waterPlaceGroup = mounted.group.children[1];
  const groundPlaceGroup = mounted.group.children[2];

  // Verify articulated swan pair structure: 2 swans, each with hull, curved neck, head, wings, tail, wake.
  assert.equal(swansGroup.children.length, 2);
  const swan1 = swansGroup.children[0];
  const swan2 = swansGroup.children[1];
  const hull1 = swan1.getObjectByName('swan-hull');
  const neck1 = swan1.getObjectByName('swan-neck');
  const head1 = swan1.getObjectByName('swan-head');
  const leftWing1 = swan1.getObjectByName('swan-wing-left');
  const rightWing1 = swan1.getObjectByName('swan-wing-right');
  const tail1 = swan1.getObjectByName('swan-tail');
  const wake1 = swan1.getObjectByName('swan-wake');
  assert.ok(hull1 && neck1 && head1 && leftWing1 && rightWing1 && tail1 && wake1);
  assert.equal(wake1.userData.ignorePick, true);

  // Verify all procedural swan meshes (body, curved neck, left/right wings) have strictly positive
  // signed volume (outward-facing CCW winding) and realistic adult swan proportions on water.
  function signedVolume(mesh) {
    assert.ok(mesh instanceof T.Mesh);
    const p = mesh.geometry.getAttribute('position');
    const idx = mesh.geometry.getIndex();
    assert.ok(p && idx);
    let vol = 0;
    const a = new T.Vector3();
    const b = new T.Vector3();
    const c = new T.Vector3();
    const cr = new T.Vector3();
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(p, idx.getX(i));
      b.fromBufferAttribute(p, idx.getX(i + 1));
      c.fromBufferAttribute(p, idx.getX(i + 2));
      cr.crossVectors(b, c);
      vol += a.dot(cr) / 6;
    }
    return vol;
  }

  assert.ok(signedVolume(hull1.children[0]) > 0.02, 'swan body must have outward normals and realistic hull volume');
  assert.ok(signedVolume(neck1.children[0]) > 0.002, 'swan curved neck must have outward normals');
  assert.ok(signedVolume(leftWing1.children[0]) > 0.002, 'left wing must have outward normals');
  assert.ok(signedVolume(rightWing1.children[0]) > 0.002, 'right wing must have outward normals');

  const localHull = hull1.clone();
  localHull.position.set(0, 0, 0);
  localHull.rotation.set(0, 0, 0);
  localHull.updateMatrixWorld(true);
  const swanBox = new T.Box3().setFromObject(localHull);
  const swanSize = swanBox.getSize(new T.Vector3());
  assert.ok(swanBox.min.y < 0, 'swan keel should sit slightly in the water');
  assert.ok(swanBox.max.y > 0.5 && swanBox.max.y < 0.72, 'swan crown height should match adult proportions');
  assert.ok(swanSize.z > 1.0 && swanSize.z < 1.45, 'swan length should match adult proportions');

  // Verify tide tracking (tideY = -1.2 vs +0.85) moves water items accurately and leaves ground fixed.
  mounted.update(0, 0, true, -1.2);
  assert.ok(Math.abs(swansGroup.position.y - -1.2) < 1e-6);
  assert.ok(Math.abs(waterPlaceGroup.position.y - (-1.2 + 0.1)) < 1e-6);
  assert.ok(Math.abs(groundPlaceGroup.position.y - 4.5) < 1e-6);

  const restPos1 = swan1.position.clone();
  const restPos2 = swan2.position.clone();
  assert.ok(restPos1.distanceTo(restPos2) > 0.9, 'swan pair should maintain natural separation at rest');

  // Sample a full minute of gliding to guarantee the pair stays separated without clipping.
  for (let sec = 0; sec <= 60; sec += 2) {
    mounted.update(sec, 0, false, 0.2);
    assert.ok(
      swan1.position.distanceTo(swan2.position) > 0.85,
      `swan pair collided at t=${sec}s`,
    );
  }

  // Animated frame at dusk/night: swans glide, bob, articulate, maintain separation, and wake dims at night.
  mounted.update(8.5, 0, false, 0.85);
  assert.ok(Math.abs(swansGroup.position.y - 0.85) < 1e-6);
  assert.ok(Math.abs(waterPlaceGroup.position.y - (0.85 + 0.1)) < 1e-6);
  assert.ok(Math.abs(groundPlaceGroup.position.y - 4.5) < 1e-6);
  assert.ok(swan1.position.distanceTo(restPos1) > 0.2, 'swan should glide over time');
  assert.ok(swan1.position.distanceTo(swan2.position) > 0.8, 'gliding swan pair must not collide');
  assert.notEqual(hull1.position.y, 0, 'swan hull should bob gently');
  assert.notEqual(neck1.rotation.x, 0, 'swan neck should articulate smoothly');
  assert.notEqual(head1.rotation.y, 0, 'swan head should glance naturally');

  const dayWakeOpacity = wake1.children[2].material.opacity;
  mounted.update(8.5, 2, false, 0.85);
  const nightWakeOpacity = wake1.children[2].material.opacity;
  assert.ok(nightWakeOpacity < dayWakeOpacity * 0.5, 'water wake should dim smoothly at night');

  // Reduced motion restores deterministic resting posture while still honoring simulated tideY.
  mounted.update(8.5, 0, true, -0.4);
  assert.ok(Math.abs(swansGroup.position.y - -0.4) < 1e-6);
  assert.ok(swan1.position.distanceTo(restPos1) < 1e-6, 'reduced motion returns swan to resting position');
  assert.equal(hull1.position.y, 0);
  assert.equal(neck1.rotation.x, 0);
  assert.equal(head1.rotation.y, 0);
  assert.equal(leftWing1.rotation.z, 0);

  // Dispose & remount on edit cleanly detaches old group and is idempotent.
  mounted.dispose();
  assert.equal(scene.children.includes(mounted.group), false);
  mounted.dispose();
  mounted.update(12, 1, false, 0.5); // safe no-op after dispose

  const remounted = mountWorld(scene, { items: [swans(3564.29, 9896.14, { count: 3 })] });
  assert.equal(scene.children.includes(remounted.group), true);
  assert.equal(remounted.group.children[0].children.length, 3);
  remounted.dispose();
  assert.equal(scene.children.includes(remounted.group), false);
});
