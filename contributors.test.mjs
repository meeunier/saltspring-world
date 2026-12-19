import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import viteConfig, { rewritePath } from './vite.config.mjs';

const APPROVED_CORRECTION_QUOTE =
  "If something we've included concerns you, let me know. I'll review it and work with you to correct, simplify or remove it from the map.";

test('the map keeps the contributors link inside Credits', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const footer = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? '';
  const about = html.match(/<section\b[^>]*id="about"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';

  assert.match(footer, /<button[^>]*popovertarget="about"/);
  assert.doesNotMatch(footer, /href="\/contributors"/);
  assert.match(about, /href="https:\/\/www\.openstreetmap\.org\/copyright"/);
  assert.match(about, /href="\/contributors"/);
  assert.ok(about.includes('href="https://github.com/meeunier/saltspring-world/blob/main/ASSETS.md"'));
});

test('dev, preview and production routing wire /contributors and preserve /tour', () => {
  assert.equal(rewritePath('/contributors'), '/contributors.html');
  assert.equal(rewritePath('/contributors/'), '/contributors.html');
  assert.equal(rewritePath('/contributors?from=map'), '/contributors.html?from=map');
  assert.equal(rewritePath('/contributors#contact'), '/contributors.html#contact');
  assert.equal(rewritePath('/contributors.html'), '/contributors.html');
  assert.equal(rewritePath('/tour'), '/index.html');
  assert.equal(rewritePath('/tour/'), '/index.html');
  assert.equal(rewritePath('/tour.html#harbour'), '/index.html#harbour');

  const inputs = viteConfig.build?.rolldownOptions?.input ?? {};
  assert.match(String(inputs.main), /index\.html$/);
  assert.match(String(inputs.contributors), /contributors\.html$/);

  const redirects = readFileSync(new URL('./public/_redirects', import.meta.url), 'utf8');
  assert.match(redirects, /^\/contributors \/contributors\.html 200$/m);
  assert.match(redirects, /^\/contributors\/ \/contributors\.html 200$/m);
  assert.match(redirects, /^\/tour \/index\.html 200$/m);
});

test('contributors can contact Antoine, request corrections and visit credited places', () => {
  const html = readFileSync(new URL('./contributors.html', import.meta.url), 'utf8');
  assert.match(html, /Antoine Meunier/);
  assert.match(html, /href="mailto:a@meunier\.co">a@meunier\.co/);
  assert.ok(html.includes(APPROVED_CORRECTION_QUOTE));
  assert.match(html, /href="\/#mouats-boardwalk"/);
  assert.match(html, /href="\/"/);
});

test('Boat Catalog receives visible credit and links to the four Catalina views', () => {
  const map = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const page = readFileSync(new URL('./contributors.html', import.meta.url), 'utf8');
  const credit = page.match(/<article id="boat-catalog">([\s\S]*?)<\/article>/)?.[1] ?? '';
  for (const markup of [map, credit]) assert.ok(markup.includes('href="https://catalog.boats/"'));
  for (const size of [22, 25, 27, 30]) assert.ok(credit.includes('href="/#catalina-' + size + '"'));
});
