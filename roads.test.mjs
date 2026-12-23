import test from 'node:test';
import { readFileSync } from 'node:fs';
import { decodeGrid } from './terrain/grid.ts';
import { elevation } from './elevation.ts';
import { gradeEstate } from './hastings/layout.ts';
import { court, estateRoads, fork, pastureFence, receptionDrive } from './hastings/drive.ts';
import assert from 'node:assert/strict';
import data from './ganges-osm.json' with { type: 'json' };
import { crossings, drives, network, projection, segments } from './roads/network.ts';
import { roadGrid, roadShader, roadTexture, split } from './roads/surface.ts';
import { herefordParking } from './downtown/lower-ganges.ts';

const routes = [...estateRoads(data.roads), ...drives];
const roads = network(routes, crossings);

test('Every mapped vehicle route and hand-built drive has pavement, paths stay separate', () => {
  for (const road of routes)
    assert.equal(
      segments([road]).some((s) => s[6] > 0),
      road.kind !== 'path',
      JSON.stringify(road.path[0]),
    );
});

test('The terrain lookup includes both edges of every road along its length', () => {
  const texture = roadTexture(roads);
  const pixels = texture.image.data;
  for (const s of roads.lines) {
    const [x, z, u, v, a, b, kind] = s;
    if (kind <= 0) continue;
    const length = Math.hypot(u - x, v - z);
    assert.ok(length > 0 && a > 0 && b > 0);
    const steps = Math.ceil(length / 3);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      for (const side of [-1, 0, 1]) {
        const d = (side * (a + (b - a) * t + 1)) / length;
        assert.ok(roads.nearby(x + t * (u - x) - d * (v - z), z + t * (v - z) + d * (u - x)).includes(s));
      }
    }
  }
  roads.cells.forEach((cell, i) => {
    const offset = pixels[4 * i];
    assert.equal(pixels[4 * i + 1], cell.length);
    cell.forEach((span, j) =>
      span.forEach((v, k) => assert.equal(pixels[4 * offset + 8 * j + k], Math.fround(v))),
    );
  });
  texture.dispose();
});

// Follows the lookup in the ground shader, over whichever spans it is given.
function paint(spans, x, z) {
  const r = { edge: 100, kind: 0, paved: 100, junction: 100, axis: 100, crossing: 100 };
  for (const s of spans) {
    const [ax, az, bx, bz, from, to, kind, offset] = s;
    const px = x - ax, pz = z - az;
    if (kind === 0) {
      r.junction = Math.min(r.junction, Math.hypot(px, pz) - from);
      continue;
    }
    const dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz)));
    const ox = px - t * dx, oz = pz - t * dz, away = Math.hypot(ox, oz);
    if (kind < 0) {
      r.crossing = Math.min(r.crossing, away - from);
      r.junction = Math.min(r.junction, away - from - 0.65);
      continue;
    }
    const d = away - (from + (to - from) * t);
    if (kind > 1) r.paved = Math.min(r.paved, d);
    if (d < r.edge) Object.assign(r, { edge: d, kind });
    if (kind === 3) {
      const l = Math.hypot(dx, dz), shift = offset * (1 - t);
      r.axis = Math.min(r.axis, Math.hypot(ox + (dz / l) * shift, oz - (dx / l) * shift));
    }
  }
  return r;
}

test('The short span lists paint the same streets as the full ones', () => {
  const { roadIndex, roadSpans, longest } = roadGrid(roads);
  const index = roadIndex.image.data, data = roadSpans.image.data;
  const { cells, left, top, width } = roads;
  let seed = 7, checked = 0, most = 0;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const near = (a, b, limit, what) => {
    if (Math.min(a, b) < limit) assert.ok(Math.abs(a - b) < 1e-3, `${what} ${a} ${b}`);
  };
  cells.forEach((cell, n) => {
    if (!cell.length) return assert.equal(index[n], 0);
    for (let k = 0; k < 24; k++) {
      const u = random(), v = random();
      const x = (left + (n % width) + u) * 12, z = (top + Math.floor(n / width) + v) * 12;
      const entry = index[index[n] + Math.floor(v * split) * split + Math.floor(u * split)];
      const count = entry & 255, start = (entry >>> 8) * 8;
      most = Math.max(most, count);
      const kept = Array.from({ length: count }, (_, i) => [...data.subarray(start + i * 8, start + i * 8 + 8)]);
      const all = paint(cell, x, z), few = paint(kept, x, z);
      near(all.edge, few.edge, 2.5, 'edge');
      if (all.edge > 2.5) continue;
      checked++;
      // Two roads that meet share an edge, where either surface may win.
      const tie = cell.some((s) => s[6] > 0 && s[6] !== all.kind && paint([s], x, z).edge - all.edge < 1e-3);
      if (!tie) assert.equal(few.kind, all.kind);
      if (all.kind === 1 && all.paved - all.edge < 1.7) near(all.paved, few.paved, 100, 'street beside a lane');
      near(all.junction, few.junction, 0.45, 'junction');
      near(all.crossing, few.crossing, 0.6, 'crossing');
      if (all.edge < 0) near(all.axis, few.axis, 1.2, 'centre line');
    }
  });
  assert.ok(checked > 10_000);
  assert.ok(most <= longest && longest < 256);
  assert.match(roadShader(roads, longest), new RegExp(`i<${longest};`));
  roadIndex.dispose();
  roadSpans.dispose();
});

