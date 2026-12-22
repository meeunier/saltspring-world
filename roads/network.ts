export type Point = [number, number];
export type Road = { kind: string; path: Point[] };
// A segment has two endpoints, two half widths, a surface class and the
// offset of its stripe from the centre. Class 0 clears paint at a junction, -1 is a zebra crossing.
export type Segment = [number, number, number, number, number, number, number, number];
export const cellSize = 12;
export const secondary = 3,
  local = 2,
  service = 1;
export const drives: Road[] = [
  [
    [-119, 141],
    [-141, 136],
    [-175, 115],
    [-206, 91],
    [-231, 69],
    [-244, 14],
  ],
  [
    [-70, 312],
    [-107, 303],
    [-135, 284],
    [-187, 225],
  ],
  [
    [-111, 183],
    [-149, 166],
    [-180, 185],
  ],
].map((path) => ({ kind: 'drive', path: path as Point[] }));

// The four ends of the modelled junction are wider than the adjoining
// streets. Start on their actual curb lines, not the old OSM centre point.
export function approach(path: Point[]) {
  const atJunction = ([x, z]: Point) => x === -30.3 && z === 452.3;
  const points = atJunction(path.at(-1)!) ? [...path].reverse() : path;
  if (!atJunction(points[0])) return { points };
  const [x, z] = points[1];
  if (z < 440)
    return { points: [[-43.8, 415] as Point, ...points.filter((p) => p[1] < 415)], width: 7.2, offset: 1.33 };
  if (z > 460) return { points: [[-19.7, 491] as Point, ...points.filter((p) => p[1] > 491)], width: 7.1 };
  if (x < -30) return { points: [[-72, 454.9] as Point, ...points.filter((p) => p[0] < -83)], width: 7.1 };
  return { points: [[12, 453.25] as Point, ...points.filter((p) => p[0] > 12)], width: 4.45 };
}

export function segments(roads: Road[]) {
  const vehicles = roads.filter((r) => r.kind !== 'path' && r.path.length > 1);
  const degree = new Map<string, number>();
  for (const { path } of vehicles)
    path.forEach((p, i) => {
      degree.set(String(p), (degree.get(String(p)) ?? 0) + (i === 0 || i === path.length - 1 ? 1 : 2));
    });
  const result: Segment[] = [];
  const junctions = new Map<string, number>();
  for (const { kind, path } of vehicles) {
    const type =
      kind === 'secondary' || kind === 'tertiary'
        ? secondary
        : kind === 'drive' || kind === 'service'
          ? service
          : local;
    const half =
      kind === 'secondary'
        ? 4.65
        : kind === 'tertiary'
          ? 3.85
          : kind === 'drive'
            ? 2.5
            : type === service
              ? 2.2
              : 3.35;
    const { points, width, offset } = approach(path);
    const node = (p: Point) => (degree.get(String(p)) ?? 0) > 2;
    // Round bends without moving shared nodes or cutting across a tight lot.
    const line: Point[] = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      if (node(p)) {
        line.push(p);
        continue;
      }
      const towards = ([x, z]: Point): Point => {
        const dx = x - p[0],
          dz = z - p[1],
          t = Math.min(type === service ? 0.3 : 0.48, (type === service ? 1.2 : 13) / Math.hypot(dx, dz));
        return [p[0] + dx * t, p[1] + dz * t];
      };
      const a = towards(points[i - 1]),
        b = towards(points[i + 1]);
      if (Math.hypot(a[0] + b[0] - 2 * p[0], a[1] + b[1] - 2 * p[1]) < 0.25) {
        line.push(p);
        continue;
      }
      const steps = type === service ? 4 : 8;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps,
          s = 1 - t;
        line.push([
          s * s * a[0] + 2 * s * t * p[0] + t * t * b[0],
          s * s * a[1] + 2 * s * t * p[1] + t * t * b[1],
        ]);
      }
    }
    line.push(points.at(-1)!);
    for (const p of points)
      if (node(p)) junctions.set(String(p), Math.max(junctions.get(String(p)) ?? 0, half));
    let distance = 0;
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [u, v] = line[i],
        length = Math.hypot(u - x, v - z);
      if (length < 0.01) continue;
      const taper = (d: number) => half + ((width ?? half) - half) * Math.max(0, 1 - d / 23);
      const split = width && distance < 23 && distance + length > 23 ? (23 - distance) / length : 1;
      const a = x + (u - x) * split,
        b = z + (v - z) * split;
      result.push([
        x,
        z,
        a,
        b,
        taper(distance),
        taper(distance + length * split),
        type,
        i === 1 ? (offset ?? 0) : 0,
      ]);
      if (split < 1) result.push([a, b, u, v, half, half, type, 0]);
      distance += length;
    }
  }
  for (const [key, r] of junctions) {
    const [x, z] = key.split(',').map(Number);
    result.push([x, z, x, z, r + 2, r + 2, 0, 0]);
  }
  return result;
}

export function projection(s: Segment, x: number, z: number) {
  const dx = s[2] - s[0],
    dz = s[3] - s[1];
  const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - s[0] - t * dx, z - s[1] - t * dz) - s[4] - t * (s[5] - s[4]);
}

// Visible crossings in the 2025 CRD 20 cm aerial, aligned with the
// rendered street widths. Hereford/Purvis has its own three crossings.
export const crossings: Segment[] = [
  [-119.7, 164.8, -114.7, 171.4],
  [-58.8, 365.8, -48.7, 364.1],
  [-17.5, 543.9, -13.4, 551.8],
  [-9.9, 554.4, -1.3, 548.1],
  [27.3, 570.6, 26.3, 577.8],
  [22.6, 583.6, 27.8, 588.4],
  [-36, 654.5, -28, 661.7],
].map(([x, z, u, v]) => [x, z, u, v, 1.4, 1.4, -1, 0]);

// Bin short local spans of the network. Fragments only inspect segments
// touching their own cell, including the gravel shoulder and AA margin.
export function network(roads: Road[], paint: Segment[] = []) {
  const lines = [...segments(roads), ...paint];
  if (!lines.length) throw Error('No vehicle segments');
  const col = (x: number) => Math.floor(x / cellSize);
  const padding = (s: Segment) => Math.max(s[4], s[5]) + 4;
  const margin = Math.max(...lines.map(padding));
  const left = col(Math.min(...lines.map((s) => Math.min(s[0], s[2]))) - margin);
  const top = col(Math.min(...lines.map((s) => Math.min(s[1], s[3]))) - margin);
  const width = col(Math.max(...lines.map((s) => Math.max(s[0], s[2]))) + margin) - left + 1;
  const height = col(Math.max(...lines.map((s) => Math.max(s[1], s[3]))) + margin) - top + 1;
  const cells = Array.from({ length: width * height }, () => [] as Segment[]);
  for (const s of lines) {
    const [x, z, u, v] = s;
    const pad = padding(s);
    for (let j = col(Math.min(z, v) - pad); j <= col(Math.max(z, v) + pad); j++)
      for (let i = col(Math.min(x, u) - pad); i <= col(Math.max(x, u) + pad); i++) {
        if (projection(s, (i + 0.5) * cellSize, (j + 0.5) * cellSize) < cellSize * 0.708 + 4)
          cells[(j - top) * width + i - left].push(s);
      }
  }
  const empty: Segment[] = [];
  function nearby(x: number, z: number) {
    const i = col(x) - left,
      j = col(z) - top;
    return i < 0 || j < 0 || i >= width || j >= height ? empty : cells[j * width + i];
  }
  return { lines, cells, left, top, width, height, nearby };
}
export type Network = ReturnType<typeof network>;
