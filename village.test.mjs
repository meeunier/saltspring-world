import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fronts, insideFront, local } from './downtown/layout.ts';
import { inStall, layParking, parkedCars, stalls, surfaces, within } from './downtown/parking.ts';
import { estateRoads } from './hastings/drive.ts';
import { crossings, drives, network, projection } from './roads/network.ts';

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const town = read('./ganges-osm.json'), survey = read('./ganges-survey.json');
layParking(read('./ganges-parking.json'));
const streets = network([...estateRoads(town.roads), ...drives], crossings);
const outlines = [...town.buildings.map((b) => b.rings[0]), ...survey.extra.map((e) => e.ring)];
const nearby = outlines.map((ring) => {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  return { ring, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
});
const indoors = (x, z) =>
  nearby.some((b) => x > b.west && x < b.east && z > b.north && z < b.south && within(b.ring, x, z));
const lane = (x, z) =>
  Math.min(Infinity, ...streets.nearby(x, z).filter((s) => s[6] > 1).map((s) => projection(s, x, z)));
const trees = [];
for (let i = 0; i < survey.trees.length; i += 5) {
  const [x, z, height, radius, conifer] = survey.trees.slice(i, i + 5);
  trees.push({ x: x / 10, z: z / 10, height: height / 10, radius: radius / 10, conifer });
}

test('measured trees stand beside the streets and outside the buildings', () => {
  assert.ok(trees.length > 4000);
  const village = trees.filter(({ x, z }) => x > -330 && x < 240 && z > 90 && z < 760);
  assert.ok(village.length > 900, String(village.length));
  for (const { x, z, height, radius } of trees) {
    assert.ok(height > 1.8 && height <= 60 && radius > 0.5 && radius < 16, JSON.stringify({ x, z, height, radius }));
    assert.ok(!indoors(x, z), `tree in a building at ${x}, ${z}`);
  }
  // Purvis Lane once had a tree in the middle of it.
  assert.ok(!trees.some(({ x, z }) => Math.hypot(x - 22, z - 457) < 4));
  // The renderer drops the few that lean over a curb. Keep them few.
  const leaning = village.filter(({ x, z }) => lane(x, z) < 0.6);
  assert.ok(leaning.length < village.length * 0.05, String(leaning.length));
});

test('each measured roof belongs to the building in the same position', () => {
  assert.equal(survey.buildings.length, town.buildings.length);
  const shapes = new Set(['flat', 'gable', 'hip', 'shed']);
  survey.buildings.forEach(({ at, parts }, i) => {
    const ring = town.buildings[i].rings[0].slice(0, -1);
    const middle = [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);
    assert.ok(Math.hypot(at[0] - middle[0], at[1] - middle[1]) < 0.2, String(i));
    assert.ok(parts.length > 0, String(i));
    for (const [, , , length, width, shape, eave, ridge] of parts) {
      assert.ok(shapes.has(shape) && length > 1 && width > 1, String(i));
      // A shed roof can fall either way across the block.
      const low = shape === 'shed' ? Math.min(eave, ridge) : eave, high = Math.max(eave, ridge);
      assert.ok(low >= 1.5 && high < 22 && (shape === 'shed' || ridge >= eave), `${i}: ${eave} to ${ridge}`);
    }
  });
  assert.match(survey.attribution, /Open Government Licence - British Columbia/);
  assert.match(survey.attribution, /OpenStreetMap/);
});

test('parking stalls are paved, clear of walls and big enough for a car', () => {
  assert.ok(stalls.length > 500);
  const paved = [...town.parking, ...surfaces.map(([, outline]) => outline)];
  let loose = 0;
  for (const { corners, x, z, kind } of stalls) {
    const [a, b, c, d] = corners;
    const area = Math.abs((c[0] - a[0]) * (d[1] - b[1]) - (c[1] - a[1]) * (d[0] - b[0])) / 2;
    assert.ok(area > 9 && area < 24, `${x}, ${z}: ${area}`);
    if (!indoors(x, z)) continue;
    assert.fail(`${kind} stall in a building at ${x}, ${z}`);
  }
  for (const { x, z } of stalls) if (!paved.some((area) => within(area, x, z))) loose++;
  assert.ok(loose < stalls.length * 0.2, String(loose));
});

test('every parked car is in a stall, out of the traffic lanes and shops', () => {
  const cars = parkedCars(streets);
  assert.ok(cars.length > 180 && cars.length < 420, String(cars.length));
  assert.equal(new Set(cars.map(({ x, z }) => x + ',' + z)).size, cars.length);
  for (const { x, z } of cars) {
    assert.ok(inStall(x, z, 0), `${x}, ${z}`);
    assert.ok(lane(x, z) > 0.4, `car in the street at ${x}, ${z}: ${lane(x, z)}`);
    assert.ok(!insideFront(x, z, 0.5), `car in a shop at ${x}, ${z}`);
  }
});

test('storefronts hang on the buildings that house them', () => {
  // Trailers, the café deck and the boardwalk have no outline to match.
  const free = new Set(['the-little-coffee-can', 'pvs-patate', 'tree-house-cafe', 'k-b-kitchen']);
  for (const f of fronts) {
    if (free.has(f.keys[0])) continue;
    const behind = local(f, 0, -2);
    assert.ok(indoors(behind.x, behind.z), `${f.name} has no building behind it`);
    const street = local(f, 0, 5);
    assert.ok(!indoors(street.x, street.z), `${f.name} faces into a building`);
  }
});
