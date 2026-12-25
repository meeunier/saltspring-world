import { hairstyle } from './ride/hippie.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { body } from './downtown/bodies.ts';
import { cruiser as marinaCruiser, cruiserYaw } from './boats/cruiser.ts';
import { dinghyDock } from './boats/dinghy-dock.ts';
import { expedition } from './boats/expedition.ts';
import { otterBerths, station, yaw as pierYaw } from './boats/government-dock.ts';
import { trawlerPose } from './boats/grace-point.ts';
import { ketch } from './boats/ketch.ts';
import { motorYacht } from './boats/motor-yacht.ts';
import { pilothouse } from './boats/pilothouse.ts';
import { rescueLaunch } from './boats/rescue-launch.ts';
import { sloop } from './boats/sloop.ts';
import { yaw as dinghyYaw } from './boats/tenders.ts';
import { harbourPilings } from './boats/harbour-floats.ts';
import dimensions from './downtown/vehicles.json' with { type: 'json' };
import { elevation } from './elevation.ts';
import { east, south } from './island/navigation.ts';
import { Obstacles } from './obstacles.ts';
import { machines, parked, pedal } from './ride/bike.ts';
import { deckHeight } from './ride/decks.ts';
import { fulfordGround } from './ride/fulford.ts';
import { gangesGround, nearestStreet } from './ride/ganges.ts';
import { berth, guests, harbourWater, solids } from './ride/harbour.ts';
import { createHelm } from './ride/helm.ts';
import { createStroll } from './ride/foot.ts';
import { arrivals, leaving } from './ride/journey.ts';
import { crossings, drives, network } from './roads/network.ts';
import { estateRoads } from './hastings/drive.ts';
import { decodeGrid } from './terrain/grid.ts';
import { deck, wharfPoint } from './waterfront/wharf-layout.ts';

const { top: TOP_SPEED, sprint: SPRINT_SPEED } = machines.bicycle;
const flat = { height: () => 0, surface: () => 'paved', move: (x, z, toX, toZ) => ({ x: toX, z: toZ, blocked: false }) };
const ride = (bike, input, ground, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) pedal(bike, input, ground, 1 / 60);
  return bike;
};

test('the bike follows the controls and holds its two top speeds', () => {
  const bike = ride(parked(0, 0, 0, flat), { forward: 1, right: 0 }, flat, 12);
  assert.ok(bike.z > 40 && Math.abs(bike.x) < 1e-6);
  assert.ok(Math.abs(bike.speed - TOP_SPEED) < 0.2);
  ride(bike, { forward: 1, right: 0, sprint: true }, flat, 12);
  assert.ok(bike.speed > TOP_SPEED + 2 && bike.speed <= SPRINT_SPEED);
  assert.equal(Math.round(TOP_SPEED * 3.6), 40);
  // The motor holds that speed up a 10% grade.
  const hill = { ...flat, height: (x, z) => z / 10 };
  assert.ok(Math.abs(ride(parked(0, 0, 0, hill), { forward: 1, right: 0 }, hill, 10).speed - TOP_SPEED) < 0.2);
  // A held turn at full speed still fits a street corner.
  const corner = ride(ride(parked(0, 0, 0, flat), { forward: 1, right: 0 }, flat, 12), { forward: 1, right: 1 }, flat, 3), from = { ...corner };
  let wide = 0;
  for (let t = 0; t < 12; t += 1 / 60) { pedal(corner, { forward: 1, right: 1 }, flat, 1 / 60); wide = Math.max(wide, Math.hypot(corner.x - from.x, corner.z - from.z)); }
  assert.ok(wide < 30, `Turns in a ${wide.toFixed(1)} m circle`);
  const { x } = bike;
  ride(bike, { forward: 0.4, right: 1 }, flat, 1);
  // Facing +Z, the rider's right is -X.
  assert.ok(bike.x < x && bike.lean !== 0);
  ride(bike, { forward: -1, right: 0 }, flat, 5);
  assert.ok(bike.speed < 0 && bike.speed >= -1.5);
});

