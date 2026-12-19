import * as T from 'three';
import { Model, type Point } from '../model';
import { apron, deck, heading, station, stationRoof, store, storeRoof, wharfPoint } from './wharf-layout';

const timber = '#51463c',
  curb = '#e9e4ca',
  yellow = '#edbd46',
  iron = '#39434a';
const frame = new T.Matrix4().makeRotationY(-heading);
const [east, south] = wharfPoint(0, 0);
frame.setPosition(east, deck, south);

// Fixed structures go into the village's camera collision index.
export function coastGuard(buildings: Model) {
  const m = new Model();
  const white = '#faf6e9',
    red = '#b42e2d',
    glass = '#e0f1f2';
  const { x, z, width, depth } = station;
  const eave = 3.85,
    rise = stationRoof.rise;
  m.box(x, eave / 2, z, width, eave, depth, white);
  const triangle = new T.Shape([new T.Vector2(-0.5, 0), new T.Vector2(0.5, 0), new T.Vector2(0, 1)]);
  const gable = new T.ExtrudeGeometry(triangle, { depth: 1, bevelEnabled: false });
  m.add(gable, x, eave, z - depth / 2, width, rise, depth, white);
  const slope = Math.atan2(rise, width / 2);
  const span = (width / 2 + stationRoof.overhang) / Math.cos(slope);
  for (const side of [-1, 1]) {
    const u = x + ((side * span) / 2) * Math.cos(slope);
    const h = eave + rise - (span / 2) * Math.sin(slope);
    const roll = -side * slope;
    m.box(u, h + 0.07, z, span, 0.19, stationRoof.depth - 0.1, '#bb3831', 0, 0, roll);
    for (let i = -6; i <= 6; i += 0.6) m.box(u, h + 0.18, z + i, span, 0.045, 0.044, '#de5944', 0, 0, roll);
    const wall = x + (side * width) / 2;
    m.box(wall, 0.18, z, 0.15, 0.36, depth, red);
    for (let j = 2; j < 15; j++) m.box(wall, 0.25 * j, z, 0.035, 0.025, depth, '#bcbdb3');
    for (let i = 0; i < 4; i++) {
      const v = z - 4.5 + i * 3;
      m.box(wall, 1.97, v, 0.14, 1.51, 1.91, red);
      m.light(wall, 1.97, v, 0.18, 1.29, 1.69, glass);
      m.box(wall, 1.97, v, 0.21, 1.3, 0.07, white);
    }
    const end = z + (side * depth) / 2;
    for (const s of [-1, 1]) {
      m.box(x + (s * width) / 2, eave / 2, end, 0.18, eave, 0.18, red);
      m.box(u, h, z + s * (stationRoof.depth / 2 - 0.06), span, 0.27, 0.12, red, 0, 0, roll);
    }
    if (side < 0) {
      m.box(x + 1.85, 1.42, end, 2.9, 2.84, 0.14, red);
      for (let i = 1; i < 9; i++) m.box(x + 1.85, i * 0.31, end, 2.84, 0.028, 0.16, '#8c302b');
    } else {
      m.box(x + 1.85, 1.24, end, 1.32, 2.48, 0.18, red);
      m.light(x + 1.85, 1.68, end, 0.92, 1.23, 0.21, glass);
      m.box(x + 1.85, 2.63, end + 0.55, 2.28, 0.15, 1.36, red, 0, 0.13);
    }
    m.box(x - 1.5, 1.77, end, 2.1, 1.64, 0.15, red);
    m.light(x - 1.5, 1.77, end, 1.9, 1.44, 0.18, glass);
    m.box(x - 1.5, 1.77, end, 0.08, 1.47, 0.21, white);
    for (let j = 0; j < 5; j++) m.box(x, 4.35 + j * 0.1, end, 1.06, 0.07, 0.11, iron);
    m.box(x + 1.85, 3.12, end, 0.75, 0.21, 0.46, iron);
    m.light(x + 1.85, 3.02, end, 0.63, 0.075, 0.39, '#fff1b6');
    for (let j = 0; j < 15; j++) m.box(x, 0.25 * j + 0.17, end, width, 0.025, 0.035, '#bcbdb3');
  }
  m.box(x, eave + rise + 0.13, z, 0.27, 0.16, stationRoof.depth, red);
  for (const v of [8, 12.4]) {
    m.post(x - 1.3, 5.35, v, 0.35, 0.8, '#bdbbb3');
    m.post(x - 1.3, 5.76, v, 0.51, 0.12, iron);
  }

  // Long narrow store with a dark roof and three raised roof lights.
  m.box(store.x, 1.52, store.z, store.width, 3.04, store.depth, '#e5e2d7');
  m.box(store.x, 3.1, store.z, storeRoof.width, 0.22, storeRoof.depth, '#454953');
  for (let v = 1.7; v < 13.7; v += 0.32) m.box(store.x, 1.52, v, store.width + 0.055, 2.93, 0.072, '#c0c3bd');
  for (const v of [3.5, 7.6, 11.7]) {
    m.box(store.x, 3.24, v, 1.45, 0.16, 0.94, '#a5a8a3');
    m.box(store.x, 3.34, v, 1.26, 0.09, 0.78, '#829da6');
  }
  for (const v of [store.z - store.depth / 2, store.z + store.depth / 2]) {
    m.box(store.x, 1.22, v, 2.9, 2.44, 0.09, '#b8bcb8');
    for (const dx of [-1.25, -0.19, 0.19, 1.25]) m.box(store.x + dx, 1.2, v, 0.06, 2.36, 0.16, iron);
  }
  // Two utility cabinets beside the gangway.
  for (const u of [36.2, 38]) {
    m.box(u, 0.87, 1.7, 1.62, 1.74, 1.18, white);
    m.box(u, 1.79, 1.7, 1.73, 0.12, 1.29, '#a3aaa7');
    m.box(u, 0.87, 1.09, 0.045, 1.67, 0.05, iron);
  }
  m.appendTo(buildings, frame);
}

