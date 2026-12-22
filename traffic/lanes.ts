import { approach, segments, type Point, type Road } from '../roads/network.ts';

// Turn the mapped centrelines into right-hand lanes joined by curved turns.
export type Path = {
  points: Point[];
  // Distance along the path at each point, and the speed its bend allows.
  at: number[];
  pace: number[];
  length: number;
};
export type Lane = Path & {
  rank: number;
  limit: number;
  node: Node;
  turns: Turn[];
  // How far traffic can continue past the end, so cul-de-sacs stay quiet.
  reach: number;
  // Between these two distances the lane is clear of every other lane.
  free: number;
  line: number;
};
export type Turn = Path & { node: Node; from: Lane; to: Lane; straight: boolean; rank: number;
  // Everything a car covers from the stop line until it is out of the way.
  sweep: Point[] };
export type Node = { x: number; z: number; ways: number; rank: number; lanes: Lane[] };

const streets: Record<string, [rank: number, offset: number, half: number, limit: number]> = {
  secondary: [3, 2.05, 4.65, 11],
  secondary_link: [3, 1.6, 3.35, 7],
  tertiary: [2, 1.85, 3.85, 9],
  unclassified: [1, 1.6, 3.35, 8],
  residential: [1, 1.6, 3.35, 7.5],
  // A one-way loop to turn around in.
  loop: [1, 0, 3, 5],
};
const spacing = 2;
// A comfortable sideways pull through a bend.
const grip = 1.9;
const junction: Point = [-30.3, 452.3];

export function measure(points: Point[], limit: number): Path {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const pace = points.map(([x, z], i) => {
    if (!i || i === points.length - 1) return limit;
    const [a, b] = points[i - 1], [c, d] = points[i + 1];
    const turn = Math.abs(Math.atan2((x - a) * (d - z) - (z - b) * (c - x), (x - a) * (c - x) + (z - b) * (d - z)));
    return Math.max(2.4, Math.min(limit, Math.sqrt((grip * (at[i + 1] - at[i - 1])) / 2 / Math.max(1e-4, turn))));
  });
  return { points, at, pace, length: at.at(-1)! };
}

// Use the bends that the street painter draws, so lanes stay on the pavement.
// It keeps the corners where any other street or driveway joins.
function centreline(kind: string, path: Point[], fixed: (p: Point) => boolean): Point[] {
  const line: Point[] = [path[0]];
  for (let from = path[0] === junction ? 1 : 0, i = from; i < path.length; i++) {
    if (i < path.length - 1 && (i === from || !fixed(path[i]))) continue;
    const pieces = i > from ? segments([{ kind, path: path.slice(from, i + 1) }]).filter((s) => s[6] > 0) : [];
    if (from) line.push(path[from]);
    line.push(...pieces.map((s): Point => [s[2], s[3]]));
    from = i;
  }
  return line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.01);
}

function resample(points: Point[]) {
  const { at, length } = measure(points, 1);
  const n = Math.max(1, Math.round(length / spacing));
  const result: Point[] = [];
  for (let i = 0, j = 1; i <= n; i++) {
    const d = (length * i) / n;
    while (j < at.length - 1 && at[j] < d) j++;
    const t = (d - at[j - 1]) / (at[j] - at[j - 1] || 1);
    result.push([points[j - 1][0] + (points[j][0] - points[j - 1][0]) * t, points[j - 1][1] + (points[j][1] - points[j - 1][1]) * t]);
  }
  return result;
}

function soften(points: Point[], passes: number) {
  for (let k = 0; k < passes; k++)
    points = points.map((p, i) => i && i < points.length - 1
      ? [(points[i - 1][0] + 2 * p[0] + points[i + 1][0]) / 4, (points[i - 1][1] + 2 * p[1] + points[i + 1][1]) / 4]
      : p);
  return points;
}

// Keep to the right of the direction of travel.
function shift(points: Point[], offset: number): Point[] {
  return points.map(([x, z], i) => {
    const [a, b] = points[Math.max(0, i - 1)], [c, d] = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(c - a, d - b) || 1;
    return [x - ((d - b) / length) * offset, z + ((c - a) / length) * offset];
  });
}

