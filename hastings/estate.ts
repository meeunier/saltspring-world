import { driveSigns } from './drive-signs';
import { projection, segments } from '../roads/network';
import { court, pastureFence, receptionDrive, roadsideHeight } from './drive';
import { lawn } from './lawn';
import * as T from 'three';
import { Model, type Point } from '../model';
import { House, oak, ash, granite } from './house';
import { crops, site } from './layout';
import { manor } from './manor';
import { barn, cottages } from './lodgings';

type Ground = (x: number, z: number) => number;
function garden(scene: T.Scene, ground: Ground) {
  const b = new House(scene, 'Formal garden', site.parterre);
  b.box(0, -0.253, 0, 21, 0.088, 14.2, '#d6c9b4');
  b.post(0, -0.13, 0, 3.58, 0.25, granite);
  b.post(0, 0.012, 0, 3.11, 0.08, '#567d79');
  b.post(0, 0.29, 0, 0.58, 0.58, granite);
  b.post(0, 0.67, 0, 1.06, 0.2, granite);
  b.rock(0, 0.91, 0, 0.41, 0.46, 0.41, '#b7b399');
  const petals = ['#ec948f', '#ede1a1', '#f9f3de', '#a082bf', '#c35259'];
  for (const a of [-1, 1])
    for (const s of [-1, 1]) {
      // Cut the corners away from the centre circle.
      for (let j = 0; j < 10; j++) {
        const start = 1.02 + Math.max(0, 3.4 - j * 0.48),
          w = 9.64 - start,
          z = s * (1.02 + j * 0.528);
        b.box(a * (start + w / 2), -0.16, z, w, 0.09, 0.54, '#76543c');
        for (let i = 0; i < w; i++) {
          const x = a * (start + 0.45 + i);
          const h = 0.47 + 0.21 * Math.cos(i * 16 + j);
          b.shrub(x, h * 0.39, z, 1.24, h + 0.38, 0.94, j % 3 ? '#56833a' : '#85a23f', i);
          if (j % 3 !== 1) {
            const color = petals[(Math.floor(i / 2) + 2 * j) % 5];
            for (let k = 0; k < 5; k++) {
              const t = i * 33 + j * 19 + k * 2.4;
              const r = 0.13 + 0.065 * Math.sin(t * 17);
              b.flower(
                x + 0.31 * Math.cos(t),
                h + 0.08 + 0.11 * Math.sin(t * 12),
                z + 0.21 * Math.sin(t),
                r * 1.4,
                r,
                r * 1.4,
                color,
                t,
              );
            }
          }
        }
      }
    }
  for (const u of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = u * 10.46,
        z = 1.6 + i * 1.23;
      b.box(x, 1.32, z, 0.16, 3.1, 0.16, ash);
    }
    b.box(u * 10.46, 2.64, 3.95, 0.29, 0.28, 6.16, oak);
    b.box(u * 10.46, 2.64, -3.95, 0.29, 0.28, 6.16, oak);
    for (let i = 0; i < 19; i++) {
      const z = -6.6 + i * 0.71;
      b.box(u * 10.46, 2.87, z, 1.99, 0.18, 0.12, ash);
      b.shrub(u * 10.46, 3, z, 1.72, 0.61, 1.24, i % 2 ? '#628231' : '#759745', i);
    }
    for (let i = 0; i < 5; i++) b.box(u * 10.46, 1.32, -1.6 - i * 1.23, 0.16, 3.1, 0.16, ash);
  }
  b.finish();
  const g = new House(scene, 'Growing house', site.greenhouse);
  const arch = new T.CylinderGeometry(0.5, 0.5, 1, 16, 1, true, Math.PI / 2, Math.PI);
  // Hoop house with a continuous half-round cover and evenly spaced ribs.
  g.add(arch, 0, 0.17, 0, 7.6, 21.9, 7.6, '#adcac5', 0, Math.PI / 2);
  for (let i = 0; i <= 14; i++) {
    const z = -10.91 + i * 1.56;
    for (let j = 0; j < 10; j++) {
      const a = ((j + 0.5) * Math.PI) / 10;
      g.box(3.85 * Math.cos(a), 0.18 + 3.85 * Math.sin(a), z, 0.13, 1.33, 0.092, '#ebeedb', 0, 0, a);
    }
  }
  for (const s of [-1, 1]) {
    for (let i = -7; i <= 7; i++) {
      const h = Math.sqrt(3.8 ** 2 - (i * 0.49) ** 2);
      g.box(i * 0.49, h * 0.5, 10.95 * s, 0.495, h + 0.25, 0.067, '#a1b7b1');
    }
    g.box(0, 1.25, 11 * s, 1.72, 2.66, 0.11, '#6e847d');
  }
  g.finish();
  const m = new Model();
  for (const [cx, cz, angle, rows, len] of [
    [92, -290, 0.82, 14, 24],
    [75, -280, 0.84, 10, 19],
    [51, -330, -0.64, 10, 17],
    [31, -314, -0.63, 6, 14],
  ]) {
    for (let j = 0; j < rows; j++) {
      const u = (j - (rows - 1) / 2) * 1.53;
      for (let k = 0; k < len; k += 1.3) {
        const x = cx + u * Math.cos(angle) + (k - len / 2) * Math.sin(angle),
          z = cz - u * Math.sin(angle) + (k - len / 2) * Math.cos(angle);
        const y = ground(x, z);
        m.box(x, y - 0.04, z, 1.12, 0.35, 1.37, '#73553d', angle);
        m.shrub(x, y + 0.3, z, 1.04, 0.62, 1.42, ['#617929', '#7e9938', '#555f34', '#759438'][j % 4], angle);
      }
    }
  }
  // Follow each existing bed with a line of low, uneven plants.
  const c = Math.cos(crops.angle),
    s = Math.sin(crops.angle);
  for (const row of crops.rows) {
    const v = row.v + row.width / 2;
    for (let u = row.u + 0.52; u < row.u + row.length - 0.4; u += 0.86) {
      const x = crops.x + u * c - v * s,
        z = crops.z + u * s + v * c;
      const h = 0.49 + 0.13 * Math.sin(u * 59 + v);
      m.shrub(x, ground(x, z) + h * 0.27, z, 1.12, h, 1.32, v > 0 ? '#56632e' : '#657433', u * 17);
    }
  }
  m.bake(scene);
}

