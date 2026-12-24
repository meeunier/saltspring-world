import {submission} from './review.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { shops } from './downtown/layout.ts';
import { isOverview } from './overview/codec.ts';
import {
  BUILD_LIMITS,

  buildStorefrontBuildUrl,

  encodeStorefrontBuildHash,
  getStorefrontContext,
  isStorefrontBuildHash,
  parseStorefrontBuildHash,
  resolveStorefrontAtWorldPoint,
  storefrontLocalToWorld,
  worldToStorefrontLocal,
} from './storefront-chat/spec.ts';
import { mountStorefrontBuild } from './storefront-chat/scene.ts';

const flatGround = () => 5;

test('every real Ganges storefront resolves from its street wall point back to its exact shop key and local frame', () => {
  assert.ok(shops.length >= 45, 'expected real Ganges storefronts from downtown/layout.ts');
  for (const shop of shops) {
    const ctx = getStorefrontContext(shop.key, flatGround);
    assert.ok(ctx, `missing storefront context for ${shop.key}`);
    const wallWorld = storefrontLocalToWorld(ctx, { x: 0, y: 1.8, z: 0.25 });
    const localBack = worldToStorefrontLocal(ctx, wallWorld);
    assert.ok(Math.abs(localBack.x) < 1e-6);
    assert.ok(Math.abs(localBack.y - 1.8) < 1e-6);
    assert.ok(Math.abs(localBack.z - 0.25) < 1e-6);

    const matched = resolveStorefrontAtWorldPoint(wallWorld, flatGround);
    assert.ok(matched, `${shop.key} should match its own street wall`);
    assert.equal(matched.storefront.key, shop.key, `expected ${shop.key} at its front wall, got ${matched.storefront.key}`);
  }

  // Far-away harbour water should not match any storefront.
  assert.equal(resolveStorefrontAtWorldPoint({ x: 350, y: 0, z: 120 }, flatGround), undefined);
});