// Move a lane over a little to pass parked cars, but keep both ends in place.
// Returns false when there is no room.
export function makeRoom(path: Path, clear: (x: number, z: number) => boolean, limit: number) {
  const { points, at, length } = path;
  const aside = (i: number, d: number): Point => {
    const [a, b] = points[Math.max(0, i - 1)], [c, e] = points[Math.min(points.length - 1, i + 1)], [x, z] = points[i];
    const span = Math.hypot(c - a, e - b) || 1;
    return [x + ((e - b) / span) * d, z - ((c - a) / span) * d];
  };
  const needs = points.map((_, i) => [0, 0.2, 0.4, 0.6, 0.8].find((d) => clear(...aside(i, d))) ?? Infinity);
  if (needs.includes(Infinity)) return false;
  if (!Math.max(...needs)) return true;
  // Drift out and back over a few car lengths.
  const moved = points.map((_, i) => Math.max(...needs.map((d, j) => d * Math.min(1, Math.max(0, 1.5 - Math.abs(at[i] - at[j]) / 14)))) );
  if (moved.some((d, i) => d > 0.05 && Math.min(at[i], length - at[i]) < 0.5)) return false;
  const next = moved.map((d, i) => aside(i, d));
  if (next.some((p) => !clear(...p))) return false;
  Object.assign(path, measure(next, limit));
  return true;
}

