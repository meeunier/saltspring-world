import * as T from 'three';
import { body, runningGear } from '../downtown/bodies.ts';
import { carFinish } from '../downtown/car.ts';
import dimensions from '../downtown/vehicles.json' with { type: 'json' };
import { deckHeight } from '../ride/decks.ts';
import { villageGround, type VillageGround } from '../ride/fulford.ts';
import { east, nearFulford, south } from '../island/navigation.ts';
import { nearRoad } from '../road/places.ts';
import type { Obstacles } from '../obstacles.ts';
import type { Point, Road } from '../roads/network.ts';
import type { LoadedRoad } from '../road/index.ts';
import { walkGroundHeight } from '../walk/bounds.ts';
import { traffic, type Car, type Focus, type Person } from './drive.ts';
import { lanes, makeRoom, type Path } from './lanes.ts';

// A handful of invented cars keeps the streets around the viewer company. They
// arrive and leave out of sight, so a few are enough for the whole village.
type Height = (x: number, z: number) => number;
type Terrain = { meshHeight: Height; obstacles: Obstacles };
type Vehicle = keyof typeof dimensions;
const garage: [Vehicle, string][] = [
  ['pickup', '#8d9aa3'], ['wagon', '#2f5146'], ['trail', '#d9d7cf'], ['compact', '#a83a2c'], ['saloon', '#39424c'], ['kei', '#e4e2d8'],
  ['square', '#5f7d92'], ['wagon', '#b9b5a8'], ['trail', '#4d5a41'], ['compact', '#3e6c8f'], ['pickup', '#71302a'], ['saloon', '#c9ccce'],
];
const ceiling = 330;

// The road down the hill and around the shops, from fulford/coast.py. The
// lane beyond is lined with parked cars, so traffic turns in the lot by the willow.
const harbour = (kind: string, path: Point[]): Road => ({ kind, path: path.map(([x, z]) => [east + x, south + z]) });
export const fulfordRoads = [
  harbour('tertiary', [[-236, -115.5], [-165, -114], [-48, -105], [-3, -118], [22, -130], [49, -141], [81, -132], [113, -70], [119, -55], [125, -41], [128, -20],
    [126, 4], [118, 28], [112, 42], [94, 64], [80, 80.5], [71.5, 91], [69.8, 95.5], [70, 99.5], [72.6, 104], [77.6, 108.5], [81.8, 111.9], [86.9, 117], [91.6, 122.6], [101.5, 130.3]]),
  harbour('loop', [[101.5, 130.3], [104.2, 133.7], [106.9, 135.1], [109.7, 134.2], [111.7, 131.9], [112.1, 128.8], [110.4, 126.3], [107.5, 125.7], [104.7, 127.4], [101.5, 130.3]]),
];

function glow(size: number, falloff: (u: number, v: number) => number) {
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const light = 255 * falloff(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size);
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = light;
  }
  const map = new T.DataTexture(pixels, size, size);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({ map, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false });
}