test('every vehicle reaches its own top speed, turns in a street and never passes through a wall', () => {
  for (const [name, kmh, fast, room] of [['skateboard', 22, 32, 18], ['bicycle', 40, 50, 30], ['bonneville', 110, 110, 34]]) {
    const m = machines[name], go = (b, input, ground, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) pedal(b, input, ground, dt, m); return b; };
    const b = go(parked(0, 0, 0, flat, m), { forward: 1, right: 0 }, flat, 20);
    assert.equal(Math.round(b.speed * 3.6), kmh, name);
    assert.equal(Math.round(go({ ...b }, { forward: 1, right: 0, sprint: true }, flat, 20).speed * 3.6), fast, name);
    // A short tap on the handlebars costs little speed.
    assert.ok(go({ ...b }, { forward: 1, right: 1 }, flat, 0.2).speed > b.speed - 2.1, name);
    // Full steering slows it to a speed that fits the street.
    go(b, { forward: 1, right: 1 }, flat, 5);
    const from = { ...b };
    let wide = 0;
    for (let t = 0; t < 12; t += 1 / 60) { go(b, { forward: 1, right: 1 }, flat, 1 / 60); wide = Math.max(wide, Math.hypot(b.x - from.x, b.z - from.z)); }
    assert.ok(wide < room, `${name} turns in ${wide.toFixed(1)} m`);
    // A fence that only notices someone 30 cm deep, met at full speed and at 7 frames a second.
    const fence = { ...flat, move: (x, z, toX, toZ) => Math.abs(toZ - 400) < 0.15 ? { x: toX, z, blocked: true } : { x: toX, z: toZ, blocked: false } };
    assert.ok(go(parked(0, 0, 0, fence, m), { forward: 1, right: 0, sprint: true }, fence, 90, 0.15).z < 400, name);
  }
});

test('on foot, the controls follow the view, walls hold and the road out of town still leads to Fulford', () => {
  const { walk, gait, reset } = createStroll();
  const go = (b, input, facing, eyes, seconds, ground = flat) => { for (let t = 0; t < seconds; t += 1 / 60) walk(b, { forward: 0, right: 0, ...input }, facing, eyes, ground, 1 / 60); return b; };
  // Looking along +X, right is +Z. Seen from behind, the walker turns that way.
  const b = go(parked(0, 0, 0, flat), { forward: 1 }, Math.PI / 2, false, 3);
  assert.ok(b.x > 7 && Math.abs(b.z) < 0.01 && Math.abs(b.speed - machines.foot.top) < 0.05 && gait.blend > 0.9);
  go(b, { right: 1 }, Math.PI / 2, false, 2);
  assert.ok(b.z > 4 && Math.abs(b.heading) < 0.05);
  // In first person a step back keeps the eyes ahead.
  const { x } = b;
  go(b, { forward: -1 }, Math.PI / 2, true, 1);
  assert.ok(b.x < x - 2 && b.speed < -2 && Math.abs(b.heading - Math.PI / 2) < 1e-6);
  go(b, {}, Math.PI / 2, true, 1);
  assert.ok(b.speed === 0 && gait.blend < 0.01);
  const wall = { ...flat, move: (_x, _z, toX, toZ) => ({ x: toX, z: Math.min(toZ, 5), blocked: toZ > 5 }) };
  const held = go(parked(0, 0, 0, wall), { forward: 1, sprint: true }, 0, false, 5, wall);
  assert.ok(held.z === 5 && held.speed < 0.01 && gait.blend < 0.01);
  // A jump to another place carries no speed along, unless the arrival asks for it.
  go(parked(0, 0, 0, flat), { forward: 1, sprint: true }, 0, false, 2);
  reset();
  assert.equal(go(parked(0, 0, 0, flat), {}, 0, false, 1).z, 0);
  reset(2, Math.PI / 2);
  const arrived = go(parked(0, 0, Math.PI / 2, flat), { forward: 0.6 }, Math.PI / 2, false, 0.1);
  assert.ok(arrived.x > 0.1 && Math.abs(arrived.heading - Math.PI / 2) < 1e-6);
  reset();
  const out = go(parked(-172, 850, 0, flat), { forward: 1 }, 0, false, 8);
  assert.equal(leaving('ganges', out, out.speed), 'fulford');
});