export function lanes(roads: Road[]) {
  const name = ([x, z]: Point) => x + ',' + z;
  const ways = roads.filter((r) => streets[r.kind] && r.path.length > 1).map(({ kind, path }) => {
    // The modelled junction is wider than the map. Join its actual lanes.
    const { points } = approach(path);
    if (points[0] === path[0] || points[0] === path.at(-1)) return { kind, path };
    // Angled parking takes up the south side of Hereford Avenue.
    const [first, ...rest] = points;
    return { kind, path: [junction, ...(first[0] < -60 ? [[-45, 451.7], [-64, 451.8], [-73, 453.6]] as Point[] : [first]), ...rest] };
  });
  const joined = new Map<string, number>();
  for (const { kind, path } of roads)
    if (kind !== 'path') path.forEach((p, i) => joined.set(name(p), (joined.get(name(p)) ?? 0) + (i && i < path.length - 1 ? 2 : 1)));
  const nodes = new Map<string, Node>();
  const degree = new Map<string, number>();
  for (const { path } of ways)
    path.forEach((p, i) => degree.set(name(p), (degree.get(name(p)) ?? 0) + (i && i < path.length - 1 ? 2 : 1)));
  const inner = new Set(ways.flatMap(({ path }) => path.slice(1, -1).map(name)));
  const node = (p: Point) => {
    const id = name(p);
    let found = nodes.get(id);
    if (!found) nodes.set(id, (found = { x: p[0], z: p[1], ways: degree.get(id)!, rank: 0, lanes: [] }));
    return found;
  };
  const all: Lane[] = [], widest = new Map<string, number>(), edges: { kind: string; path: Point[] }[] = [];
  for (const { kind, path } of ways) {
    let from = 0;
    for (let i = 1; i < path.length; i++) {
      if (i < path.length - 1 && !(degree.get(name(path[i]))! > 2 && inner.has(name(path[i])))) continue;
      const edge = path.slice(from, i + 1);
      from = i;
      edges.push({ kind, path: edge });
      for (const end of [edge[0], edge.at(-1)!]) widest.set(name(end), Math.max(widest.get(name(end)) ?? 0, streets[kind][2]));
    }
  }
  const pairs = new Map<Lane, Lane>(), starts = new Map<Node, Lane[]>();
  for (const { kind, path } of edges) {
    const [rank, offset, , limit] = streets[kind];
    const line = soften(resample(centreline(kind, path, (p) => (joined.get(name(p)) ?? 0) > 2)), 1), { at, length } = measure(line, 1);
    // Stop short of the crossing street.
    const inset = (p: Point) => {
      const count = degree.get(name(p))!;
      return Math.min(length * 0.4, count > 2 ? widest.get(name(p))! + 2.4 : count > 1 ? 2 : 0);
    };
    const a = inset(path[0]), b = length - inset(path.at(-1)!);
    const middle = line.filter((_, i) => at[i] >= a - 0.01 && at[i] <= b + 0.01);
    if (middle.length < 2) continue;
    const both = (kind === 'loop' ? [middle] : [middle, [...middle].reverse()]).map((points, i) => {
      const end = node(i ? path[0] : path.at(-1)!), start = node(i ? path.at(-1)! : path[0]);
      const lane: Lane = { ...measure(soften(shift(points, offset), 2), limit), rank, limit, node: end, turns: [], reach: 0, free: 0, line: 0 };
      lane.line = lane.length;
      end.lanes.push(lane);
      end.rank = Math.max(end.rank, rank);
      starts.set(start, [...(starts.get(start) ?? []), lane]);
      all.push(lane);
      return lane;
    });
    if (both[1]) pairs.set(both[0], both[1]).set(both[1], both[0]);
  }
  for (const lane of all)
    for (const to of starts.get(lane.node) ?? []) {
      if (to === lane || to === pairs.get(lane)) continue;
      const p = lane.points.at(-1)!, before = lane.points.at(-2)!, q = to.points[0], after = to.points[1];
      const gap = Math.hypot(q[0] - p[0], q[1] - p[1]) || 0.01;
      const unit = (u: Point, v: Point) => { const d = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / d, (v[1] - u[1]) / d]; };
      const u = unit(before, p), v = unit(q, after), handle = gap * 0.4;
      const bend = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
      // Nobody makes a hairpin between two merging streets.
      if (Math.abs(bend) > 2.4) continue;
      const steps = Math.max(2, Math.ceil(gap / 1.2));
      const points = Array.from({ length: steps + 1 }, (_, i): Point => {
        const t = i / steps, s = 1 - t;
        const on = (k: 0 | 1) => s * s * s * p[k] + 3 * s * s * t * (p[k] + u[k] * handle) + 3 * s * t * t * (q[k] - v[k] * handle) + t * t * t * q[k];
        return [on(0), on(1)];
      });
      const straight = Math.abs(bend) < 0.6;
      lane.turns.push({ ...measure(points, Math.min(lane.limit, to.limit)), node: lane.node, from: lane, to, straight, rank: Math.min(lane.rank, to.rank), sweep: points });
    }
  // Where streets meet at a sharp angle their lanes overlap well before the
  // corner. Stop short of that, and hold the junction until past it.
  const wide = 2.7, search = 34;
  for (const [node, out] of starts) {
    if (node.ways < 3) continue;
    const touching = [...node.lanes, ...out];
    const near = (lane: Lane, [x, z]: Point, turns: Turn[]) =>
      touching.some((o) => o !== lane && o !== pairs.get(lane) && o.points.some(([u, v]) => Math.hypot(u - x, v - z) < wide)) ||
      turns.some((t) => t.points.some(([u, v]) => Math.hypot(u - x, v - z) < wide));
    const turns = node.lanes.flatMap((l) => l.turns);
    for (const lane of node.lanes) {
      const others = turns.filter((t) => t.from !== lane && t.to !== pairs.get(lane));
      const i = lane.points.findIndex((p, k) => lane.length - lane.at[k] < search && near(lane, p, others));
      if (i >= 0) lane.line = Math.max(0, lane.at[i] - 1);
    }
    for (const lane of out) {
      const others = turns.filter((t) => t.to !== lane && t.from !== pairs.get(lane));
      for (let i = lane.points.length - 1; i >= 0; i--)
        if (lane.at[i] < search && near(lane, lane.points[i], others)) { lane.free = Math.min(lane.length, lane.at[i] + 1); break; }
    }
    for (const t of turns)
      t.sweep = [...t.from.points.filter((_, i) => t.from.at[i] >= t.from.line), ...t.points, ...t.to.points.filter((_, i) => t.to.at[i] <= t.to.free)];
  }
  // Loops can be driven for ever. Everything else ends somewhere.
  for (const lane of all) lane.reach = Infinity;
  for (let changed = true, pass = 0; changed && pass < 200; pass++) {
    changed = false;
    for (const lane of all) {
      const on = Math.max(0, ...lane.turns.map((t) => t.to.reach === Infinity ? Infinity : t.length + t.to.reach));
      const reach = on === Infinity ? Infinity : lane.length + on;
      if (reach !== lane.reach && lane.reach === Infinity) { lane.reach = reach; changed = true; }
    }
  }
  return all;
}
