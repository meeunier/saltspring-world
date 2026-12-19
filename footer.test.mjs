import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Credits is the only footer control and keeps OpenStreetMap attribution accessible', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const footer = html.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? '';
  assert.match(footer, /<button[^>]*popovertarget="about"/);
  assert.equal(footer.match(/<(?:button|a)\b/g)?.length, 1);
  assert.match(footer, /Credits\s*<span id="map-credit">· © OpenStreetMap/);
  const credits = html.match(/<section popover id="about"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(credits, /href="https:\/\/www\.openstreetmap\.org\/copyright"/);
  assert.equal(html.match(/© OpenStreetMap contributors/g)?.length, 1);
});