function loadingGear(m: Model) {
  // Yellow hydraulic crane beside the hatched sweep.
  const gold = '#e4a32d';
  m.post(16, 0.17, 0.95, 1.47, 0.34, iron);
  m.post(16, 1.1, 0.95, 1.05, 1.96, gold);
  m.box(16, 2.1, 0.95, 1.48, 1.2, 1.14, gold);
  m.box(17.85, 3.78, 0.95, 4.82, 0.6, 0.56, gold, 0, 0, 0.66);
  m.box(17.82, 3.08, 0.95, 3.65, 0.22, 0.21, iron, 0, 0, 0.87);
  m.box(21, 5.38, 0.95, 2.75, 0.4, 0.45, gold, 0, 0, 0.24);
  m.post(22.32, 4.32, 0.95, 0.043, 2.78, iron);
  m.box(22.32, 2.87, 0.95, 0.23, 0.36, 0.21, gold);
  // Braced steel derrick at the other end of the working face.
  m.post(1, 3.5, 1, 0.27, 7, '#b7b6aa');
  for (const dx of [0, 3.7]) {
    const dz = dx ? 0 : 3.7;
    m.box(1 + dx / 2, 3.2, 1 + dz / 2, 0.16, 0.16, 7.4, iron, dx ? Math.PI / 2 : 0, 1.047);
  }
  m.box(1, 2.62, 3.5, 0.22, 0.25, 5.93, '#acb0aa', 0, -0.56);
  m.box(1, 5.48, 3.5, 0.046, 0.046, 5.62, iron, 0, 0.47);
  m.post(1, 3.03, 6, 0.046, 2.36, iron);
}

