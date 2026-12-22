import test from 'node:test';
import assert from 'node:assert/strict';
import data from './ganges-osm.json' with { type: 'json' };
import { estateRoads } from './hastings/drive.ts';
import { crossings, drives, network, projection } from './roads/network.ts';
import { polePlaces } from './street/poles.ts';

test('Power poles line the main roads without standing in a street, drive or lot', () => {
  const routes = [...estateRoads(data.roads), ...drives];
  const streets = network(routes, crossings);
  const poles = polePlaces(routes, streets, () => 10).flat();
  assert.ok(poles.length > 40, poles.length + ' poles');
  for (const { x, z } of poles)
    for (const s of streets.lines)
      if (s[6] !== 0) assert.ok(projection(s, x, z) >= 1.9, `Pole at ${x}, ${z}`);
});
