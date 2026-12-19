import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { createGaze, glance } from './about-sheep.ts';
import viteConfig, { rewritePath } from './vite.config.mjs';

const letter = readFileSync('about.html', 'utf8');

test('the map links to a standalone letter with routes back into the island', () => {
  const map = readFileSync('index.html', 'utf8');
  const header = map.match(/<header>([\s\S]*?)<\/header>/)[1];
  const help = map.match(/<ui-popover-content [^>]*id="help-panel">([\s\S]*?)<\/ui-popover-content>/)[1];
  assert.match(header, /<h1>Salt Spring World<\/h1>/);
  assert.doesNotMatch(header, /href="\/about"/);
  assert.match(help, /<a [^>]*href="\/about">About this project/);
  assert.equal(map.match(/href="\/about"/g)?.length, 1);
  assert.match(letter, /<h1>Hello fellow islanders!<\/h1>/);
  assert.match(letter, /<h2 id="join">Want to help make the island\?<\/h2>/);
  for (const target of ['/', '/#hastings-sheep', '/contributors', 'mailto:a@meunier.co']) {
    assert.ok(letter.includes('href="' + target + '"'), target);
  }
  assert.ok(letter.includes('href="https://github.com/meeunier/saltspring-world"'));
  assert.equal(letter.includes('/#grand-banks-42'), false);
  assert.equal(letter.includes('grand-banks.webp'), false);
  assert.equal(existsSync('grand-banks.webp'), false);
  assert.ok(letter.includes('Personally, I could spend years geeking out on the boats.'));
  assert.match(letter, /src="\/meadow-sheep\.webp".* alt="Find the sheep at Hastings House"/);
  assert.match(letter, /<script type="module" src="\/about-sheep\.ts"><\/script>/);
});

test('Vite and production serve /about without rewriting its assets', () => {
  for (const route of ['/about', '/about/']) {
    assert.equal(rewritePath(route), '/about.html');
    assert.equal(rewritePath(route + '?from=map#join'), '/about.html?from=map#join');
    assert.ok(readFileSync('public/_redirects', 'utf8').includes(route + ' /about.html 200'));
  }
  assert.equal(rewritePath('/about.jpg'), '/about.jpg');
  assert.equal(rewritePath('/about.css'), '/about.css');
  assert.equal(rewritePath('/about-sheep.ts'), '/about-sheep.ts');
  assert.match(viteConfig.build.rolldownOptions.input.about, /about\.html$/);
});

test('the shared letter has a dedicated sunset image', async () => {
  assert.ok(letter.includes('rel="canonical" href="https://saltspring.world/about"'));
  for (const name of ['og:image', 'twitter:image']) {
    assert.ok(letter.includes('"' + name + '" content="https://saltspring.world/about.jpg"'));
  }
  const { width, height, format } = await sharp('public/about.jpg').metadata();
  assert.deepEqual([width, height, format], [1200, 630, 'jpeg']);
});

test('the sheep has a static fallback and a single resting pose', async () => {
  const still = await sharp('meadow-sheep.webp').metadata();
  assert.equal(still.width, still.height);
  const model = readFileSync('meadow-sheep.glb');
  const gltf = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)).toString());
  assert.deepEqual(gltf.animations.map(a => a.name).sort(), ['idle']);
  for (const name of ['neck', 'neck1', 'head']) assert.ok(gltf.nodes.some(n => n.name === name));
});

test('the sheep ignores small movements and limits the angle of a glance', () => {
  assert.deepEqual(glance(24, -18, 160), { yaw: 0, pitch: 0 });
  const left = glance(-600, -500, 160);
  const right = glance(600, 500, 160);
  assert.ok(right.yaw > 0.55 && right.yaw < 0.78);
  assert.ok(right.pitch > 0.25 && right.pitch < 0.32);
  assert.deepEqual(left, { yaw: -right.yaw, pitch: -right.pitch });
});

test('the sheep looks left at rest and keeps turning across the letter', () => {
  const start = createGaze()(glance(0, 0, 160), 0);
  assert.ok(start.yaw < 0);
  // At desktop size the text starts 128px to the right of the face and spans 640px.
  const [near, middle, far] = [128, 448, 768].map(x => glance(x, 0, 160).yaw);
  assert.ok(near > 0 && middle - near > 0.25 && far - middle > 0.15);
});

test('the head takes about half a second to turn halfway, then comes to rest', () => {
  const target = glance(500, -240, 160);
  for (const fps of [30, 60, 120]) {
    const follow = createGaze();
    const start = follow(target, 0);
    let head;
    for (let i = 0; i < fps * 3; i++) {
      head = follow(target, 1 / fps);
      const progress = (head.yaw - start.yaw) / (target.yaw - start.yaw);
      if (i === fps / 10 - 1) assert.ok(progress > 0 && progress < 0.09);
      if (i === fps / 2 - 1) assert.ok(progress > 0.5 && progress < 0.65);
    }
    assert.equal(head, target);
  }
});

test('a quick pass and return barely moves the head', () => {
  const follow = createGaze();
  const target = glance(800, 0, 160);
  const rest = follow(target, 0);
  for (let i = 0; i < 180; i++) {
    const head = follow(i < 6 ? target : rest, 1 / 60);
    assert.ok(head.yaw - rest.yaw < (target.yaw - rest.yaw) * 0.15);
  }
});
