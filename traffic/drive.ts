import type { Point } from '../roads/network.ts';
import type { Lane, Path, Turn } from './lanes.ts';

// Everyday driving: follow the lane, slow for bends, stop at the main road,
// keep a gap and wait for people. Metres and seconds. Heading 0 faces +Z.
export type Person = { x: number; z: number };
export type Car = {
  id: number;
  size: [length: number, width: number, base: number];
  // Paths behind, under and ahead of the car. s is measured from the first.
  route: Path[];
  s: number;
  speed: number;
  braking: boolean;
  // Metres left of the lane while passing a cyclist.
  swing: number;
  x: number; z: number; heading: number;
  turned: number;
  // Turns this car has claimed and not yet cleared.
  held: Turn[];
  waiting: number;
  idle: number;
  wants: number;
};
export type World = {
  // Can this path be driven without touching scenery?
  open: (path: Path) => boolean;
  // Is this spot free of scenery? Checked before moving out of the lane.
  clear?: (x: number, z: number) => boolean;
  // Can a car come or go here unnoticed?
  hidden: (x: number, z: number) => boolean;
  random: () => number;
};
export type Focus = { x: number; z: number; near: number; far: number };

const accelerate = 1.7, brake = 2.3, hardest = 7;
const gap = 2.6;
const lead = 130;

type Step = { x: number; z: number; dx: number; dz: number; pace: number };
const here: Step = { x: 0, z: 0, dx: 0, dz: 1, pace: 0 };

// Position, direction and allowed speed at a distance along the route.
export function along(route: Path[], s: number, out: Step = here) {
  let k = 0;
  while (k < route.length - 1 && s > route[k].length) s -= route[k++].length;
  const { points, at, pace } = route[k];
  let lo = 1, hi = at.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (at[mid] < s) lo = mid + 1; else hi = mid; }
  const [x, z] = points[lo - 1], [u, v] = points[lo], length = at[lo] - at[lo - 1] || 1, t = (s - at[lo - 1]) / length;
  out.x = x + (u - x) * t;
  out.z = z + (v - z) * t;
  out.dx = (u - x) / length;
  out.dz = (v - z) / length;
  out.pace = Math.min(pace[lo - 1], pace[lo]);
  return out;
}

const isTurn = (path: Path): path is Turn => 'to' in path;
const isLane = (path: Path): path is Lane => 'turns' in path;

// Distance from a point to the body of a car, treated as a line with round ends.
function clearance(car: Car, x: number, z: number) {
  const reach = (car.size[0] - car.size[1]) / 2, dx = Math.sin(car.heading), dz = Math.cos(car.heading);
  const t = Math.max(-reach, Math.min(reach, (x - car.x) * dx + (z - car.z) * dz));
  return Math.hypot(x - car.x - dx * t, z - car.z - dz * t) - car.size[1] / 2;
}

const crossings = new WeakMap<Turn, Map<Turn, boolean>>();
function cross(a: Turn, b: Turn) {
  if (a === b || a.from === b.from) return false;
  let known = crossings.get(a);
  if (!known) crossings.set(a, (known = new Map()));
  let result = known.get(b);
  if (result === undefined) {
    const near = ([x, z]: Point) => b.sweep.some(([u, v]) => Math.hypot(u - x, v - z) < 2.6);
    known.set(b, (result = a.sweep.some(near)));
  }
  return result;
}

