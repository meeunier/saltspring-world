import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directory, slug } from './businesses.ts';
import { shops, local } from './downtown/layout.ts';
import { shopStops } from './downtown/stops.ts';

const stops = shopStops(() => 5);
const shop = (key) => shops.find((s) => s.key === key);

test('each shop has a distinct route, directory listing and selectable volume', () => {
  const routes = stops.map((s) => s.hash ?? s.key);
  assert.equal(new Set(routes).size, routes.length);
  assert.equal(stops.filter((s) => !s.hash).length, shops.length);
  assert.equal(new Set(shops.map((s) => [s.x, s.z].join(','))).size, shops.length);
  for (const { key, entry } of shops) {
    assert.deepEqual(
      directory.filter((d) => slug(d.entry.name) === key).map((d) => d.entry),
      [entry],
    );
    const stop = stops.find((s) => !s.hash && s.key === key);
    assert.equal(stop.name, entry.name);
    assert.equal(stop.hit.length, 6);
    assert.ok(stop.hit.slice(3).every((v) => v > 0));
  }
});

test('the Purvis entrance, flower terrace and Ganges Centre face the right sides of the street', () => {
  const market = shop('thrifty-foods').f;
  const entrance = local(market, -11, 4.6);
  const terrace = local(market, -23, -20);
  const centre = shop('canada-post').f;
  assert.ok(entrance.x > terrace.x && entrance.z < terrace.z);
  assert.ok(terrace.z < centre.z && local(centre, 0, 5).z < centre.z);
  assert.ok(shop('old-salty').x > entrance.x);
  assert.equal(shop('old-salty').f, shop('mouats-clothing-co').f);
  assert.notEqual(shop('old-salty').f, shop('mouats-home-hardware').f);
  assert.equal(shop('old-salty').entry.address, '102 — 110 Purvis Ln');
  assert.equal(shop('the-little-coffee-can').entry.address, shop('the-shop-on-jackson').entry.address);
});

test('Lower Ganges shops run south to north and the Grace Point ground floor follows the directory', () => {
  const row = [
    'tj-beans',
    'natureworks',
    'sothebys-realty',
    'ganges-yoga-studio',
    'folk-stock-and-trade',
  ].map(shop);
  for (const [i, s] of row.entries()) if (i) assert.ok(row[i - 1].z > s.z);
  const main = directory.filter(
    ({ site, entry }) => site.name === 'Grace Point Square' && /^[123]1\d\d/.test(entry.address),
  );
  assert.equal(main.length, 15);
  for (const { entry } of main) assert.equal(shop(slug(entry.name)).f.style, 'square');
});

test('Mouat’s forecourt, boardwalk and Harbour Building have separate views of existing shops', () => {
  for (const [hash, key] of [
    ['mouats', 'mouats-home-hardware'],
    ['mouats-boardwalk', 'dragonfly-art-supplies'],
    ['harbour-building', 'mouats-clothing-co'],
  ]) {
    assert.equal(stops.find((s) => s.hash === hash)?.key, key);
    assert.equal(stops.filter((s) => !s.hash && s.key === key).length, 1);
  }
  const door = shop('dragonfly-art-supplies');
  assert.ok(Math.hypot(door.x - 129.5, door.z - 437.8) < 1);
  assert.ok(shop('old-salty').x > shop('mouats-clothing-co').x);
});