test('human-writable #build link parses all primitives, modifiers, repeats, animations, colors and roundtrips cleanly', () => {
  const hash =
    '#build?s=tree-house-cafe&t=Cedar+Lantern+Pergola&n=Evening+patio+idea&sky=sunset&c=10,20,12&g=' +
    [
      'box,-2,1.4,1.2,0.16,2.8,0.16,cedar,m:wood,rep:3,dx:2',
      'ramp,0,2.95,0.85,4.4,0.38,1.7,trim',
      'prism,0,3.6,0.5,2.2,0.75,1.2,roof',
      'cyl,-2.1,0.35,2.0,0.32,0.7,terracotta,rt:0.42,seg:10',
      'cone,-2.1,1.05,2.0,0.36,0.8,leaf,seg:8',
      'sph,2.1,0.95,2.0,0.34,moss,sx:1.2,sy:0.85,sz:1.1',
      'arch,0,2.1,1.9,1.15,0.08,brass,m:metal',
      'ring,0,2.6,2.0,0.35,0.04,gold,m:metal,anim:spin,spd:0.6',
      'sign,0,3.25,1.78,2.8,0.52,pine,cream,TREE+HOUSE+PATIO,shape:oval,side:both,anim:sway,amp:0.7',
      'light,-1.6,2.68,1.6,0.12,0.12,0.12,ffe4a0,rep:5,dx:0.8,anim:pulse',
    ].join(';');

  assert.equal(isStorefrontBuildHash(hash), true);
  assert.equal(isOverview(hash), false, '#build links must skip the aerial overview and load detailed Ganges');

  const parsed = parseStorefrontBuildHash(hash);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.build.shopKey, 'tree-house-cafe');
  assert.equal(parsed.build.title, 'Cedar Lantern Pergola');
  assert.equal(parsed.build.note, 'Evening patio idea');
  assert.equal(parsed.build.sky, 'sunset');
  assert.deepEqual(parsed.build.camera, { r: 10, angleDeg: 20, tiltDeg: 12 });
  assert.equal(parsed.build.summary.partCount, 10);
  // 3 boxes + 1 ramp + 1 prism + 1 cyl + 1 cone + 1 sph + 1 arch + 1 ring + 1 sign + 5 lights = 16 instances
  assert.equal(parsed.build.summary.instanceCount, 16);
  assert.equal(parsed.build.summary.signCount, 1);
  assert.equal(parsed.build.summary.animatedCount, 7);

  // Re-encode and re-parse should preserve all semantics and remain Markdown-link safe (no parens, spaces, or #).
  const reEncoded = encodeStorefrontBuildHash(parsed.build);
  assert.doesNotMatch(reEncoded, /[ ()"<>`{}|]/);
  assert.doesNotMatch(reEncoded.slice(1), /#/);
  const reparsed = parseStorefrontBuildHash(reEncoded);
  assert.equal(reparsed.ok, true);
  assert.equal(reparsed.build.summary.partCount, parsed.build.summary.partCount);
  assert.equal(reparsed.build.summary.instanceCount, parsed.build.summary.instanceCount);
  assert.equal(reparsed.build.title, parsed.build.title);
});

test('mountStorefrontBuild builds real 3D Three.js geometry, animates safely, respects reduced motion and disposes cleanly', () => {
  const storefront = getStorefrontContext('salt-spring-books', flatGround);
  assert.ok(storefront);
  const parsed = parseStorefrontBuildHash(
    '#build?s=salt-spring-books&t=Reading+Porch&g=' +
      'box,-1.5,1.3,1.2,0.14,2.6,0.14,cedar,m:wood,rep:2,dx:3;' +
      'ramp,0,2.75,0.8,3.4,0.35,1.5,navy;' +
      'sign,0,2.95,1.65,2.4,0.46,navy,cream,SALT+SPRING+BOOKS,side:both,anim:sway;' +
      'light,-1.0,2.52,1.45,0.12,0.12,0.12,warm,rep:3,dx:1,anim:pulse;' +
      'cyl,1.8,0.4,1.6,0.28,0.8,terracotta,rt:0.35;' +
      'sph,1.8,0.95,1.6,0.36,leaf,anim:bob',
  );
  assert.equal(parsed.ok, true);

  const scene = new T.Scene();
  const mounted = mountStorefrontBuild(scene, parsed.build, storefront);
  assert.equal(scene.children.includes(mounted.root), true);
  assert.equal(mounted.root.position.x, storefront.origin.x);
  assert.equal(mounted.root.position.y, storefront.origin.y);
  assert.equal(mounted.root.position.z, storefront.origin.z);
  assert.equal(mounted.root.rotation.y, storefront.yaw);
  assert.equal(mounted.root.children.length, 9);

  // Animate at Night -> emissive brightens and animated items move.
  mounted.update(2.4, 2, false);
  const bobSphere = mounted.root.children[mounted.root.children.length - 1];
  assert.notEqual(bobSphere.position.y, 0.95);

  // Reduced motion freezes animated items cleanly back at their resting coordinates.
  mounted.update(2.4, 0, true);
  assert.equal(bobSphere.position.y, 0.95);

  // Before / After toggle hides & shows the 3D group cleanly.
  mounted.setVisible(false);
  assert.equal(mounted.root.visible, false);
  mounted.setVisible(true);
  assert.equal(mounted.root.visible, true);

  // Dispose removes cleanly from scene.
  mounted.dispose();
  assert.equal(scene.children.includes(mounted.root), false);
});

test('review preserves the exact preview for short and long designs', () => {
  const storefront = getStorefrontContext('barbs-bakery-bistro', flatGround);
  assert.ok(storefront);
  const parsed = parseStorefrontBuildHash(
    '#build?s=barbs-bakery-bistro&t=Morning+Awning&g=ramp,0,2.8,0.9,4,0.4,1.6,terracotta;sign,0,3.1,1.75,3,0.5,pine,cream,FRESH+BUNS',
  );
  assert.equal(parsed.ok, true);
  const url = buildStorefrontBuildUrl('https://saltspring.world/', parsed.build);

  const submit = url => submission({fragment:new URL(url).hash,consent:true,note:''});
  assert.equal(submit(url).url,url);
  const bigParts = Array.from({ length: 40 }, (_, i) => `box,${((i % 10) - 4.5).toFixed(1)},${(0.5 + Math.floor(i / 10) * 0.6).toFixed(1)},1.2,0.4,0.4,0.4,cedar`).join(';');
  const bigParsed = parseStorefrontBuildHash(`#build?s=barbs-bakery-bistro&t=Detailed+Build&g=${bigParts}`);
  assert.equal(bigParsed.ok, true);
  const bigUrl = buildStorefrontBuildUrl('https://saltspring.world/', bigParsed.build);
  assert.equal(submit(bigUrl).url,bigUrl);
});

test('malformed, out-of-bounds, oversized, or injection-like #build links are rejected cleanly', () => {
  const badHashes = [
    '#build',
    '#build?',
    '#build?s=nonexistent-shop&g=box,0,1,1,1,1,1,red',
    '#build?s=tree-house-cafe', // missing g
    '#build?s=tree-house-cafe&g=;;;', // empty g
    '#build?s=tree-house-cafe&g=eval,0,1,1,1,1,1,red', // unknown primitive
    '#build?s=tree-house-cafe&g=box,0,1,1,1,1,1,notacolor', // bad color
    '#build?s=tree-house-cafe&g=box,999,1,1,1,1,1,red', // x out of bounds
    '#build?s=tree-house-cafe&g=box,0,99,1,1,1,1,red', // y out of bounds
    '#build?s=tree-house-cafe&g=box,0,1,40,1,1,1,red', // z out of bounds
    '#build?s=tree-house-cafe&g=box,0,1,1,0,1,1,red', // zero size
    '#build?s=tree-house-cafe&g=box,0,1,1,1,1,1,red,rep:99,dx:0.1', // excessive repeats
    '#build?s=tree-house-cafe&g=box,0,1,1,1,1,1,red,bogus:1', // unknown modifier
    '#build?s=tree-house-cafe&g=sign,0,2,1,2,0.5,navy,cream,<script>alert(1)</script>', // HTML injection rejected
    '#build?s=tree-house-cafe&t=<img+src=x>&g=box,0,1,1,1,1,1,red', // HTML injection in title rejected
    '#build?s=tree-house-cafe&g=box,0,1,1,1,1,1,red&sky=jupiter', // invalid sky
    '#build?s=tree-house-cafe&g=%E0%A4%A', // malformed percent encoding
    '#build?s=tree-house-cafe&g=' + 'box,0,1,1,0.2,0.2,0.2,red;'.repeat(BUILD_LIMITS.maxParts + 2), // too many parts
    '#build?s=tree-house-cafe&g=' + 'sign,0,2,1,1,0.4,navy,cream,HI;'.repeat(BUILD_LIMITS.maxSigns + 1), // too many signs
    '#build?s=tree-house-cafe&g=' + 'box,0,1,1,0.2,0.2,0.2,red;'.repeat(250), // oversized hash
  ];

  for (const bad of badHashes) {
    const parsed = parseStorefrontBuildHash(bad);
    assert.equal(parsed.ok, false, `expected malformed hash to fail: ${bad.slice(0, 90)}`);
    assert.equal(parsed.matched, true, `expected malformed #build hash to be matched: ${bad.slice(0, 90)}`);
    assert.ok(parsed.reason.length > 0);
  }

  // Non-build hashes should report matched: false so normal routing handles them untouched.
  for (const other of ['', '#harbour', '#tree-house-cafe', '#spot?x=0&y=1&z=2', '#view?x=0&y=1&z=2']) {
    const parsed = parseStorefrontBuildHash(other);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.matched, false);
  }
});

test('index.html keeps design previews and corrections without a chat launcher while preserving all existing spot and view share elements', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const id of [
    'build-error',
    'build-error-text',
    'build-error-dismiss',
    'build-card',
    'build-title',
    'build-subtitle',
    'build-dismiss',
    'build-submit',
    'build-submit-dialog',
    'build-submit-consent',
    'review-send',
    'spot-correct',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html must include #${id}`);
  }
  // Links made in a chat still open. The map no longer launches one.
  assert.doesNotMatch(html, /data-open-chat|chat-app|ChatGPT|chatgpt\.com|claude\.ai|grok\.com/);
});