export function traffic(roads: Lane[], world: World) {
  const cars: Car[] = [];
  
  const spots = roads.flatMap((lane) => {
    // Enter on streets that lead somewhere.
    if (lane.reach < 140) return [];
    return Array.from({ length: Math.floor(lane.length / 14) }, (_, i) => ({ lane, s: 7 + i * 14, x: 0, z: 0 }));
  });
  for (const spot of spots) { const { x, z } = along([spot.lane], spot.s); spot.x = x; spot.z = z; }
  const openness = new WeakMap<Path, boolean>();
  const open = (path: Path) => {
    let result = openness.get(path);
    if (result === undefined) openness.set(path, (result = world.open(path)));
    return result;
  };
  let ids = 0;

  function extend(car: Car) {
    let length = car.route.reduce((sum, p) => sum + p.length, 0);
    while (length - car.s < lead) {
      const last = car.route.at(-1)!;
      if (!isLane(last)) break;
      let turns = last.turns.filter((t) => open(t) && open(t.to));
      // Side streets with no way out only see the odd car.
      const through = turns.filter((t) => t.to.reach > 400);
      if (through.length) turns = through;
      if (!turns.length) break;
      // Most people stay on the main road.
      const weights = turns.map((t) => (t.straight ? 2 : 1) * t.to.rank);
      let pick = world.random() * weights.reduce((a, b) => a + b, 0), i = 0;
      while (i < turns.length - 1 && (pick -= weights[i]) > 0) i++;
      car.route.push(turns[i], turns[i].to);
      length += turns[i].length + turns[i].to.length;
    }
    // Keep enough behind for the rear axle and to clear the last junction.
    while (car.route.length > 1 && car.s > car.route[0].length + 14) car.s -= car.route.shift()!.length;
  }

  function place(car: Car) {
    const half = car.size[2] / 2;
    const front = { ...along(car.route, car.s + half) }, rear = along(car.route, Math.max(0, car.s - half));
    // A passing car moves out over a few lengths, so its tail follows its nose.
    const fx = front.x + front.dz * car.swing, fz = front.z - front.dx * car.swing;
    const rx = rear.x + rear.dz * car.turned, rz = rear.z - rear.dx * car.turned;
    car.x = (fx + rx) / 2;
    car.z = (fz + rz) / 2;
    car.heading = Math.atan2(fx - rx, fz - rz);
  }

  function spawn(focus: Focus, size: Car['size'], anywhere: boolean) {
    for (let tries = 0; tries < 24; tries++) {
      const spot = spots[Math.floor(world.random() * spots.length)];
      if (!spot) return;
      const d = Math.hypot(spot.x - focus.x, spot.z - focus.z);
      if (d < (anywhere ? 30 : focus.near) || d > focus.far) continue;
      if (!anywhere && !world.hidden(spot.x, spot.z)) continue;
      if (cars.some((c) => Math.hypot(c.x - spot.x, c.z - spot.z) < 24)) continue;
      if (!open(spot.lane)) continue;
      const car: Car = {
        id: ids++, size, route: [spot.lane], s: spot.s, speed: 0, braking: false, swing: 0, turned: 0,
        x: 0, z: 0, heading: 0, waiting: 0, idle: 0, wants: 0, held: [],
      };
      extend(car);
      // Leave room to stop before the first junction.
      const room = spot.lane.line - spot.s;
      if (spot.lane.node.ways > 2 ? room < size[0] : room < 0) continue;
      if (spot.s < spot.lane.free + size[0]) continue;
      car.speed = Math.min(along(car.route, car.s).pace, spot.lane.node.ways > 2 ? Math.sqrt(2 * brake * (room - size[0])) : Infinity);
      place(car);
      cars.push(car);
      return car;
    }
  }

  // Wait at the line until nothing conflicts. A main road goes first.
  function available(car: Car, turn: Turn, first: boolean, distance: number) {
    const { node } = turn;
    if (node.ways < 3 || car.held.includes(turn)) return true;
    const minor = turn.from.rank < node.rank;
    if (minor && first && (distance > 1.6 || car.waiting < 0.7)) return false;
    const order = (t: Turn) => t.from.rank * 2 + (t.straight ? 1 : 0);
    for (const other of cars) {
      if (other === car) continue;
      if (other.held.some((t) => cross(t, turn))) return false;
      if (other.speed < 0.5) {
        // Keep the junction clear when the far side is full.
        const { to } = turn, d = Math.hypot(other.x - to.points[0][0], other.z - to.points[0][1]);
        if (d < to.free + car.size[0] + 3 && other.route.includes(to)) return false;
        continue;
      }
      let ahead = -other.s;
      for (const path of other.route) {
        if (isTurn(path) && path.node === node) {
          const away = ahead - (path.from.length - path.from.line);
          if (ahead > 0 && away < other.speed * 4.5 + 5 && order(path) > order(turn) && cross(path, turn)) return false;
          break;
        }
        ahead += path.length;
        if (ahead > 70) break;
      }
    }
    return true;
  }
  // Claim every junction up to the next place with room to stop.
  function admit(car: Car, index: number, distance: number) {
    const claim: Turn[] = [];
    for (let k = index; k < car.route.length; k++) {
      const path = car.route[k];
      if (!isTurn(path)) continue;
      if (!available(car, path, k === index, distance)) return false;
      claim.push(path);
      if (path.to.node.ways < 3 || path.to.line - path.to.free > car.size[0] + 2) break;
    }
    for (const turn of claim) if (turn.node.ways > 2 && !car.held.includes(turn)) car.held.push(turn);
    return true;
  }

  const probe: Step = { ...here };
  function decide(car: Car, people: (Person & { vx: number; vz: number })[], dt: number) {
    const [length, width] = car.size, half = length / 2, v = car.speed;
    const look = (v * v) / (2 * brake) + 9 + v;
    let target = Infinity;
    const stop = (room: number, speed = 0) => {
      target = Math.min(target, Math.sqrt(Math.max(0, speed * Math.abs(speed) + 2 * brake * Math.max(0, room))) * (room < 0.15 && speed <= 0 ? 0 : 1));
    };
    // Bends ahead.
    for (let d = 0; d <= look; d += 2) {
      const { pace } = along(car.route, car.s + d, probe);
      target = Math.min(target, Math.sqrt(pace * pace + 2 * brake * Math.max(0, d - car.size[2] / 2)));
    }
    // The next line to stop at, or the end of the road.
    let start = -car.s;
    car.held = car.held.filter((turn) => car.route.includes(turn));
    for (const [k, path] of car.route.entries()) {
      if (isTurn(path) && path.node.ways > 2) {
        const line = start - (path.from.length - path.from.line) - half - 0.6;
        const past = start + path.length + path.to.free + half + 0.5 < 0;
        if (past) car.held = car.held.filter((turn) => turn !== path);
        else if (line > look) break;
        else if (!car.held.includes(path) && !admit(car, k, line)) { stop(line); break; }
      }
      start += path.length;
    }
    const end = car.route.reduce((sum, p) => sum + p.length, 0) - car.s;
    if (end < look + half) stop(end - half - 0.5);
    car.waiting = v < 0.25 ? car.waiting + dt : 0;

    // Sweep the path of the car. Swing out gradually as in update().
    const rate = Math.min(0.32, 1.5 / Math.max(1, v));
    const beside = (d: number) => {
      const out = car.wants > car.swing ? Math.min(car.wants, car.swing + rate * d) : Math.max(car.wants, car.swing - rate * d);
      along(car.route, car.s + half + d, probe);
      probe.x += probe.dz * out;
      probe.z -= probe.dx * out;
      return probe;
    };
    const others = cars.filter((c) => c !== car && Math.hypot(c.x - car.x, c.z - car.z) < look + 12);
    let slowest: { person: (typeof people)[number]; d: number; speed: number } | undefined;
    const near = people.filter((p) => Math.hypot(p.x - car.x, p.z - car.z) < look + 12);
    if (others.length || near.length)
      for (let d = 0; d <= look + 4; d += 0.8) {
        const { x, z, dx, dz } = beside(d);
        for (let i = others.length - 1; i >= 0; i--) {
          const other = others[i];
          if (clearance(other, x, z) > width / 2 + 0.25) continue;
          others.splice(i, 1);
          const speed = other.speed * (Math.sin(other.heading) * dx + Math.cos(other.heading) * dz);
          // Two cars nose to nose would wait for each other for ever.
          if (car.idle > 6 && other.idle > 6 && car.id < other.id && speed <= 0 && d > 0.8) continue;
          stop(d - gap, Math.max(0, speed));
        }
        for (let i = near.length - 1; i >= 0; i--) {
          const p = near[i], ahead = Math.min(1.4, d / Math.max(2, v));
          const reach = width / 2 + 0.65;
          if (Math.hypot(p.x - x, p.z - z) > reach && Math.hypot(p.x + p.vx * ahead - x, p.z + p.vz * ahead - z) > reach) continue;
          near.splice(i, 1);
          const speed = Math.max(0, p.vx * dx + p.vz * dz);
          slowest ??= { person: p, d, speed };
          stop(d - 5, speed);
        }
      }
    // Pass a cyclist or someone standing in the lane once the other side is clear.
    if (slowest && !car.wants && slowest.speed < 6 && car.idle + (slowest.speed > 0.8 ? 2 : 0) > 1.5) {
      const { d, speed } = slowest, needed = 26 + d + speed * 9;
      const level = along(car.route, car.s, probe), side = (slowest.person.x - car.x) * level.dz - (slowest.person.z - car.z) * level.dx;
      let straight = d > 2.5 && side < 0.9, start = -car.s;
      for (const path of car.route) {
        if (isTurn(path) && path.node.ways > 2 && start < needed && start + path.length > 0) straight = false;
        start += path.length;
      }
      if (start < needed) straight = false;
      for (let a = 0; straight && a < needed; a += 6) if (along(car.route, car.s + a, probe).pace < 5.5) straight = false;
      for (const other of cars) {
        if (other === car) continue;
        const dx = other.x - car.x, dz = other.z - car.z;
        if (dx * Math.sin(car.heading) + dz * Math.cos(car.heading) > -12 && Math.hypot(dx, dz) < needed + 45) straight = false;
      }
      const out = Math.min(3.1, side + 2.75);
      // Parked cars and poles may stand beyond the other lane.
      for (let a = 0; straight && a < needed; a += 2) {
        along(car.route, car.s + a, probe);
        if (world.clear?.(probe.x + probe.dz * out, probe.z - probe.dx * out) === false) straight = false;
      }
      if (straight) car.wants = out;
    } else if (car.wants) {
      const dx = Math.sin(car.heading), dz = Math.cos(car.heading);
      if (!people.some((p) => { const a = (p.x - car.x) * dx + (p.z - car.z) * dz; return a > -half - 4 && a < 34; })) car.wants = 0;
    }
    return target;
  }

  function update(dt: number, focus: Focus, people: (Person & { vx: number; vz: number })[]) {
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i], d = Math.hypot(car.x - focus.x, car.z - focus.z);
      // Past the end of the modelled road there is nowhere to go.
      const ended = car.idle > 3 && car.route.reduce((n, p) => n + p.length, 0) - car.s < 8;
      const lost = d > focus.far * 1.15 || car.idle > 20 || ended;
      if (d > focus.far * 2 || (ended && d > 110) || (lost && d > 45 && world.hidden(car.x, car.z))) cars.splice(i, 1);
    }
    for (const car of cars) {
      extend(car);
      const target = decide(car, people, dt), v = car.speed;
      const wanted = Math.max(-hardest, Math.min(accelerate * (1 - v / 16), (target - v) / 0.35));
      car.speed = Math.max(0, v + wanted * dt);
      car.braking = wanted < -0.6 || car.speed < 0.2;
      car.idle = car.speed < 0.25 ? car.idle + dt : 0;
      const travel = car.speed * dt;
      car.s += travel;
      const rate = Math.min(0.32, 1.5 / Math.max(1, car.speed)) * travel;
      car.swing += Math.max(-rate, Math.min(rate, car.wants - car.swing));
      car.turned += (car.swing - car.turned) * Math.min(1, travel / car.size[2]);
      place(car);
    }
  }
  return { cars, spawn, update, clear() { cars.length = 0; } };
}
export type Traffic = ReturnType<typeof traffic>;
