import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';

test('the initial HTML shares the full-size harbour image without JavaScript', async () => {
  const html = readFileSync('index.html', 'utf8').split('</head>')[0];
  const tags = Object.fromEntries(
    Array.from(html.matchAll(/<meta\s+(?:name|property)="([^"]+)"\s+content="([^"]+)"/g), m => [m[1], m[2]]),
  );
  assert.equal(tags['og:url'], 'https://saltspring.world/');
  assert.equal(tags['og:type'], 'website');
  assert.ok(tags['og:title'] && tags['og:description'] && tags['og:image:alt']);
  assert.equal(tags['twitter:card'], 'summary_large_image');
  assert.equal(tags['twitter:image'], tags['og:image']);
  const image = new URL(tags['og:image']);
  assert.equal(image.origin, 'https://saltspring.world');
  const { width, height, format } = await sharp('public' + image.pathname).metadata();
  assert.deepEqual([width, height, format], [1200, 630, 'jpeg']);
  assert.equal(tags['og:image:width'], String(width));
  assert.equal(tags['og:image:height'], String(height));
});