test('review links keep sign lettering, title punctuation and exact part positions', () => {
  const original = parseStorefrontBuildHash(
    '#build?s=tree-house-cafe&t=Caf%C3%A9+%26+Garden&g=sign,0,2.123,1,2,0.5,navy,cream,TEA+%26+CAKE',
  );
  assert.equal(original.ok, true);
  const linked = parseStorefrontBuildHash(encodeStorefrontBuildHash(original.build));
  assert.deepEqual(linked, original);
});

test('review requires consent, validates designs and strips unrelated pin data', () => {
  const input={fragment:'#spot?x=1&y=2&z=3&r=40&a=0&t=0.3&px=1&py=1&pz=3&extra=private',note:'Move the truck',consent:true};
  assert.equal(submission(input)?.kind,'correction');
  assert.ok(!submission(input).url.includes('private'));
  for(const change of [{consent:false},{note:''},{note:'a'.repeat(501)},{photo:'unexpected'},{fragment:'#world?bad'},{fragment:'https://example.org'}]) assert.equal(submission({...input,...change}),null);
  const design={...input,fragment:'#world?v=1&k=place&x=1&z=2&g=box,0,1,0,1,1,1,cedar'};
  assert.equal(submission(design)?.kind,'design');
  assert.doesNotMatch(readFileSync(new URL('./index.html',import.meta.url),'utf8'),/build-mailto|Open email draft/);
});
