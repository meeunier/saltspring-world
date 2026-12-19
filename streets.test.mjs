import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const town = JSON.parse(readFileSync(new URL('./ganges-osm.json', import.meta.url), 'utf8'));

test('the public town layer covers the west shore without a Mapbox session', () => {
  assert.ok(town.buildings.length >= 250);
  assert.ok(town.roads.length >= 180);
  assert.ok(town.parking.length >= 20);
  for (const [x, z] of [
    [-120, 220],
    [-93, 290],
    [-167, 121],
    [-210, -162],
  ]) {
    assert.ok(
      town.buildings.some(({ rings: [outer] }) => {
        const xs = outer.map((p) => p[0]),
          zs = outer.map((p) => p[1]);
        return Math.min(...xs) <= x && Math.max(...xs) >= x && Math.min(...zs) <= z && Math.max(...zs) >= z;
      }),
      'missing footprint near ' + x + ', ' + z,
    );
  }
  assert.ok(
    town.roads.some(
      ({ kind, path }) => kind === 'secondary' && path.some(([x, z]) => Math.hypot(x + 106.7, z - 172.5) < 5),
    ),
  );
});

test('footprints are closed and in the harbour grid', () => {
  for (const { rings, height } of town.buildings) {
    assert.ok(height > 0);
    for (const ring of rings) {
      assert.ok(ring.length >= 4);
      assert.deepEqual(ring[0], ring.at(-1));
      for (const [x, z] of ring) assert.ok(Math.abs(x) < 1200 && Math.abs(z) < 1000);
    }
  }
});
