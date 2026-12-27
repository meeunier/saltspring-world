import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { islandTerrain } from './island/land.ts';
import { elevation } from './elevation.ts';
import { decodeGrid } from './terrain/grid.ts';
import { chainage, corridor, Cover } from './road/corridor.ts';
import { nearRoad, roadStops, sites } from './road/places.ts';
import { crossing } from './ride/journey.ts';
import { east, south } from './island/navigation.ts';

const file = (path) => readFileSync(new URL(path, import.meta.url));
const bytes = Uint8Array.from(gunzipSync(file('./road/corridor.bin'))).buffer;
const ganges = decodeGrid(Uint8Array.from(file('./terrain.bin')).buffer);
const unzip = (path) => Uint8Array.from(gunzipSync(file(path))).buffer;
const island = islandTerrain({ bytes: unzip('./island/relief.bin'), detail: unzip('./island/corridor.bin') }, elevation(ganges.axis, ganges.heights, 'mesh'));
const land = corridor(bytes, island.ground, ganges, island);
const line = chainage(land.header.line);

test('the road is continuous and gentle from one village to the other', () => {
  assert.ok(line.length > 13_000 && line.length < 13_200, String(line.length));
  assert.ok(Math.hypot(land.header.line[0][0] + 172, land.header.line[0][1] - 890) < 200);
  // Ganges's own ground takes over before this point.
  for (const right of [-2.1, 2.1]) {
    let last;
    for (let s = 350; s < line.length; s++) {
      const p = line.pose(s, right), y = land.height(p.x, p.z);
      assert.ok(Number.isFinite(y), 'no ground at ' + s);
      assert.ok(y > 1, 'under water at ' + s);
      assert.ok(last === undefined || Math.abs(y - last) < 0.2, `a step of ${y - last} m at ${s}`);
      last = y;
    }
  }
});

test('a pose on the road finds its own distance and side', () => {
  for (const s of [400, 5210, 12_100]) for (const right of [-3, 3]) {
    const p = line.pose(s, right), near = line.nearest(p.x, p.z);
    assert.ok(Math.abs(near.s - s) < 1 && Math.abs(near.right - right) < 0.2);
  }
});

test('trees keep off the road', () => {
  let trees = 0;
  for (const stand of land.stands.values()) trees += stand.length;
  assert.ok(trees > 20_000);
  for (let s = 350; s < line.length; s += 40) {
    const p = line.pose(s);
    for (const t of land.stands.get(Math.floor(p.x / 160) + ',' + Math.floor(p.z / 160)) ?? [])
      assert.ok(Math.hypot(t.x - p.x, t.z - p.z) > 4, 'a tree on the road at ' + s);
  }
});

test('each landmark stands beside the road, on dry measured ground, and has a stop', () => {
  assert.equal(new Set(roadStops.map((s) => s.key)).size, roadStops.length);
  for (const site of Object.values(sites)) {
    const [x, z] = site.at;
    assert.ok(roadStops.some((s) => s.key === site.key && s.name === site.name));
    assert.ok(line.nearest(x, z).distance < 80, site.name);
    assert.ok(line.nearest(x, z).distance > 5, site.name);
    assert.ok(nearRoad(x, z));
    assert.ok(Math.abs(land.height(x, z) - site.ground) < 2.5, site.name + ' ' + land.height(x, z));
  }
  assert.ok(Object.values(Cover).includes(land.cover(...sites.hall.at)));
  assert.ok(!nearRoad(0, 0) && !nearRoad(east, south));
  // The harbour view and the middle of town, at the reach Ride uses.
  assert.ok(!nearRoad(87, 388, 700) && !nearRoad(48, 453.6, 700));
});

test('riders change ground once at each village', () => {
  for (const back of [false, true]) {
    const visits = [];
    let town = back ? 'fulford' : 'ganges';
    // The Fulford model continues the road beyond the end of the survey.
    const path = [];
    for (let s = 0; s < line.length; s += 0.5) path.push(line.pose(s));
    for (let x = path.at(-1).x; x < east - 180; x += 0.5) path.push({ x, z: south - 115 });
    if (back) path.reverse();
    for (const p of path) {
      const next = crossing(town, p);
      if (next !== town) visits.push((town = next));
    }
    assert.deepEqual(visits, back ? ['road', 'ganges'] : ['road', 'fulford']);
  }
});