test('a wall stops the bike, and turning on the spot frees it', () => {
  const wall = { ...flat, move: (x, z, toX, toZ) => ({ x: toX, z: Math.min(toZ, 5), blocked: toZ > 5 }) };
  const bike = ride(parked(0, 0, 0, wall), { forward: 1, right: 0 }, wall, 6);
  assert.ok(bike.z <= 5 && bike.speed < 0.5 && bike.blocked);
  ride(bike, { forward: 1, right: 1 }, wall, 6);
  assert.ok(Math.hypot(bike.x, bike.z - 5) > 3);
});

test('each village road leads to the other village without bouncing back', () => {
  assert.equal(leaving('ganges', { x: -174, z: 880, heading: 0 }, 5), 'fulford');
  assert.equal(leaving('fulford', { x: east - 236, z: south - 115, heading: -Math.PI / 2 }, 5), 'ganges');
  assert.equal(leaving('ganges', { x: -174, z: 880, heading: Math.PI }, 5), undefined);
  assert.equal(leaving('ganges', { x: -174, z: 880, heading: 0 }, 0), undefined);
  for (const [town, pose] of Object.entries(arrivals))
    for (let turn = 0; turn < 6; turn++) assert.equal(leaving(town, { ...pose, heading: turn }, 8), undefined);
  // Embe Bakery stands beside the road into town.
  assert.ok(Math.hypot(arrivals.ganges.x + 131, arrivals.ganges.z - 716) < 60);
});

const town = JSON.parse(readFileSync(new URL('./ganges-osm.json', import.meta.url), 'utf8'));
const { axis, heights } = decodeGrid(readFileSync(new URL('./terrain.bin', import.meta.url)).buffer);

test('the whole public street network is rideable above high tide, including the wharf', () => {
  const streets = network([...estateRoads(town.roads), ...drives], crossings);
  const land = elevation(axis, heights, 'mesh');
  // The painted village canvas also covers the hand-drawn junctions.
  const paint = { data: Uint8ClampedArray.of(120, 120, 120, 255), size: 1 };
  const ground = gangesGround(streets, town.roads, paint, land, () => 0.55, new Obstacles());
  let ridden = 0;
  for (const { kind, path } of town.roads) {
    if (!/secondary|tertiary|residential|unclassified/.test(kind)) continue;
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [u, v] = path[i], n = Math.ceil(Math.hypot(u - x, v - z));
      for (let k = 0; k < n; k++) {
        const at = (t) => [x + ((u - x) * t) / n, z + ((v - z) * t) / n];
        const next = ground.move(...at(k), ...at(k + 1));
        assert.equal(next.blocked, false, `${kind} at ${at(k).map(Math.round)}`);
        assert.ok(ground.surface(next.x, next.z), `${kind} surface at ${at(k).map(Math.round)}`);
        ridden++;
      }
    }
  }
  assert.ok(ridden > 5000);
  assert.equal(deckHeight(...wharfPoint(20, 8)), deck);
  assert.equal(deckHeight(...wharfPoint(60, 8)), -Infinity);
  assert.equal(ground.height(...wharfPoint(20, 8)), deck);
  const lane = nearestStreet(streets, -110, 745, arrivals.ganges.heading);
  assert.ok(lane.distance < 12 && Math.cos(lane.heading - arrivals.ganges.heading) > 0.7);
});

