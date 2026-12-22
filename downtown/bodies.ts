import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import dimensions from './vehicles.json' with { type: 'json' };

// Street-level bodies for visitors on foot or on a bike. Everyday invented
// shapes, lofted from a few measurements. The nose points along +X, the tyres
// stand on y = 0 and magenta marks panels painted in the parking space colour.
type Vehicle = keyof typeof dimensions;
type Curve = [x: number, y: number][];
type Colour = [number, number, number];
type Body = {
  axles: [front: number, rear: number];
  wheel: number;
  sill: number;
  // Height of the bonnet, waistline and boot from tail to nose.
  waist: Curve;
  // Where the glass starts and the roof ends at the rear, then at the front.
  cab: [rear: number, roofRear: number, roofFront: number, cowl: number];
  posts: number[];
  doors: number[];
  // Solid panel behind the last side window.
  quarter: number;
  roofWidth: number;
  rugged?: boolean;
  rails?: boolean;
  bed?: [rear: number, front: number];
};

const paint: Colour = [1, 0, 1];
const glass: Colour = [0.13, 0.17, 0.2];
const black: Colour = [0.09, 0.1, 0.105];
const plastic: Colour = [0.17, 0.18, 0.185];
const rubber: Colour = [0.12, 0.12, 0.125];
const alloy: Colour = [0.72, 0.74, 0.75];
const lamp: Colour = [0.9, 0.93, 0.94];
const red: Colour = [0.62, 0.06, 0.05];
const amber: Colour = [0.86, 0.46, 0.1];
const plate: Colour = [0.86, 0.88, 0.89];

const bodies: Record<Vehicle, Body> = {
  saloon: {
    axles: [1.44, -1.38], wheel: 0.33, sill: 0.21,
    waist: [[-2.4, 0.9], [-2.2, 1.0], [-1.6, 1.03], [0.6, 0.97], [1.1, 0.95], [1.9, 0.84], [2.25, 0.73], [2.4, 0.64]],
    cab: [-1.95, -1.0, 0.1, 1.12], posts: [-0.42], doors: [0.72, -0.42, -1.22], quarter: -1.38, roofWidth: 0.72,
  },
  wagon: {
    axles: [1.42, -1.34], wheel: 0.33, sill: 0.22,
    waist: [[-2.37, 0.86], [-2.25, 0.98], [-1.6, 1.0], [0.6, 0.95], [1.1, 0.93], [1.85, 0.84], [2.2, 0.74], [2.37, 0.64]],
    cab: [-2.24, -1.78, 0.12, 1.1], posts: [-0.4, -1.28], doors: [0.72, -0.4, -1.2], quarter: -1.95, roofWidth: 0.74, rails: true,
  },
  compact: {
    axles: [1.32, -1.26], wheel: 0.31, sill: 0.21,
    waist: [[-2.19, 0.84], [-2.05, 0.95], [-1.5, 0.97], [0.55, 0.92], [1.05, 0.91], [1.7, 0.82], [2.02, 0.72], [2.19, 0.62]],
    cab: [-2.06, -1.42, 0.1, 1.1], posts: [-0.4], doors: [0.7, -0.4, -1.12], quarter: -1.3, roofWidth: 0.74,
  },
  trail: {
    axles: [1.45, -1.4], wheel: 0.385, sill: 0.34,
    waist: [[-2.42, 1.02], [-2.3, 1.15], [0.7, 1.13], [1.15, 1.12], [1.95, 1.06], [2.28, 0.98], [2.42, 0.86]],
    cab: [-2.32, -2.06, 0.42, 1.14], posts: [-0.34, -1.3], doors: [0.76, -0.34, -1.2], quarter: -2.1, roofWidth: 0.79, rugged: true, rails: true,
  },
  pickup: {
    axles: [1.62, -1.5], wheel: 0.39, sill: 0.38,
    waist: [[-2.58, 1.12], [-2.5, 1.17], [1.0, 1.15], [1.35, 1.14], [2.1, 1.1], [2.45, 1.02], [2.58, 0.9]],
    cab: [-1.05, -0.92, 0.55, 1.36], posts: [-0.05], doors: [0.94, -0.05, -0.88], quarter: -0.82, roofWidth: 0.77, rugged: true, bed: [-2.5, -1.12],
  },
  square: {
    axles: [1.55, -1.45], wheel: 0.38, sill: 0.38,
    waist: [[-2.5, 1.13], [-2.45, 1.15], [1.0, 1.13], [1.35, 1.13], [2.2, 1.11], [2.42, 1.07], [2.5, 0.96]],
    cab: [-0.6, -0.52, 0.68, 1.3], posts: [], doors: [0.96, -0.4], quarter: -0.42, roofWidth: 0.82, bed: [-2.42, -0.66],
  },
  kei: {
    axles: [1.02, -0.98], wheel: 0.265, sill: 0.33,
    waist: [[-1.69, 0.78], [-1.66, 0.8], [0.26, 0.8], [0.36, 0.98], [1.5, 0.96], [1.62, 0.9], [1.69, 0.76]],
    cab: [0.34, 0.42, 1.14, 1.64], posts: [], doors: [1.2, 0.46], quarter: 0.5, roofWidth: 0.86, bed: [-1.62, 0.22],
  },
};