export function hastingsHouse(
  scene: T.Scene,
  ground: Ground,
  shade: (x: number, z: number, r: number) => void,
) {
  manor(scene, ground);
  barn(scene, ground);
  cottages(scene);
  garden(scene, ground);
  lawn(scene, ground);
  const m = new Model();
  const rand = T.MathUtils.seededRandom;
  rand(760);
  function verge(x: number, z: number, width: number, height: number) {
    const h = height * (0.6 + rand() * 0.6);
    m.grass(
      x,
      ground(x, z) + h * 0.34,
      z,
      width,
      h,
      width,
      rand() < 0.75 ? '#799044' : '#ae9d51',
      rand() * 6.28,
    );
  }
  const lane = segments([{ kind: 'service', path: receptionDrive }]);
  function plant(x: number, z: number, h: number, broad = false) {
    // Move trunks and their undergrowth back onto the wooded bank.
    while (lane.some(s => projection(s, x, z) < Math.max(3.4, h * 0.27))) {
      x -= 1.6;
      z += 1.5;
    }
    const native =
      h >= 15 && (z > -213 || (z > -277 && (x + z) % 5 === 0) || (x < -45 && z <= -385))
        ? 'douglas'
        : broad && [-174, -168, -155, -194, -159].includes(z)
          ? 'arbutus'
          : undefined;
    const height = roadsideHeight(x, z, h);
    m.tree(x, ground(x, z) - 0.35, z, height, true, broad, native);
    shade(x, z, height * 0.38);
    // Break up the bare ground at the northern tree line. Use each existing
    // trunk as a centre, preserving the shared random sequence for the estate.
    if (x < -24 && z <= -385) {
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4 + z,
          d = 1.6 + 1.38 * Math.sin(x + i * 17);
        const u = x + d * Math.cos(a),
          v = z + d * Math.sin(a);
        const size = 0.92 + 0.67 * Math.sin(i * 9 + x);
        m.shrub(u, ground(u, v) + size * 0.32, v, 2 * size, size, 1.8 * size, i % 3 ? '#45572f' : '#627533', a);
      }
    }
    // Low salal beneath the mature trees, with open gaps toward the paths.
    if (h >= 15 && z > -275) {
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4 + x,
          d = 0.61 + 0.77 * Math.abs(Math.sin(i * 18 + z));
        const u = x + d * Math.sin(a),
          v = z + d * Math.cos(a);
        const height = 0.53 + 0.68 * Math.abs(Math.sin(i * 13 + x));
        m.shrub(u, ground(u, v) + height * 0.29, v, 1.36, height, 1.51, i % 3 ? '#42582e' : '#58673b', a);
      }
    }
    if (h > 9 || broad)
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4,
          r = 0.27 + rand() * 0.77;
        verge(x + r * Math.cos(a), z + r * Math.sin(a), 0.69, 0.45);
      }
  }
  // Retain the wooded ridge between the marina and the two hillside blocks.
  for (let i = 0; i < 84; i++) {
    const x = -50 + ((i * 41) % 45),
      z = -287 + ((i * 37) % 76);
    if (x > -11 || Math.abs(z + 0.87 * x + 262) < 6 || Math.abs(z + 227) < 8) continue;
    plant(x, z, 12 + ((i * 43) % 17));
  }
  for (const [x, z, h] of [
    [-46, -187, 18],
    [-39, -174, 8],
    [-29, -194, 12],
    [-27, -206, 13],
    [-13, -208, 22],
    [-8, -194, 23],
    [-17, -168, 11],
    [-8, -182, 19],
    [3, -186, 17],
    [9, -201, 17],
    [21, -194, 11],
    [26, -209, 12],
    [34, -211, 6],
    [53, -228, 7],
    [56, -201, 11],
    [61, -213, 9],
    [59, -252, 8],
    [43, -260, 9],
    [24, -265, 7],
    [6, -294, 12],
    [7, -310, 18],
    [-17, -306, 19],
    [7, -397, 17],
    [41, -410, 15],
    [-10, -155, 4],
    [46, -159, 6],
    [48, -174, 6],
    [75, -193, 11],
    [73, -228, 12],
  ]) {
    plant(x, z, h, h <= 12);
  }
  // Frame the eastern edge of the lawn, clear of the dining terrace.
  m.specimen('arbutus',26,ground(26,-174)-.19,-174,8.8);
  shade(26,-174,4.4);
  // Orchard east of Post Cottage, streamside planting and the wooded
  // edge of the upper pasture. Leave breaks at each of the gravel paths.
  for (let i = 0; i < 13; i++)
    plant(
      58 + (i % 3) * 5.1 + Math.sin(i * 23) * 1.7,
      -206 - Math.floor(i / 3) * 6.05,
      3.8 + Math.sin(i * 7),
      true,
    );
  for (let i = 0; i < 22; i++)
    plant(66 + Math.sin(i * 13) * 3 + i * 1.67, -227 - i * 2.03, 6 + 2.9 * Math.sin(i * 11), i % 4 !== 0);
  for (let i = 0; i < 24; i++) plant(-55 + i * 2.6, -400 + Math.sin(i * 9) * 5, 12 + 6 * Math.sin(i * 7));
  for (let i = 0; i < 18; i++) plant(-12 - i * 2.1, -297 + Math.sin(i * 9) * 3, 12 + 4 * Math.sin(i * 2));
  for (const [x, z, h] of [
    [-29, -174, 6],
    [-13, -179, 10],
    [-36, -178, 8],
    [-9, -172, 9],
    [-46, -213, 12],
    [-4, -218, 20],
    [30, -267, 9],
    [59, -267, 8],
    [52, -278, 9],
    [40, -286, 7],
    [-2, -389, 7],
    [-36, -217, 16],
    [67, -181, 11],
    [77, -214, 17],
  ])
    plant(x, z, h, h < 11);
  for (let i = 0; i < 64; i++) {
    const x = -72 + ((i * 31) % 76),
      z = -409 + ((i * 13) % 42);
    if (z < -414 - 0.28 * (x + 42) || (z > -385 && x < -34)) continue;
    plant(x, z, 11 + ((i * 47) % 13));
  }
  for (let i = 0; i < 34; i++) {
    const x = -44 + ((i * 7) % 33),
      z = -274 + ((i * 11) % 52);
    if (Math.abs(z + 0.87 * x + 262) > 7 && Math.abs(z + 227) > 8) plant(x, z, 14 + ((i * 17) % 11));
  }
  function hedge(points: Point[], flowers = false) {
    for (let j = 1; j < points.length; j++) {
      const [x, z] = points[j - 1],
        [u, v] = points[j],
        n = Math.ceil(Math.hypot(u - x, v - z) / 0.74);
      for (let i = 0; i < n; i++) {
        const a = x + ((u - x) * i) / n,
          b = z + ((v - z) * i) / n,
          y = ground(a, b);
        if (i % 2 === 0) shade(a, b, 1.5);
        const angle = Math.atan2(v - z, u - x);
        for (const side of [-1, 1]) {
          const r = side * (0.54 + rand() * 0.18);
          const cx = a - r * Math.sin(angle),
            cz = b + r * Math.cos(angle);
          verge(cx, cz, 0.74, 0.39);
          if (flowers && rand() < 0.53) {
            const h = 0.42 + rand() * 0.55;
            const cy = ground(cx, cz);
            const color = rand() < 0.52 ? '#9d8ace' : '#cf78a3';
            for (let j = 0; j < 3; j++) {
              const px = cx + 0.14 * Math.sin(j * 2.4),
                pz = cz + 0.14 * Math.cos(j * 2.4);
              const stalk = h * (0.8 + rand() * 0.26);
              m.post(px, cy + stalk * 0.5, pz, 0.014, stalk, '#556d34');
              m.flower(px, cy + stalk, pz, 0.13, 0.34, 0.13, color, j);
            }
          }
        }
        m.shrub(a, y + 0.38, b, 1.58, 1.48 + 0.32 * Math.sin(i * 23), 1.42, i % 3 ? '#52742a' : '#6a8437', i);
        if (flowers)
          for (let k = -2; k <= 2; k++)
            m.flower(
              a + Math.sin(k * 2 + i) * 0.39,
              y + 1 + 0.21 * Math.cos(k + i),
              b + Math.cos(k * 2 + i) * 0.38,
              0.24,
              0.22,
              0.25,
              i % 5 ? '#f6f0cf' : '#dc87b4',
              k,
            );
      }
    }
  }
  hedge(
    [
      [39, -255],
      [44, -261],
      [43, -269],
      [40, -274],
    ],
    true,
  );
  hedge([
    [49, -250],
    [50, -250],
    [58, -253],
    [64, -255],
  ]);
  hedge(
    [
      [65, -244],
      [60, -235],
      [55, -232],
    ],
    true,
  );
  hedge([
    [30, -232],
    [35, -233],
    [42, -234],
  ]);
  hedge(
    [
      [31, -195],
      [32, -199],
      [35, -203],
    ],
    true,
  );
  hedge([
    [41, -204],
    [43, -205],
    [44, -205],
  ]);
  hedge([
    [43, -224],
    [41, -222],
    [40, -218],
  ]);
  hedge(
    [
      [-8, -162],
      [-6, -160],
      [-4, -158],
    ],
    true,
  );
  hedge(
    [
      [32, -187],
      [33, -184],
      [34, -181],
    ],
    true,
  );
  hedge(
    [
      [-2, -248],
      [-3, -252],
      [-5, -255],
    ],
    true,
  );
  hedge([
    [-47, -209],
    [-44, -211],
    [-38, -213],
  ]);
  hedge(
    [
      [4, -397],
      [9, -401],
      [12, -401],
    ],
    true,
  );
  hedge([
    [30, -406],
    [28, -402],
    [22, -402],
  ]);
  hedge(
    [
      [31, -236],
      [29, -241],
      [28, -243],
    ],
    true,
  );
  hedge(
    [
      [41, -248],
      [35, -247],
      [30, -244],
    ],
    true,
  );
  hedge(
    [
      [49, -213],
      [51, -220],
      [48, -227],
    ],
    true,
  );
  hedge(
    [
      [36, -189],
      [40, -190],
      [44, -191],
    ],
    true,
  );
  hedge(
    [
      [19, -187],
      [24, -182],
      [21, -175],
    ],
    true,
  );
  hedge([
    [8, -230],
    [7, -232],
  ]);
  hedge([
    [65, -251],
    [63, -244],
    [56, -231],
  ]);
  hedge([
    [-14, -168],
    [-12, -159],
    [-7, -154],
  ]);
  // Split-rail fence along the water and pasture; the eastern path crosses the brook.
  function rail(points: Point[], levels = [0.53, 1.03]) {
    for (let j = 1; j < points.length; j++) {
      const [x, z] = points[j - 1],
        [u, v] = points[j],
        n = Math.ceil(Math.hypot(u - x, v - z) / 2.7);
      const dx = (u - x) / n,
        dz = (v - z) / n;
      for (let i = 0; i < n; i++) {
        const a = x + dx * i,
          b = z + dz * i,
          y = ground(a, b),
          dy = ground(a + dx, b + dz) - y;
        for (let j = 0; j < 4; j++) verge(a + (dx * j) / 4, b + (dz * j) / 4, 0.92, 0.29);
        m.box(a, y + 0.61, b, 0.17, 1.32, 0.17, ash);
        for (const level of levels)
          m.box(
            a + dx / 2,
            y + dy / 2 + level,
            b + dz / 2,
            0.091,
            0.16,
            Math.hypot(dx, dz, dy) + 0.09,
            ash,
            Math.atan2(dx, dz),
            Math.atan2(-dy, Math.hypot(dx, dz)),
          );
      }
    }
  }
  rail([
    [-9, -156],
    [6, -150],
    [14, -149],
    [22, -152],
    [36, -161],
    [45, -168],
  ]);
  rail(pastureFence, [0.34, 0.7, 1.06]);
  rail([
    [28, -349],
    [45, -344],
    [78, -323],
    [96, -309],
    [111, -288],
    [87, -265],
  ]);
  // Low shrubs and moss-covered stones on the wooded side of the drive.
  const turn = receptionDrive.indexOf(court);
  for (let j = 1; j < turn; j++) {
    const [x, z] = receptionDrive[j - 1], [u, v] = receptionDrive[j];
    const length = Math.hypot(u - x, v - z);
    for (let i = 0; i < length; i++) {
      const d = 3.35 + rand() * 2.1;
      const a = x + ((u - x) * i - (v - z) * d) / length;
      const b = z + ((v - z) * i + (u - x) * d) / length;
      if (a < -97) continue;
      const y = ground(a, b);
      verge(a, b, 1.3, 0.42);
      if (i % 3 === 0) m.rock(a, y + 0.05, b, 0.89, 0.65, 0.74, '#646448', i);
      if (i % 4 !== 1) m.shrub(a, y + 0.15, b, 1.13, 0.33 + rand() * 0.52, 1.18, i % 2 ? '#45572f' : '#58673b', i);
    }
  }
  driveSigns(scene, ground);
  hedge(pastureFence.slice(0, 3));
  m.bake(scene);
}