test('the boat leaves the dinghy dock, reaches 18 knots and never drives through a dock or the shore', () => {
  const land = elevation(axis, heights, 'mesh'), bed = (x, z) => Math.max(land(x, z), deckHeight(x, z)), calm = () => 0;
  const open = { level: () => 0, push: () => undefined }, sea = { ...flat };
  const run = (boat, input, water, seconds, helm = createHelm()) => { for (let t = 0; t < seconds; t += 1 / 60) helm.steer(boat, input, water, calm, 1 / 60); return boat; };
  const boat = run(parked(0, 0, 0, sea, machines.cruiser), { forward: 1, right: 0 }, open, 30);
  assert.ok(Math.abs(boat.speed * 3.6 - 33.3) < 0.5 && Math.abs(boat.x) < 1e-6);
  // Starboard is -X when she faces +Z. She coasts a good way after that.
  run(boat, { forward: 1, right: 1 }, open, 2);
  assert.ok(boat.x < -1);
  const z = boat.z;
  run(boat, { forward: 0, right: 0 }, open, 30);
  assert.ok(boat.speed < 0.2 && Math.hypot(boat.x, boat.z - z) > 15);
  // Two engines turn her in her own length.
  const spun = run(parked(0, 0, 0, sea, machines.cruiser), { forward: 0, right: 1 }, open, 8);
  assert.ok(Math.hypot(spun.x, spun.z) < 1 && Math.abs(spun.heading) > 1);

  assert.ok(solids().length > 400);
  for (const level of [-2.65, -0.89, 0.55]) {
    const water = harbourWater(bed, () => level);
    for (let ahead = 0; ahead < 100; ahead += 2)
      assert.equal(water.push(berth.x + Math.sin(berth.heading) * ahead, berth.z + Math.cos(berth.heading) * ahead, berth.heading), undefined, `${ahead} m out at ${level}`);
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let trip = 0; trip < 4; trip++) {
      const wild = parked(berth.x, berth.z, berth.heading, { ...flat, height: () => level }, machines.cruiser), helm = createHelm();
      for (let leg = 0; leg < 40; leg++) {
        run(wild, { forward: random() > 0.2 ? 1 : -1, right: random() * 2 - 1 }, water, 1.5, helm);
        const over = water.push(wild.x, wild.z, wild.heading);
        assert.ok(!over || Math.hypot(over.x, over.z) < 0.12, `aground at ${wild.x.toFixed(0)}, ${wild.z.toFixed(0)}`);
      }
      assert.ok(Math.hypot(wild.x - berth.x, wild.z - berth.z) > 8);
    }
  }
});

test('the boat steers around the modelled boats, planes and dinghy dock where the map puts them', () => {
  const boats = [ketch, pilothouse, motorYacht, expedition, sloop, rescueLaunch].map(({ berth: { x, z }, place, fullFrame, length }) => {
    const model = new T.Group();
    place(model);
    return [x, z, model.rotation.y + (fullFrame === 'stern+X' ? Math.PI / 2 : 0), length / 2 + 0.6];
  });
  boats.push([marinaCruiser.berth.x, marinaCruiser.berth.z, cruiserYaw], [trawlerPose.position[0], trawlerPose.position[1], trawlerPose.yaw]);
  boats.unshift([dinghyDock.x, dinghyDock.z, dinghyYaw], ...otterBerths.map((b) => {
    const { x, z } = station(b.station, -b.reach / 2);
    return [x, z, pierYaw];
  }));
  assert.equal(boats.length, guests.length);
  boats.forEach(([x, z, yaw, half], i) => {
    const [u, v, turn, along] = guests[i];
    assert.ok(Math.hypot(x - u, z - v) < 0.3 && Math.cos(yaw - turn) > 0.999, `boat ${i}`);
    if (half) assert.ok(Math.abs(half - along) < 0.05, `boat ${i} length`);
  });
});

