import test from 'node:test';
import assert from 'node:assert/strict';
import data from './ganges-osm.json' with { type: 'json' };
import { network, projection } from './roads/network.ts';
import { lanes, makeRoom } from './traffic/lanes.ts';
import { traffic } from './traffic/drive.ts';

const roads = data.roads.map(({ kind, path }) => ({ kind, path }));
const streets = network(roads), routes = lanes(roads);
const focus = { x: -30, z: 440, near: 100, far: 330 };
function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
const size = [4.8, 1.95, 2.8];
function town(seed, count = 12) {
  const sim = traffic(routes, { open: () => true, hidden: () => true, random: seeded(seed) });
  return { sim, step(dt, people = []) { while (sim.cars.length < count && sim.spawn(focus, size, false)); sim.update(dt, focus, people); } };
}
// Corners of the body, for overlap and lane checks.
const outline = (c) => [-1, -0.5, 0, 0.5, 1].map((t) => [c.x + Math.sin(c.heading) * t * 1.45, c.z + Math.cos(c.heading) * t * 1.45]);

test('lanes keep right, stay on the pavement and join at every junction', () => {
  assert.ok(routes.length > 60);
  for (const lane of routes)
    for (const [x, z] of lane.points) {
      // The hand-built junction has its own pavement.
      if (x > -80 && x < 26 && z > 410 && z < 495) continue;
      const edge = Math.min(...streets.nearby(x, z).filter((s) => s[6] > 0).map((s) => projection(s, x, z)));
      assert.ok(edge < -0.6, `Lane leaves the road at ${x.toFixed()}, ${z.toFixed()} (${edge.toFixed(1)})`);
    }
  for (const lane of routes)
    for (const turn of lane.turns) {
      const [x, z] = turn.points[0], [u, v] = lane.points.at(-1);
      assert.ok(Math.hypot(x - u, z - v) < 0.01);
    }
  assert.ok(routes.filter((l) => l.reach === Infinity).length > 30, 'The town has loops to drive');
});

test('cars drive for ten minutes without touching, jumping or jamming', () => {
  for (const seed of [3, 71, 905]) {
    const { sim, step } = town(seed);
    let moved = 0, longest = 0, jump = 0;
    for (let t = 0; t < 600; t += 1 / 30) {
      const before = new Map(sim.cars.map((c) => [c.id, [c.x, c.z, c.heading]]));
      step(1 / 30);
      for (const c of sim.cars) {
        const old = before.get(c.id);
        if (old) { const d = Math.hypot(c.x - old[0], c.z - old[1]); moved += d; jump = Math.max(jump, d); }
        longest = Math.max(longest, c.idle);
      }
      for (let i = 0; i < sim.cars.length; i++)
        for (let j = 0; j < i; j++) {
          const a = sim.cars[i], b = sim.cars[j];
          if (Math.hypot(a.x - b.x, a.z - b.z) > 6) continue;
          const apart = Math.min(...outline(a).flatMap(([x, z]) => outline(b).map(([u, v]) => Math.hypot(x - u, z - v))));
          assert.ok(apart > 1.95, `Seed ${seed}: cars ${apart.toFixed(2)} m apart at ${a.x.toFixed()}, ${a.z.toFixed()} after ${t.toFixed()} s`);
        }
    }
    assert.ok(jump < 0.6, 'jump ' + jump);
    assert.ok(moved / 600 / 12 > 3.5, `Seed ${seed}: average ${(moved / 7200).toFixed(1)} m/s`);
    assert.ok(longest < 45, `Seed ${seed}: waited ${longest.toFixed()} s`);
  }
});