function along(curve: Curve, x: number) {
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++)
    if (x <= curve[i][0]) {
      const [a, h] = curve[i - 1], [b, k] = curve[i];
      const t = (x - a) / (b - a);
      return h + (k - h) * t;
    }
  return curve.at(-1)![1];
}

function tinted(geometry: T.BufferGeometry, colour: Colour) {
  const shape = geometry.index ? geometry.toNonIndexed() : geometry;
  shape.deleteAttribute('uv');
  const count = shape.getAttribute('position').count;
  shape.setAttribute('color', new T.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => colour[i % 3]), 3));
  return shape;
}
const box = (x: number, y: number, z: number, l: number, h: number, w: number, colour: Colour) =>
  tinted(new T.BoxGeometry(l, h, w).translate(x, y, z), colour);

// Join rows of points with smooth normals but a crisp colour for each panel.
function loft(rows: T.Vector3[][], colour: (i: number, j: number) => Colour) {
  const across = rows[0].length;
  const smooth = new T.BufferGeometry().setFromPoints(rows.flat());
  const order: number[] = [], panels: Colour[] = [];
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j + 1 < across; j++) {
      const a = i * across + j, b = a + across;
      order.push(a, b, a + 1, b, b + 1, a + 1);
      panels.push(colour(i, j));
    }
  smooth.setIndex(order);
  smooth.computeVertexNormals();
  const shape = smooth.toNonIndexed();
  shape.setAttribute('color', new T.BufferAttribute(Float32Array.from(panels.flatMap((c) => Array(6).fill(c).flat())), 3));
  return shape;
}

function wheel(radius: number, width: number, outer: number, rugged?: boolean) {
  const rim = radius * (rugged ? 0.62 : 0.68), half = width / 2;
  const tyre = new T.LatheGeometry(
    [[rim, -half], [radius * 0.93, -half], [radius, -half * 0.7], [radius, half * 0.7], [radius * 0.93, half], [rim, half], [rim * 0.94, half * 0.6]]
      .map(([r, y]) => new T.Vector2(r, y)), 22).rotateX(Math.PI / 2);
  const parts = [
    tinted(tyre, rubber),
    tinted(new T.CircleGeometry(rim, 22).translate(0, 0, half * 0.42), black),
    tinted(new T.RingGeometry(rim * 0.88, rim, 22).translate(0, 0, half * 0.86), alloy),
    tinted(new T.CylinderGeometry(rim * 0.2, rim * 0.24, 0.05, 10).rotateX(Math.PI / 2).translate(0, 0, half * 0.72), alloy),
  ];
  for (let i = 0; i < 5; i++)
    parts.push(tinted(new T.BoxGeometry(rim * 0.2, rim * 0.86, 0.035).translate(0, rim * 0.5, half * 0.72).rotateZ((i * Math.PI * 2) / 5), alloy));
  const shape = mergeGeometries(parts);
  // Turn the far side around, so its spokes also face outwards.
  return outer > 0 ? shape : shape.rotateY(Math.PI);
}