export function createTraffic(scene: T.Object3D, terrain: Terrain, roads: Road[], random = Math.random) {
  const few = matchMedia('(pointer: coarse)').matches;
  const root = new T.Group();
  root.name = 'Light traffic';
  root.userData.ignorePick = root.userData.mover = true;
  root.visible = false;
  scene.add(root);
  const camera = new T.PerspectiveCamera(), frustum = new T.Frustum(), view = new T.Matrix4(), ball = new T.Sphere(undefined, 4);
  const hidden = (x: number, z: number) => {
    ball.center.set(x, ground(x, z) + 1, z);
    const distance = ball.center.distanceTo(camera.position);
    return distance > 270 || (distance > 45 && !frustum.intersectsSphere(ball));
  };
  let harbourGround: VillageGround | undefined, reading = false;
  const heights = {
    ganges: (x: number, z: number) => walkGroundHeight(x, z, (u, v) => Math.max(terrain.meshHeight(u, v), deckHeight(u, v)), terrain.obstacles),
    fulford: (x: number, z: number) => harbourGround?.height(x, z) ?? 0,
    road: (x: number, z: number) => walkGroundHeight(x, z, terrain.meshHeight, terrain.obstacles),
  };
  let ground: Height = heights.ganges;
  const clear = (x: number, z: number) => {
    const y = ground(x, z);
    return y > 1.3 && !terrain.obstacles.resolvePedestrian(x, z, y, 0.95, 1.75, false).collided;
  };
  // Bends keep their pace. Turns are too short to move over in.
  const fits = (free: typeof clear) => (path: Path) => 'to' in path ? path.points.every(([x, z]) => free(x, z)) : makeRoom(path, free, Math.max(...path.pace));
  const clearHarbour = (x: number, z: number) => !!harbourGround?.room(x, z, 0.95);
  const towns: Record<'ganges' | 'fulford' | 'road', ReturnType<typeof traffic>> = {
    ganges: traffic(lanes(roads), { open: fits(clear), clear, hidden, random }),
    fulford: traffic(lanes(fulfordRoads), { open: fits(clearHarbour), clear: clearHarbour, hidden, random }),
    road: traffic([], { open: () => false, clear, hidden, random }),
  };
  let between: LoadedRoad | undefined;
  let town: keyof typeof towns = 'ganges';

  const finish = carFinish();
  finish.shadowSide = T.BackSide;
  const crew = garage.slice(0, few ? 7 : garage.length).map(([name, colour], id) => ({ id, name, colour, car: undefined as Car | undefined, spin: 0, steer: 0, y: 0, pitch: 0, roll: 0, fresh: true }));
  const fleet = [...new Set(crew.map((c) => c.name))].map((name) => {
    const members = crew.filter((c) => c.name === name), gear = runningGear(name);
    const shell = new T.InstancedMesh(body(name, false), finish, members.length);
    const wheels = new T.InstancedMesh(gear.shape, finish, members.length * 4);
    for (const mesh of [shell, wheels]) {
      mesh.castShadow = !few;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      root.add(mesh);
    }
    members.forEach((c, i) => shell.setColorAt(i, new T.Color(c.colour)));
    for (let i = 0; i < members.length * 4; i++) wheels.setColorAt(i, new T.Color('#ffffff'));
    return { name, members, gear, shell, wheels, tall: name === 'pickup' || name === 'square' };
  });

  const radial = (u: number, v: number) => Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 2;
  const lampGlow = glow(32, radial);
  // Two overlapping pools of light that widen and fade down the road.
  const poolGlow = glow(64, (u, v) => {
    const wide = 0.1 + v * 0.34, fade = Math.min(1, v * 5) * (1 - v) ** 1.4;
    return fade * Math.min(1, [-1, 1].reduce((sum, s) => sum + Math.exp(-(((u - 0.5 - s * 0.09) / wide) ** 2) * 3), 0) * 0.7) * Math.min(1, Math.min(u, 1 - u) * 6);
  });
  poolGlow.polygonOffset = true;
  poolGlow.polygonOffsetFactor = poolGlow.polygonOffsetUnits = -4;
  const lamps = new T.InstancedMesh(new T.PlaneGeometry(1, 1), lampGlow, crew.length * 4);
  const pools = new T.InstancedMesh(new T.PlaneGeometry(7, 15).rotateX(-Math.PI / 2).rotateY(Math.PI), poolGlow, crew.length);
  // The dark gap under a car is what sets it on the road.
  const dim = glow(32, (u, v) => Math.min(1, Math.min(u, 1 - u) * 5) * Math.min(1, Math.min(v, 1 - v) * 9));
  dim.alphaMap = dim.map;
  dim.map = null;
  dim.color.set('#05070a');
  dim.opacity = 0.72;
  dim.blending = T.NormalBlending;
  dim.polygonOffset = true;
  dim.polygonOffsetFactor = dim.polygonOffsetUnits = -4;
  const unders = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), dim, crew.length);
  unders.frustumCulled = false;
  unders.renderOrder = 5;
  root.add(unders);
  for (const mesh of [lamps, pools]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.setColorAt(0, new T.Color(0));
    root.add(mesh);
  }

  const people: (Person & { vx: number; vz: number })[] = [];
  const solids: Parameters<Obstacles['movers']['push']>[0][] = [];
  const focus: Focus = { x: 0, z: 0, near: 110, far: 330 };
  const turn = new T.Quaternion(), tilt = new T.Quaternion(), matrix = new T.Matrix4(), part = new T.Matrix4(), aim = new T.Vector3();
  const euler = new T.Euler(0, 0, 0, 'YXZ'), colour = new T.Color(), at = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  let last = NaN, settled = false, casting = !few;

  // The village arrives on its own. Read its roads the first time they are near.
  function readHarbour() {
    if (harbourGround || reading) return;
    const village = scene.children.find((c) => c.position.x === east && c.position.z === south && c.getObjectByName('Village_streetscape'));
    if (!village) return;
    reading = true;
    villageGround(village, terrain.obstacles).then((ground) => { harbourGround = ground; }, () => { reading = false; });
  }

  // Returns true when shadows are left behind.
  function empty() {
    const cast = casting && crew.some((c) => c.car);
    for (const c of crew) c.car = undefined;
    towns[town].clear();
    terrain.obstacles.movers.length = 0;
    people.length = 0;
    settled = false;
    return cast;
  }
  function hide() {
    root.visible = false;
    return empty();
  }

  // Stand each car on its four tyres.
  function pose(c: (typeof crew)[number], dt: number) {
    const { car } = c;
    if (!car) return matrix.makeScale(0, 0, 0);
    const { x, z, heading } = car, base = car.size[2] / 2, dx = Math.sin(heading), dz = Math.cos(heading);
    const front = ground(x + dx * base, z + dz * base), rear = ground(x - dx * base, z - dz * base);
    const right = ground(x - dz * 0.8, z + dx * 0.8), left = ground(x + dz * 0.8, z - dx * 0.8);
    // Lean on the brakes a little.
    const pitch = Math.atan2(front - rear, base * 2) - (car.braking && car.speed > 1 ? 0.012 : 0), roll = Math.atan2(left - right, 1.6);
    const y = (front + rear) / 2, ease = c.fresh ? 1 : 1 - Math.exp(-22 * dt);
    // Any lag here would lift the tyres off a hill.
    c.y = y;
    c.pitch += (pitch - c.pitch) * ease;
    c.roll += (T.MathUtils.clamp(roll, -0.12, 0.12) - c.roll) * ease;
    c.fresh = false;
    // The models face +X.
    euler.set(c.roll, heading - Math.PI / 2, c.pitch);
    return matrix.compose(at.set(x, c.y, z), turn.setFromEuler(euler), one);
  }

  return {
    root,
    towns,
    obstacles: terrain.obstacles,
    // Development only, for inspection from the console.
    get crew() { return crew; },
    // Returns true when a nearby shadow has moved.
    update(eye: T.PerspectiveCamera, seconds: number, phase: number, person: Person | undefined) {
      const middle = !!between && nearRoad(eye.position.x, eye.position.z, 420);
      const fulford = !middle && nearFulford(eye.position);
      const next = middle ? 'road' : fulford ? 'fulford' : 'ganges';
      const dt = Number.isNaN(last) ? 0 : Math.min(0.1, Math.max(0, seconds - last));
      last = seconds;
      let shadow = false;
      if (next !== town) { shadow = empty(); town = next; ground = heights[next]; }
      if (eye.position.y > ceiling) return hide() || shadow;
      if (fulford && !harbourGround) { readHarbour(); return hide() || shadow; }
      root.visible = true;
      eye.updateMatrixWorld();
      camera.position.copy(eye.position);
      frustum.setFromProjectionMatrix(view.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
      // Follow the walker or rider, otherwise the ground in the middle of the view.
      eye.getWorldDirection(aim);
      const reach = Math.min(420, aim.y < -0.05 ? eye.position.y / -aim.y : 90);
      const x = person?.x ?? eye.position.x + aim.x * reach, z = person?.z ?? eye.position.z + aim.z * reach;
      if (Math.hypot(x - focus.x, z - focus.z) > 160) shadow = empty() || shadow;
      // The shadow map only updates on request. From high up, cars do without
      // shadows rather than redraw the whole village for them every frame.
      const casts = !few && eye.position.y - ground(x, z) < 90;
      if (casts !== casting) {
        casting = casts;
        shadow = true;
        for (const { shell, wheels } of fleet) shell.castShadow = wheels.castShadow = casts;
      }
      focus.x = x;
      focus.z = z;
      if (person) {
        const old = people[0], still = !dt || !old;
        people[0] = { ...person, vx: still ? 0 : (person.x - old.x) / dt, vz: still ? 0 : (person.z - old.z) / dt };
      } else people.length = 0;
      const sim = towns[town], wanted = fulford ? 3 : middle ? Math.min(7, crew.length) : crew.length;
      sim.update(dt, focus, people);
      for (const c of crew) if (c.car && !sim.cars.includes(c.car)) { c.car = undefined; shadow ||= casting; }
      // Start with cars already on the road. Later ones drive in from out of sight.
      for (const c of crew) {
        if (c.car || sim.cars.length >= wanted) continue;
        const [length, , width] = dimensions[c.name], { axles } = runningGearOf(c.name);
        c.car = sim.spawn(focus, [length, width, axles[0] - axles[1]], !settled);
        c.fresh = true;
      }
      settled = true;

      terrain.obstacles.movers.length = 0;
      let dirty = 0;
      const dark = T.MathUtils.clamp(phase, 0, 2) / 2;
      for (const { members, gear, shell, wheels, tall, name } of fleet) {
        members.forEach((c, i) => {
          pose(c, dt);
          shell.setMatrixAt(i, matrix);
          const { car } = c;
          if (car) {
            c.spin = (c.spin - (car.speed * dt) / gear.radius) % (Math.PI * 2);
            const bend = car.route.length ? steer(car) : 0;
            c.steer += (bend - c.steer) * (1 - Math.exp(-8 * dt));
            const solid = solids[c.id] ??= { x: 0, z: 0, dx: 0, dz: 1, length: 0, width: 0, bottom: 0, top: 0 };
            Object.assign(solid, { x: car.x, z: car.z, dx: Math.sin(car.heading), dz: Math.cos(car.heading), length: car.size[0] / 2, width: car.size[1] / 2 - 0.08, bottom: c.y - 0.6, top: c.y + 1.6 });
            terrain.obstacles.movers.push(solid);
            // Around a walker the map reaches 68 m each way. Map views see further.
            if (casting && car.speed > 0.001 && (!person || Math.hypot(car.x - x, car.z - z) < 130)) shadow = true;
          }
          for (let k = 0; k < 4; k++) {
            const forward = k < 2, side = k % 2 ? -1 : 1;
            // The far wheels are turned around, so they roll the other way.
            euler.set(0, (side > 0 ? 0 : Math.PI) + (forward ? c.steer : 0), 0);
            tilt.setFromAxisAngle(at.set(0, 0, 1), side * c.spin);
            part.compose(at.set(gear.axles[forward ? 0 : 1], gear.radius, side * gear.across), turn.setFromEuler(euler).multiply(tilt), one);
            wheels.setMatrixAt(i * 4 + k, part.premultiply(matrix));
          }
          // Lamps face along the car, with a soft halo after sunset.
          const [length, , width] = dimensions[name], brake = car?.braking ? 1 : 0;
          for (let k = 0; k < 4; k++) {
            const front = k < 2, side = k % 2 ? -1 : 1, size = front ? 0.35 + dark * 0.75 : 0.32 + dark * 0.3 + brake * 0.22;
            part.makeRotationY(front ? Math.PI / 2 : -Math.PI / 2).scale(at.set(size, size, 1));
            part.setPosition((front ? 1 : -1) * (length / 2 + 0.05), tall ? 0.92 : 0.72, side * width * (front ? 0.33 : 0.37));
            lamps.setMatrixAt(dirty * 4 + k, part.premultiply(matrix));
            lamps.setColorAt(dirty * 4 + k, front ? colour.setRGB(1, 0.93, 0.78).multiplyScalar(0.12 + dark * 1.1) : colour.setRGB(1, 0.07, 0.03).multiplyScalar(dark * 0.5 + brake * 0.85));
          }
          part.makeScale(length * 1.04, 1, width * 1.06).setPosition(0, 0.03, 0);
          unders.setMatrixAt(dirty, part.premultiply(matrix));
          // Lay the light along the road ahead, which may climb or fall away.
          if (car && dark > 0.2) {
            const dx = Math.sin(car.heading), dz = Math.cos(car.heading), from = length / 2 - 0.4;
            const start = ground(car.x + dx * from, car.z + dz * from), end = ground(car.x + dx * (from + 15), car.z + dz * (from + 15));
            euler.set(-Math.atan2(end - start, 15), car.heading, 0);
            part.compose(at.set(car.x + dx * (from + 7.5), (start + end) / 2 + 0.1, car.z + dz * (from + 7.5)), turn.setFromEuler(euler), one);
          } else part.makeScale(0, 0, 0);
          pools.setMatrixAt(dirty, part);
          pools.setColorAt(dirty++, colour.setRGB(1, 0.9, 0.7).multiplyScalar(Math.max(0, dark - 0.2) * 0.75));
        });
        shell.instanceMatrix.needsUpdate = wheels.instanceMatrix.needsUpdate = true;
      }
      unders.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = pools.instanceMatrix.needsUpdate = true;
      lamps.instanceColor!.needsUpdate = pools.instanceColor!.needsUpdate = true;
      pools.visible = dark > 0.2;
      return shadow;
    },
    stop: hide,
    // Cars also use the road between the villages, once it is there.
    open(road: LoadedRoad) {
      between = road;
      towns.road = traffic(lanes(road.land.header.roads), { open: fits(clear), clear, hidden, random });
    },
  };

  function runningGearOf(name: Vehicle) { return fleet.find((f) => f.name === name)!.gear; }
}

// Front wheels point where the lane goes a few metres ahead.
function steer(car: Car) {
  let s = car.s + car.size[2] / 2 + 2.5, k = 0;
  while (k < car.route.length - 1 && s > car.route[k].length) s -= car.route[k++].length;
  const { points, at } = car.route[k];
  let i = at.findIndex((d) => d > s);
  if (i < 1) i = at.length - 1;
  const heading = Math.atan2(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  const bend = Math.atan2(Math.sin(heading - car.heading), Math.cos(heading - car.heading));
  return T.MathUtils.clamp(bend, -0.55, 0.55);
}
