import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hotelCourt, hotelFootprint } from './downtown/hotel-layout.ts';

test('only the mapped Harbour House outline is replaced and its approach stays clear', () => {
  const { buildings } = JSON.parse(readFileSync(new URL('./ganges-osm.json', import.meta.url), 'utf8'));
  const centre = (values) => (Math.min(...values) + Math.max(...values)) / 2;
  const matches = buildings.filter(({ rings: [ring] }) =>
    hotelFootprint(centre(ring.map(([x]) => x)), centre(ring.map(([, z]) => z))),
  );
  assert.equal(matches.length, 1);
  assert.ok(matches[0].rings[0].some(([x, z]) => x === -176.1 && z === -174.7));
  assert.ok(hotelCourt(-175, -155));
  assert.ok(hotelCourt(-161, -154));
  assert.ok(!hotelCourt(-114, -162));
  assert.ok(!hotelCourt(-228, -147));
});
