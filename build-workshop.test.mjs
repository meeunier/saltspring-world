import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deflateSync, inflateSync } from 'node:zlib';
import { rewritePath } from './vite.config.mjs';
import {
  MAX_FRAGMENT_LENGTH,
  MAX_SVG_BYTES,
  buildPreviewUrl,
  checkSvgSource,
  decodeOverlayFragment,
  encodeOverlayFragment,
  svgToImageDataUri,
} from './public/build/overlay.js';

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ANIMATED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 400">
  <defs><linearGradient id="g"><stop offset="0%" stop-color="#ffd166"/><stop offset="100%" stop-color="#f4a261"/></linearGradient></defs>
  <circle cx="180" cy="96" r="22" fill="url(#g)">
    <animateTransform attributeName="transform" type="scale" values="1;1.12;1" dur="2.4s" repeatCount="indefinite"/>
  </circle>
  <text x="180" y="42" text-anchor="middle" fill="#fff">George’s Morning</text>
</svg>`;

test('animated SVG roundtrips identically via compressed standalone preview URL', async () => {
  const encoded = await encodeOverlayFragment(ANIMATED_SVG);
  assert.equal(encoded.ok, true, encoded.error);
  assert.equal(encoded.encoding, 'z');
  assert.match(encoded.fragment, /^#p1\.z\.[A-Za-z0-9_-]+$/);

  const url = buildPreviewUrl('https://saltspring.world/build/', encoded.fragment);
  assert.equal(buildPreviewUrl('https://saltspring.world/build', encoded.fragment), url);
  const decoded = await decodeOverlayFragment(new URL(url).hash);
  assert.equal(decoded.ok, true, decoded.error);
  assert.equal(decoded.svg, ANIMATED_SVG);

  const uri = svgToImageDataUri(decoded.svg);
  assert.ok(uri.startsWith('data:image/svg+xml;base64,'));
  assert.equal(Buffer.from(uri.split(',')[1], 'base64').toString('utf8'), ANIMATED_SVG);
});

test('a changed byte in the compressed link fails the checksum', async () => {
  const { fragment } = await encodeOverlayFragment(ANIMATED_SVG);
  const bytes = Buffer.from(fragment.slice('#p1.z.'.length), 'base64url');
  assert.equal(inflateSync(bytes).toString(), ANIMATED_SVG);
  bytes[bytes.length - 1] ^= 1;
  const decoded = await decodeOverlayFragment('#p1.z.' + b64url(bytes));
  assert.equal(decoded.ok, false);
  assert.match(decoded.error, /damaged/);
});

test('tiny SVG preserves source and injects xmlns only in image data URI', async () => {
  const tiny = '<svg viewBox="0 0 360 400"><circle cx="180" cy="100" r="10" fill="gold"/></svg>';
  const encoded = await encodeOverlayFragment(tiny);
  assert.equal(encoded.ok, true, encoded.error);
  const decoded = await decodeOverlayFragment(encoded.fragment);
  assert.equal(decoded.ok, true, decoded.error);
  assert.equal(decoded.svg, tiny);
  assert.match(Buffer.from(svgToImageDataUri(decoded.svg).split(',')[1], 'base64').toString('utf8'), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox=/);
});

test('codec rejects invalid sources, oversized payloads, corrupt hashes, and zip bombs', async () => {
  for (const h of ['', '#', '#editor', '#stage']) assert.deepEqual(await decodeOverlayFragment(h), { ok: false, empty: true });
  for (const bad of ['  ', '<div>x</div>', '<!DOCTYPE svg><svg/>', '<?xml-stylesheet href="x"?><svg/>', `<svg><desc>${'a'.repeat(MAX_SVG_BYTES + 32)}</desc></svg>`]) {
    assert.equal(checkSvgSource(bad).ok, false, bad);
  }
  const bomb = deflateSync(Buffer.from(`<svg><desc>${'A'.repeat(MAX_SVG_BYTES * 4)}</desc></svg>`));
  assert.ok(bomb.length < 256);
  assert.equal((await decodeOverlayFragment(`#p1.z.${b64url(bomb)}`)).ok, false);
  assert.equal((await decodeOverlayFragment(`#p1.u.${'A'.repeat(MAX_FRAGMENT_LENGTH)}`)).ok, false);
  assert.equal((await decodeOverlayFragment('#p1.z.bad_data')).ok, false);
});

test('routing, static /build/ page, non-interception CSS, and safe-by-design invariants hold', () => {
  for (const p of ['/build', '/build/', '/build/#p1.z.a']) assert.ok(rewritePath(p).startsWith('/build/index.html'));
  assert.equal(rewritePath('/build/workshop.js'), '/build/workshop.js');
  const redirects = readFileSync(new URL('./public/_redirects', import.meta.url), 'utf8');
  assert.match(redirects, /^\/build \/build\/index\.html 200$/m);
  assert.match(redirects, /^\/build\/ \/build\/index\.html 200$/m);

  const html = readFileSync(new URL('./public/build/index.html', import.meta.url), 'utf8');
  for (const pat of [/http-equiv="Content-Security-Policy"[^>]*img-src 'self' data:/, /<iframe[^>]*src="\/#hastings-george"/, /<img[^>]*id="overlay-image"/, /<label[^>]*for="svg-input"/, /<textarea[^>]*id="svg-input"[^>]*><\/textarea>/, /<button[^>]*id="build-btn"[^>]*>Build preview<\/button>/, /<a[^>]*id="open-preview-link"[^>]*>Open preview<\/a>/, /<textarea[^>]*id="preview-url"[^>]*readonly/]) {
    assert.match(html, pat);
  }
  const css = readFileSync(new URL('./public/build/workshop.css', import.meta.url), 'utf8');
  assert.match(css, /\.stage-frame\s*\{[^}]*360px[^}]*aspect-ratio:\s*360\s*\/\s*400/s);
  assert.match(css, /\.overlay-image[^{]*\{[^}]*pointer-events:\s*none/s);

  const js = readFileSync(new URL('./public/build/workshop.js', import.meta.url), 'utf8');
  assert.match(js, /DOMParser/);
  for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'localStorage', 'sessionStorage']) {
    assert.equal(js.includes(bad), false, `workshop.js must not use ${bad}`);
  }
});
