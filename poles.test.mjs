import test from 'node:test';
import assert from 'node:assert/strict';
import data from './ganges-osm.json' with { type: 'json' };
import { estateRoads } from './hastings/drive.ts';
import { crossings, drives, network, projection } from './roads/network.ts';
import * as T from 'three';
import { polePlaces, utilityPoles } from './street/poles.ts';

test('Power poles line the main roads clear of streets, drives and solids, with lights over the lane', () => {
  const routes = [...estateRoads(data.roads), ...drives];
  const streets = network(routes, crossings);
  // Block one side of the busiest stretch, so some poles have to cross the road.
  const first = polePlaces(routes, streets, () => 10).flat(), blocked = first.filter((_, i) => i % 3 === 0);
  const solid = (x, z) => blocked.some((p) => Math.hypot(p.x - x, p.z - z) < 30 && p.side > 0);
  const obstacles = { resolvePedestrian: (x, z) => ({ x, z, collided: solid(x, z) }) };
  const runs = polePlaces(routes, streets, () => 10, obstacles), poles = runs.flat();
  const wires = utilityPoles(new T.Group(), { post() {}, box() {} }, runs).geometry.getAttribute('position');
  for (let i = 0; i < wires.count; i++) assert.ok(wires.getY(i) - 10 > 4.4, 'Wires clear a truck');
  assert.ok(first.length > 40 && poles.every((p) => !solid(p.x, p.z)));
  const edge = (x, z) => Math.min(...streets.lines.filter((s) => s[6] > 1).map((s) => projection(s, x, z)));
  for (const p of poles) {
    const reach = 1.95 * p.side;
    assert.ok(edge(p.x + Math.cos(p.yaw) * reach, p.z - Math.sin(p.yaw) * reach) < edge(p.x, p.z), 'The light faces the road');
  }
  assert.ok(poles.length > 20, poles.length + ' poles');
  assert.ok(poles.some((p) => p.side < 0), 'Some poles stand on the left');
  for (const { x, z } of poles)
    for (const s of streets.lines)
      if (s[6] !== 0) assert.ok(projection(s, x, z) >= 1.9, `Pole at ${x}, ${z}`);
});
