import * as T from 'three';
import { fishingBoat } from './boats/fishing-boat.ts';
import { readFileSync } from 'node:fs';
import { elevation } from './elevation.ts';
import { decodeGrid } from './terrain/grid.ts';
import { graceBerths, graceFloats, trawlerPose } from './boats/grace-point.ts';

import assert from 'node:assert/strict';
import test from 'node:test';
import { marinaBoats, docked } from './boats/berths.ts';
import { field } from './boats/field.ts';
import { tenders } from './boats/tenders.ts';
import { marinaFloats, rubRailWidth } from './boats/salt-spring.ts';
import { extents } from './boats/extents.ts';
import { ketch } from './boats/ketch.ts';
import { cruiser, cruiserYaw } from './boats/cruiser.ts';
import { pilothouse } from './boats/pilothouse.ts';
import { expedition } from './boats/expedition.ts';
import { sloop, sloopYaw } from './boats/sloop.ts';
import { motorYacht } from './boats/motor-yacht.ts';
import { yaw } from './boats/government-dock.ts';

// Plan-view separating axes. The models have asymmetric bow and stern fittings.
function headingOf(boat) {
  const model = new T.Group();
  boat.place(model);
  return model.rotation.y + (boat.fullFrame === 'stern+X' ? Math.PI / 2 : 0);
}

function box(name, { x, z }, angle, [bow, stern, halfBeam]) {
  const dx = Math.sin(angle), dz = Math.cos(angle);
  const shift = (bow - stern) / 2;
  return { name, x: x + shift * dx, z: z + shift * dz, axes: [[dx, dz, (bow + stern) / 2], [dz, -dx, halfBeam]] };
}
function gap(a, b) {
  const radius = (shape, x, z) => shape.axes.reduce((r, [u, v, size]) => r + size * Math.abs(x * u + z * v), 0);
  return Math.max(...[...a.axes, ...b.axes].map(([x, z]) =>
    Math.abs((a.x - b.x) * x + (a.z - b.z) * z) - radius(a, x, z) - radius(b, x, z)));
}

test('fitted hulls clear one another and Salt Spring Marina floats including rails', () => {
  const obstacles = marinaFloats.map(([[x, z], [u, v], width], i) =>
    box('float ' + i, { x, z }, Math.atan2(u - x, v - z), [Math.hypot(u - x, v - z), 0, (width + rubRailWidth) / 2]));
  obstacles.push(box('Ketch', ketch.berth, headingOf(ketch), [16.8, 15.56, 3.285]),
    box('Pilothouse', pilothouse.berth, headingOf(pilothouse), [8.75, 8.75, 2.75]),
    box(sloop.name, sloop.berth, sloopYaw, [8.3, 8.3, 2.25]),
    box('Motor yacht', motorYacht.berth, headingOf(motorYacht), [23.14, 23.14, 4.821]));
  const expeditionHull = box(expedition.name, expedition.berth, headingOf(expedition), [14.056, 15.61, 2.497]);
  for (const other of obstacles) assert.ok(gap(expeditionHull, other) > .59, other.name);
  obstacles.push(expeditionHull);
  // Extents include the bow roller, stern solar panels and fenders.
  const sailboat = box(cruiser.name, cruiser.berth, cruiserYaw, [7.626, 8.115, 2.316]);
  for (const other of obstacles) assert.ok(gap(sailboat, other) >= .55 - 1e-6, other.name);
  obstacles.push(sailboat);
  for (const boat of [...docked, ...field, ...tenders.map(t => t.site)]) {
    const hull = box(boat.key + ' at ' + boat.x, boat, boat.yaw, extents[boat.key]);
    for (const other of obstacles) {
      if (Math.hypot(hull.x - other.x, hull.z - other.z) > 120) continue;
      assert.ok(gap(hull, other) > 0, hull.name + ' overlaps ' + other.name);
    }
    obstacles.push(hull);
  }
});

test('Grace Point boats clear all fingers, floats and neighbouring hulls', () => {
  const obstacles = graceFloats.map(({a:[x,z], b:[u,v], width}, i) =>
    box('float ' + i, { x, z }, Math.atan2(u-x, v-z), [Math.hypot(u-x,v-z), 0, width/2 + .04]));
  const [x,z] = trawlerPose.position;
  const model = fishingBoat();
  const { min, max } = new T.Box3().setFromObject(model);
  assert.ok(min.y < 0 && max.y > 14 && Math.abs(max.z - min.z - 16.61) < .1);
  const grid = decodeGrid(Uint8Array.from(readFileSync(new URL('./terrain.bin', import.meta.url))).buffer);
  const ground = elevation(grid.axis, grid.heights, 'mesh');
  model.position.set(x, -2.65, z);
  model.rotation.y = trawlerPose.yaw;
  model.updateMatrixWorld();
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const vertices = mesh.geometry.attributes.position;
    const p = new T.Vector3();
    for (let i = 0; i < vertices.count; i++) {
      p.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
      assert.ok(p.y > ground(p.x, p.z));
    }
  });
  const boats = [box('Fishing boat', {x,z}, trawlerPose.yaw, [max.z,-min.z,Math.max(-min.x,max.x)]),
    ...graceBerths.map(([x,z,yaw,key], i) => box(key + ' ' + i, {x,z}, yaw, extents[key]))];
  assert.ok(Math.min(...obstacles.map(float => gap(boats[0], float))) < 1);
  const conflicts = [];
  for (const hull of boats) {
    for (const other of obstacles)
      if (gap(hull, other) < .2) conflicts.push([hull.name, other.name, gap(hull,other)]);
    obstacles.push(hull);
  }
  assert.deepEqual(conflicts, []);
});