export function wharfhead(fixed: Model) {
  const m = new Model();
  const shape = new T.Shape(apron.map(([x, z]) => new T.Vector2(x, -z)));
  const slab = new T.ExtrudeGeometry(shape, { depth: 0.68, bevelEnabled: false });
  slab.rotateX(-Math.PI / 2);
  m.add(slab, 0, -0.68, 0, 1, 1, 1, '#928f86');
  for (let i = 0; i < apron.length; i++) {
    const a = apron[i],
      b = apron[(i + 1) % apron.length];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.1);
    m.beam(a, b, -0.67, 0.32, 0.54, timber);
    // Leave gaps at the road, the shops and the steel gangway.
    if (i < 6 || i > 9) m.beam(a, i === 0 ? [39.4, 0] : b, 0.12, 0.23, 0.25, curb);
    for (let j = 0; j < n; j++) {
      const x = a[0] + ((b[0] - a[0]) * j) / n,
        z = a[1] + ((b[1] - a[1]) * j) / n;
      m.post(x, -4.42, z, 0.51, 8.1, timber);
      if ((i === 0 && x < 39.4) || i === apron.length - 1) {
        m.post(x, -2.91, z, 0.42, 6.67, '#403d38');
        m.post(x, 0.47, z, 0.45, 0.11, curb);
      }
    }
  }
  // Timber bracing, fender rail and ladders along the berthing face.
  const length = apron[1][0],
    bays = Math.ceil(length / 3.1),
    bay = length / bays;
  m.box(length / 2, -2.15, -0.22, length, 0.36, 0.25, timber);
  for (let i = 0; i < bays; i++)
    m.box(
      (i + 0.5) * bay,
      -3,
      0.18,
      Math.hypot(bay, 4.6),
      0.25,
      0.2,
      '#695848',
      0,
      0,
      (i % 2 ? -1 : 1) * Math.atan2(4.6, bay),
    );
  for (const x of [4.5, 31.8]) {
    for (const s of [-1, 1]) m.post(x + s * 0.33, -3.3, -0.45, 0.077, 7.6, yellow);
    for (let j = 0; j <= 20; j++) m.box(x, -j * 0.35, -0.45, 0.67, 0.06, 0.07, yellow);
  }

  const stripe = (a: Point, b: Point, color = yellow) => m.beam(a, b, 0.021, 0.135, 0.026, color);
  // Diagonal stripes clipped to the rectangular and semicircular work areas.
  const corners: Point[] = [
    [0.5, 7],
    [6, 7],
    [6, 15.5],
    [0.5, 15.5],
  ];
  for (let i = 0; i < 4; i++) stripe(corners[i], corners[(i + 1) % 4]);
  for (let sum = 8.8; sum < 21.5; sum += 1.3) {
    const a = Math.max(0.5, sum - 15.5),
      b = Math.min(sum - 7, 6);
    stripe([6.5 - a, sum - a], [6.5 - b, sum - b]);
  }
  let last: Point = [8, 0.5];
  for (let i = 1; i <= 32; i++) {
    const t = (Math.PI * i) / 32;
    const next: Point = [16 - 8 * Math.cos(t), 0.5 + 8 * Math.sin(t)];
    stripe(last, next);
    last = next;
  }
  for (let x = -7; x <= 11; x += 1.25) {
    const chord = Math.sqrt(128 - x * x);
    const a = Math.max(0, (x - chord) / 2),
      b = (x + chord) / 2;
    stripe([16 - x + a, 0.5 + a], [16 - x + b, 0.5 + b]);
  }
  function crossing(x: number, z: number, dx: number, dz: number) {
    const angle = Math.atan2(dz, dx);
    const u = -1.7 * Math.sin(angle),
      v = 1.7 * Math.cos(angle);
    stripe([x, z], [x + dx, z + dz], curb);
    stripe([x + u, z + v], [x + dx + u, z + dz + v], curb);
    for (let i = 0; i < 9; i++) {
      const a = x + (dx * i) / 9,
        b = z + (dz * i) / 9;
      stripe([a, b], [a + dx / 9 + u, b + dz / 9 + v], curb);
    }
  }
  crossing(12.2, 16.1, 13.5, -2);
  crossing(33.3, 28.7, 5.5, -9.9);
  for (const z of [31, 34, 37, 40, 43, 46]) stripe([34.2, z], [39.1, z], curb);
  stripe([39.1, 31], [39.1, 46], curb);
  loadingGear(m);
  m.appendTo(fixed, frame);
}