test('every harbour piling stops the boat', () => {
  const boxes = solids();
  for (const [x, z] of harbourPilings()) assert.ok(boxes.some((b) => {
    const dx = x - b.x, dz = z - b.z;
    return Math.abs(dx * b.u + dz * b.v) < b.ahead + 0.01 && Math.abs(dx * b.v - dz * b.u) < b.across + 0.01;
  }), `piling at ${x}, ${z}`);
});

test('the boat cannot cross the fuel dock, its walkways, the marina gangway or a rock awash', () => {
  const water = harbourWater(() => -20, () => -0.89);
  // The office, the link to shore, the ramp, the gangway, a rock and a taxiway marker.
  for (const [x, z] of [[-12, 257], [-14, 303], [-40, 285], [-78, -110], [-58, 180], [437, 411]])
    for (let heading = 0; heading < 6; heading += 0.7) assert.ok(water.push(x, z, heading), `${x}, ${z}`);
});

test('Fulford can be ridden from the top of the hill to the village shops', async () => {
  await MeshoptDecoder.ready;
  const raw = readFileSync(new URL('./fulford/fulford.glb', import.meta.url));
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), '');
  scene.position.set(east, 0, south);
  const ground = await fulfordGround(scene, () => 0.55);
  // Centreline from fulford/coast.py.
  const line = [[-165, -114], [-48, -105], [-3, -118], [22, -130], [49, -141], [81, -132], [113, -70], [125, -41], [126, 4], [112, 42], [94, 64], [71, 91], [52, 106]];
  let x = line[0][0] + east, z = line[0][1] + south;
  const top = ground.height(x, z);
  for (const [u, v] of line.slice(1)) {
    const n = Math.ceil(Math.hypot(u + east - x, v + south - z));
    const dx = (u + east - x) / n, dz = (v + south - z) / n;
    for (let k = 0; k < n; k++) ({ x, z } = ground.move(x, z, x + dx, z + dz));
    assert.ok(Math.hypot(u + east - x, v + south - z) < 1, `reaches ${u},${v}`);
    assert.equal(ground.surface(x, z), 'paved');
  }
  assert.ok(top - ground.height(x, z) > 10);
});

test('generated cars fill their parking footprint and stand on their tyres', () => {
  for (const [name, [length, height, width]] of Object.entries(dimensions)) {
    const shape = body(name);
    shape.computeBoundingBox();
    const size = shape.boundingBox.getSize(new T.Vector3());
    assert.ok(Math.abs(shape.boundingBox.min.y) < 0.01, name);
    for (const [actual, wanted] of [[size.x, length], [size.y, height], [size.z, width]])
      assert.ok(Math.abs(actual - wanted) < 0.12, `${name} ${actual} for ${wanted}`);
    assert.ok(shape.getAttribute('position').count / 3 < 5000);
    assert.ok(shape.getAttribute('position').array.every(Number.isFinite));
    assert.ok(shape.getAttribute('normal').array.every(Number.isFinite));
  }
});

test('the long hair faces outwards, so sunlight falls on the right side', () => {
  const shape = hairstyle(), position = shape.getAttribute('position'), normal = shape.getAttribute('normal'), { array } = shape.index;
  assert.ok(array.length / 3 < 32000);
  const corner = [0, 1, 2].map(() => new T.Vector3()), face = new T.Vector3(), lit = new T.Vector3(), side = new T.Vector3();
  let inside = 0;
  for (let i = 0; i < array.length; i += 3) {
    corner.forEach((p, k) => p.fromBufferAttribute(position, array[i + k]));
    face.subVectors(corner[1], corner[0]).cross(side.subVectors(corner[2], corner[0]));
    if (face.dot(lit.fromBufferAttribute(normal, array[i])) < 0) inside++;
  }
  assert.ok(inside / (array.length / 3) < 0.01, inside + ' triangles face inwards');
  // Wind must move both sides of a strand together, or it tears.
  const loose = shape.getAttribute('loose');
  for (let i = 0; i < array.length; i += 3)
    for (const get of ['getY', 'getZ']) assert.equal(loose[get](array[i]), loose[get](array[i + 2]));
});