test('One Hastings gate splits into the uphill spur and the fenced drive to reception', () => {
  const gate = routes.filter(r => r.kind === 'service' && r.path[0][0] === -128.9 && r.path[0][1] === -342.3);
  assert.equal(gate.length, 1);
  assert.ok(gate[0].path.includes(fork));
  assert.deepEqual(gate[0].path.at(-1), [-56.5, -244.6]);
  assert.ok(routes.some(r => r.kind === 'service' && r.path === receptionDrive));
  assert.deepEqual(receptionDrive[0], fork);
  assert.ok(receptionDrive.includes(court));
  assert.deepEqual(receptionDrive.at(-1), [-32, -225]);
  const clearance = (x, z) => Math.min(...roads.nearby(x, z).filter(s => s[6] > 0).map(s => projection(s, x, z)));
  // Sample the annotated bend and the return into the upper parking area.
  for (const [x, z] of [[-86, -319], [-53, -311], [-26, -297], [-6, -275], [-14, -251], [-31, -226]])
    assert.ok(clearance(x, z) < 0, `Missing pavement at ${x}, ${z}`);
  for (let i = 1; i < pastureFence.length; i++) {
    const [x, z] = pastureFence[i - 1], [u, v] = pastureFence[i];
    const steps = Math.ceil(Math.hypot(u - x, v - z));
    for (let j = 0; j <= steps; j++)
      assert.ok(clearance(x + (u - x) * j / steps, z + (v - z) * j / steps) > 0.75);
  }
});

test('Hastings lanes cross the terrain ridge without sudden steps in the rendered mesh', () => {
  const { axis, heights, n } = decodeGrid(readFileSync(new URL('./terrain.bin', import.meta.url)).buffer);
  for (let j = 0; j < n; j++) {
    if (axis[j] < -350 || axis[j] > -215) continue;
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      heights[k] = Math.round(gradeEstate(axis[i], axis[j], heights[k] / 10) * 10);
    }
  }
  const ground = elevation(axis, heights, 'mesh');
  const lanes = routes.filter(r => r.path.includes(fork));
  assert.equal(lanes.length, 2);
  for (const [x, z, u, v, , , kind] of segments(lanes)) {
    if (kind <= 0) continue;
    const length = Math.hypot(u - x, v - z), steps = Math.ceil(length);
    let previous = ground(x, z);
    for (let j = 1; j <= steps; j++) {
      const h = ground(x + (u - x) * j / steps, z + (v - z) * j / steps);
      assert.ok(Math.abs(h - previous) < 0.17 * length / steps, `Abrupt grade near ${x}, ${z}`);
      previous = h;
    }
  }
});

test('The middle of each zebra crossing lies on a street', () => {
  for (const [x, z, u, v] of crossings)
    for (const t of [0.25, 0.5, 0.75]) {
      const a = x + t * (u - x),
        b = z + t * (v - z);
      assert.ok(
        roads.nearby(a, b).some((s) => s[6] > 1 && projection(s, a, b) < 0),
        [x, z].join(','),
      );
    }
});

test('Hereford vehicles face into the diagonal stalls in the westbound direction', () => {
  const lines = [],
    cars = [];
  herefordParking({ add: (...args) => cars.push(args) }, 4, (...args) => lines.push(args));
  assert.equal(cars.length, 3);
  for (const [, x, , z, , , , , yaw] of cars) {
    const i = lines.findIndex(
      ([a, b, c, d], i) =>
        i + 1 < lines.length &&
        Math.abs(x - (c + lines[i + 1][0]) / 2) < 1e-6 &&
        Math.abs(z - (b + d) / 2) < 1e-6,
    );
    assert.ok(i >= 0);
    const [a, b, c, d] = lines[i];
    assert.ok(c < a && d > b);
    assert.ok(Math.abs(Math.atan2(b - d, c - a) - yaw) < 1e-6);
  }
});

import { shops, local } from './downtown/layout.ts';

test('Whiskers clears the Hereford sidewalk and the corner planting bed', () => {
  const { f } = shops.find(({ key }) => key === 'whiskers-pet-store');
  // Include the shop apron and its overhang along Hereford.
  for (const depth of [2.35, 0, -f.depth]) {
    const corner = local(f, f.width / 2, depth);
    assert.ok(corner.z - 0.22 >= 465.7 && corner.x <= -38, JSON.stringify(corner));
  }
});

import * as T from 'three';
import { Obstacles } from './obstacles.ts';
import { sidewalks } from './roads/sidewalks.ts';
import { walkGroundHeight } from './walk/bounds.ts';

test('Walk follows the raised sidewalk along Purvis Lane and returns to the road', () => {
  const scene = new T.Scene();
  const ground = () => 4.1;
  sidewalks(scene, roads, ground);
  const obstacles = new Obstacles();
  obstacles.collect(scene);
  assert.ok(Math.abs(walkGroundHeight(25, 448.5, ground, obstacles) - 4.25) < 0.001);
  assert.equal(walkGroundHeight(25, 453, ground, obstacles), ground());
});