// Moving cars turn their own wheels. +Z faces outwards.
export function runningGear(name: Vehicle) {
  const { axles, wheel: radius, rugged } = bodies[name], side = (dimensions[name][2] / 2) * 0.925;
  const tread = rugged ? 0.25 : name === 'kei' ? 0.15 : 0.215;
  return { axles, radius, across: side - tread / 2 - 0.025, shape: wheel(radius, tread, 1, rugged) };
}

export function body(name: Vehicle, wheels = true) {
  const spec = bodies[name];
  const [length, height, width] = dimensions[name];
  const nose = length / 2, side = (width / 2) * 0.925;
  const { axles, sill, rugged, cab: [rear, roofRear, roofFront, cowl], bed } = spec;
  const arch = spec.wheel + (rugged ? 0.085 : 0.055);
  const waist = (x: number) => along(spec.waist, x);
  // Corners round off in plan. The flanks lean in above and below the waist.
  const plan = (x: number) => {
    const near = Math.max(0, 1 - (nose - Math.abs(x)) / 0.62);
    return side * (1 - (name === 'kei' || name === 'square' ? 0.07 : 0.17) * near * near);
  };
  const lean = (t: number) => (t < 0.45 ? 1 - 0.22 * (0.45 - t) ** 2 : 1 - 0.27 * (t - 0.45) ** 2);
  const flank = (x: number, y: number) => plan(x) * lean((y - sill) / (waist(x) - sill));
  function hem(x: number) {
    let y = sill + Math.max(0, Math.abs(x) - nose + 0.5) * 0.12;
    for (const axle of axles) {
      const d = Math.abs(x - axle);
      if (d < arch) y = Math.max(y, spec.wheel + Math.sqrt(arch * arch - d * d));
    }
    return y;
  }
  const parts: T.BufferGeometry[] = [];

  const stations = new Set<number>([-nose, nose, ...spec.waist.map(([x]) => x)]);
  for (const axle of axles)
    for (let i = 0; i <= 12; i++) stations.add(axle - arch * Math.cos((i * Math.PI) / 12));
  for (const d of [0.04, 0.12, 0.26, 0.44]) stations.add(nose - d).add(d - nose);
  for (const x of bed ?? []) stations.add(x);
  const spread = [...stations].filter((x) => Math.abs(x) <= nose).sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 0.012);
  const levels = [0, 0.14, 0.32, 0.55, 0.78, 0.93, 1];
  const rows = spread.map((x) => {
    const low = hem(x), top = waist(x), ends = Math.max(0, 1 - (nose - Math.abs(x)) / 0.12) * 0.025;
    const half = levels.map((f) => {
      const y = low + (top - low) * f;
      return [y - (f > 0.9 ? ends : 0), flank(x, y) - (f === 1 ? 0.035 : 0) - ends] as const;
    });
    const z = half.at(-1)![1];
    half.push([top + 0.012 - ends, z * 0.86], [top + 0.026 - ends, z * 0.45], [top + 0.03 - ends, 0]);
    return [...half.map(([y, w]) => new T.Vector3(x, y, w)), ...half.slice(0, -1).reverse().map(([y, w]) => new T.Vector3(x, y, -w))];
  });
  const last = rows[0].length - 1;
  parts.push(loft(rows, (i, j) => {
    const row = Math.min(j, last - 1 - j), x = (spread[i] + spread[i + 1]) / 2;
    if (bed && row >= levels.length && x > bed[0] && x < bed[1]) return black;
    return rugged && row === 0 ? plastic : paint;
  }));
  // Close the nose and tail across the same curved sections.
  for (const end of [rows[0], rows.at(-1)!]) {
    const half = end.slice(0, (last >> 1) + 1);
    parts.push(loft(half.map((p) => [1, 0.5, 0, -0.5, -1].map((k) => new T.Vector3(p.x, p.y, p.z * k))), (i) => (i < (rugged ? 2 : 1) ? plastic : paint)));
  }
  // Dark floor and wheel wells.
  parts.push(box(0, sill + 0.08, 0, length - 0.5, 0.12, side * 1.7, black));
  for (const axle of axles) parts.push(box(axle, spec.wheel + arch * 0.52, 0, arch * 2, arch * 1.05, side * 1.5, black));

  // Cabin: painted posts and roof around flush glass.
  const roof = (x: number) => height - 0.028 - 0.045 * ((x - (roofRear + roofFront) / 2) / ((roofFront - roofRear) / 2)) ** 2;
  const crest = (x: number) => {
    const base = waist(x) - 0.012;
    if (x < roofRear) return base + (roof(roofRear) - base) * Math.sin((Math.PI / 2) * ((x - rear) / (roofRear - rear)) ** (roofRear - rear < 0.3 ? 0.8 : 1));
    if (x > roofFront) return base + (roof(roofFront) - base) * Math.sin((Math.PI / 2) * ((cowl - x) / (cowl - roofFront))) ** 0.94;
    return roof(x);
  };
  const cuts = new Set([rear, roofRear, roofFront, cowl, spec.quarter, (roofRear + roofFront) / 2]);
  for (const t of [0.08, 0.3, 0.55, 0.8, 0.93]) cuts.add(rear + (roofRear - rear) * t).add(cowl + (roofFront - cowl) * t);
  for (const x of spec.posts) cuts.add(x - 0.045).add(x + 0.045);
  const cabin = [...cuts].sort((a, b) => a - b);
  const heights = [0, 0.09, 0.45, 0.86, 0.96, 1];
  const hoops = cabin.map((x) => {
    const low = waist(x) - 0.012, top = crest(x);
    const foot = flank(x, waist(x)) - 0.05, share = (top - low) / (height - low);
    const half = heights.map((f) => [low + (top - low) * f, foot + (side * spec.roofWidth - foot) * f * share - (f === 1 ? 0.03 : 0)] as const);
    const z = half.at(-1)![1];
    half.push([top + 0.01 * share, z * 0.9], [top + 0.024 * share, z * 0.45], [top + 0.028 * share, 0]);
    return [...half.map(([y, w]) => new T.Vector3(x, y, w)), ...half.slice(0, -1).reverse().map(([y, w]) => new T.Vector3(x, y, -w))];
  });
  const over = hoops[0].length - 1;
  parts.push(loft(hoops, (i, j) => {
    const row = Math.min(j, over - 1 - j), x = (cabin[i] + cabin[i + 1]) / 2;
    if (row >= heights.length) {
      const front = (cowl - x) / (cowl - roofFront), back = (x - rear) / (roofRear - rear);
      return (front > 0 && front < 0.95) || (back > 0 && back < 0.95) ? glass : paint;
    }
    if (row === 0) return black;
    if (row > 2) return paint;
    if (spec.posts.some((p) => Math.abs(x - p) < 0.045)) return black;
    return x < spec.quarter || x > cowl - (cowl - roofFront) * 0.2 ? paint : glass;
  }));

  for (const s of [1, -1]) {
    // Panel gaps and handles sit just proud of the curved door skins.
    for (const [i, x] of spec.doors.entries()) {
      const low = Math.max(hem(x) + 0.05, sill + 0.1), top = waist(x) - 0.02;
      const line = [0, 0.3, 0.6, 0.85, 1].map((f) => low + (top - low) * f);
      parts.push(loft(line.map((y) => [-0.007, 0.007].map((d) => new T.Vector3(x + d, y, s * (flank(x, y) + 0.004)))), () => black));
      if (i + 1 < spec.doors.length) {
        const behind = spec.doors[i + 1] + 0.15, y = waist(behind) - 0.13;
        parts.push(box(behind, y, s * (flank(behind, y) + 0.012), 0.17, 0.026, 0.03, rugged ? black : paint));
      }
    }
    const mirror = cowl - (cowl - roofFront) * 0.42;
    const top = waist(mirror) + 0.1, z = flank(mirror, waist(mirror));
    parts.push(
      box(mirror, top, s * (width / 2 - 0.07), 0.1, rugged ? 0.19 : 0.13, 0.15, paint),
      box(mirror - 0.053, top, s * (width / 2 - 0.07), 0.01, rugged ? 0.16 : 0.1, 0.12, glass),
      box(mirror + 0.01, top - 0.05, s * (z + width / 2 - 0.12) / 2, 0.05, 0.03, Math.max(0.05, width / 2 - z), black),
    );
    // Arch lips, or wide plastic flares on the trucks.
    const lip = rugged ? 0.05 : 0.014;
    for (const axle of axles) {
      const band = Array.from({ length: 13 }, (_, i) => {
        const from = Math.asin(Math.max(0, (sill - spec.wheel) / arch));
        const angle = from + (i * (Math.PI - 2 * from)) / 12;
        return [0, lip].map((d) => {
          const x = axle + Math.cos(angle) * (arch + d), y = spec.wheel + Math.sin(angle) * (arch + d);
          return new T.Vector3(x, y, s * (flank(x, Math.max(y, sill)) + (rugged ? 0.014 : 0.004)));
        });
      });
      parts.push(loft(band, () => (rugged ? plastic : black)));
      const tread = rugged ? 0.25 : name === 'kei' ? 0.15 : 0.215;
      if (wheels) parts.push(wheel(spec.wheel, tread, s, rugged).translate(axle, spec.wheel, s * (side - tread / 2 - 0.025)));
    }
    const front = waist(nose), back = waist(-nose);
    const w = plan(nose);
    const tall = name === 'pickup' || name === 'square';
    parts.push(
      box(nose - 0.09, front - 0.11, s * w * 0.74, 0.21, tall ? 0.2 : 0.12, w * 0.36, lamp),
      box(nose - 0.1, front - (tall ? 0.24 : 0.19), s * w * 0.8, 0.2, 0.035, w * 0.24, amber),
      box(-nose + 0.09, back - (tall ? 0.2 : 0.13), s * w * (tall ? 0.86 : 0.76), 0.2, tall ? 0.3 : 0.15, w * (tall ? 0.17 : 0.34), red),
    );
    if (spec.rails) {
      const from = roofRear + 0.12, to = roofFront - 0.12;
      parts.push(box((from + to) / 2, height - 0.02, s * side * spec.roofWidth * 0.86, to - from, 0.03, 0.035, black));
    }
  }
  const front = waist(nose), w = plan(nose);
  parts.push(
    box(nose - 0.045, front - (rugged ? 0.17 : 0.13), 0, 0.11, rugged ? 0.22 : 0.1, w * (rugged ? 1.05 : 0.95), black),
    box(nose - 0.04, sill + 0.17, 0, 0.1, 0.1, w * 1.1, black),
    box(nose + 0.012, sill + 0.26, 0, 0.012, 0.15, 0.3, plate),
    box(-nose - 0.012, bed ? sill + 0.12 : waist(-nose) - 0.17, 0, 0.012, 0.15, 0.3, plate),
  );
  if (rugged || bed) parts.push(
    box(nose - 0.02, sill + 0.17, 0, 0.13, 0.17, w * 1.94, rugged ? plastic : alloy),
    box(-nose + 0.02, sill + 0.14, 0, 0.13, 0.17, w * 1.94, rugged ? plastic : alloy),
  );
  if (bed) {
    // A shallow well with a visible front wall, rather than a painted lid.
    const mid = (bed[0] + bed[1]) / 2, y = waist(mid) + 0.035;
    for (const s of [1, -1]) parts.push(box(mid, y, s * side * 0.86, bed[1] - bed[0], 0.035, 0.06, paint));
    parts.push(box(bed[0] - 0.01, y, 0, 0.05, 0.035, side * 1.7, paint));
  }
  const shape = mergeGeometries(parts);
  shape.name = name;
  return shape;
}