// A straight run of main road with one car on it.
function lone(seed = 5) {
  const sim = traffic(routes, { open: () => true, hidden: () => true, random: seeded(seed) });
  const lane = routes.filter((l) => l.rank === 3 && l.pace.every((v) => v > 9)).sort((a, b) => b.length - a.length)[0];
  const at = lane.points[Math.floor(lane.points.length * 0.35)];
  while (!sim.cars.length || Math.hypot(sim.cars[0].x - at[0], sim.cars[0].z - at[1]) > 30 || sim.cars[0].route[0] !== lane) {
    sim.clear();
    sim.spawn({ x: at[0], z: at[1], near: 0, far: 40 }, size, false);
  }
  return { sim, lane, car: sim.cars[0], here: { x: at[0], z: at[1], near: 0, far: 400 } };
}
const ahead = (lane, car, d) => { let i = lane.at.findIndex((s) => s > car.s + d); if (i < 0) i = lane.at.length - 1; return lane.points[i]; };

test('a car stops short of someone in the lane, then goes around when it is clear', () => {
  const { sim, lane, car, here } = lone();
  const [x, z] = ahead(lane, car, 40), person = { x, z, vx: 0, vz: 0 };
  let nearest = Infinity, passed = 0;
  for (let t = 0; t < 40 && !passed; t += 1 / 30) {
    sim.update(1 / 30, here, [person]);
    const dx = x - car.x, dz = z - car.z;
    const along = dx * Math.sin(car.heading) + dz * Math.cos(car.heading), across = Math.abs(dx * Math.cos(car.heading) - dz * Math.sin(car.heading));
    nearest = Math.min(nearest, Math.max(Math.abs(along) - size[0] / 2, across - size[1] / 2));
    if (along < -8) passed = t;
  }
  assert.ok(passed, 'The car never went around');
  assert.ok(nearest > 0.7, `Passed ${nearest.toFixed(2)} m away`);
});

test('a car brakes in time for a cyclist who swerves into its path', () => {
  const { sim, lane, car, here } = lone(8);
  for (let t = 0; t < 1; t += 1 / 30) sim.update(1 / 30, here, []);
  const v = car.speed, [x, z] = ahead(lane, car, 6 + (v * v) / 9);
  for (let t = 0; t < 1.4; t += 1 / 30) sim.update(1 / 30, here, [{ x, z, vx: 0, vz: 0 }]);
  for (let t = 0; t < 3; t += 1 / 30) {
    const apart = Math.hypot(x - car.x, z - car.z) - size[0] / 2;
    assert.ok(apart > 0.5, `${apart.toFixed(2)} m from the cyclist at ${car.speed.toFixed(1)} m/s`);
    if (car.speed < 0.1) return;
    sim.update(1 / 30, here, [{ x, z, vx: 0, vz: 0 }]);
  }
});

test('side streets give way to the main road', () => {
  let stops = 0;
  const { sim, step } = town(17, 14);
  const speeds = new Map();
  for (let t = 0; t < 400; t += 1 / 30) {
    step(1 / 30);
    for (const c of sim.cars) {
      const [turn] = c.held;
      if (turn && turn.from.rank < turn.node.rank && !speeds.has(c.id + ':' + turn.points[0])) {
        speeds.set(c.id + ':' + turn.points[0], c.speed);
        assert.ok(c.speed < 1.5, 'Entered the main road at ' + c.speed);
        stops++;
      }
    }
  }
  assert.ok(stops > 5, stops + ' stops');
});

test('a lane bends around a parked car and closes when there is no room', () => {
  const straight = () => { const lane = routes.find((l) => l.length > 100 && l.pace.every((v) => v > 7)); return { ...lane, points: [...lane.points] }; };
  const lane = straight(), i = lane.at.findIndex((d) => d > lane.length / 2), [x, z] = lane.points[i], [u, v] = lane.points[i + 1];
  const d = Math.hypot(u - x, v - z), curb = [x - ((v - z) / d) * 1.4, z + ((u - x) / d) * 1.4];
  const clear = (radius) => (a, b) => Math.hypot(a - curb[0], b - curb[1]) > radius;
  assert.ok(makeRoom(lane, clear(1.8), 8));
  assert.ok(lane.points.every((p) => clear(1.8)(...p)));
  assert.ok(Math.hypot(lane.points[0][0] - straight().points[0][0], lane.points[0][1] - straight().points[0][1]) < 0.06);
  assert.equal(makeRoom(straight(), clear(3), 8), false);
});
