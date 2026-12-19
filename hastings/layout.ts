import * as T from 'three';
import { court, gradeDrive } from './drive.ts';
import type { Point } from '../model';

// Local east/south metres. Compare CRD 2023 and 2025, not the orientation of
// the guest map. The levels are terraces estimated from the terrain grid.
export type Plot = { x: number; z: number; yaw: number; level: number; w: number; d: number };
const plot = (x: number, z: number, yaw: number, level: number, w: number, d: number): Plot => ({
  x,
  z,
  yaw,
  level,
  w,
  d,
});
export const site = {
  manor: plot(10.7, -173.2, 0.368, 12.1, 21, 14),
  verandah: plot(-2.8, -167.8, 0.368, 12.1, 9, 9),
  farm: plot(41, -197, 0.404, 10.2, 13, 11),
  post: plot(45, -221, 0.421, 10.45, 6.5, 10),
  barn: plot(16.7, -247, 0.428, 12.7, 10, 22),
  office: plot(2, -238, 1.998, 13.5, 10, 7),
  service: plot(13.25, -275, 0.465, 14.9, 9, 18.4),
  upper: plot(-37.5, -198, -1.15, 19.2, 18, 10),
  lower: plot(-18.7, -188, -1.49, 17.5, 17, 9),
  churchill: plot(16, -409, 0.36, 21.65, 12, 14),
  greenhouse: plot(67, -311, -0.745, 14, 7.7, 22),
  parterre: plot(49.6, -241.3, 0.443, 10.3, 21, 14),
};
const plots = Object.values(site);
export function estateClearing(x: number, z: number) {
  return (
    (x > -16 && x < 47 && z > -162 && z < -126) ||
    (x > -53 && x < 83 && z > -290 && z < -142 && z < -137 - Math.abs(x - 18) * 0.31) ||
    (x > -127 && x < 32 && z > -415 && z < -299 + x * 0.21) ||
    (x > -12 && x < 110 && z > -382 + Math.max(x - 25, 0) * 0.69 && z < -260) ||
    (x > -2 && x < 48 && z > -424 && z < -361)
  );
}
export function gradeEstate(x: number, z: number, h: number) {
  if (x < -65 || x > 105 || z < -435 || z > -143) return gradeDrive(x, z, h);
  // The recorded drive rises gently from the barn court to the spa.
  // Smooth the abrupt terrain ridge before fitting the foundations.
  const across = 0.91 * (x - 12) - 0.415 * (z + 238);
  const along = 0.415 * (x - 12) + 0.91 * (z + 238);
  const margin = Math.max(Math.abs(across) - 9, Math.abs(along + 4) - 14);
  if (margin < 6)
    h = T.MathUtils.lerp(12.83 - 0.052 * across - 0.014 * along, h, T.MathUtils.smoothstep(margin, 0, 6));
  // Blend each foundation into the existing slope. Leave the beach untouched.
  for (const p of plots) {
    const u = x - p.x,
      v = z - p.z;
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    const edge = Math.max(Math.abs(c * u - s * v) - p.w / 2, Math.abs(s * u + c * v) - p.d / 2);
    if (edge < 9) h = T.MathUtils.lerp(p.level - 0.27, h, T.MathUtils.smoothstep(edge, 1, 9));
  }
  // Match the wing to the reception slab, with a gradual rise to the north.
  const wing = Math.max(Math.abs(across + 9.6) - 3.6, Math.abs(along + 13) - 5.6);
  if (wing < 4) h = T.MathUtils.lerp(13.23, h, T.MathUtils.smoothstep(wing, 0, 4));
  const bay = Math.hypot(x - 22, z + 172);
  if (bay < 7) h = T.MathUtils.lerp(10.53, h, T.MathUtils.smoothstep(bay, 2, 7));
  const lawn = Math.max(Math.abs(x - 55) - 5, Math.abs(z + 186) - 6);
  if (lawn < 6) h = T.MathUtils.lerp(8.36, h, T.MathUtils.smoothstep(lawn, 0, 6));
  const lane = Math.hypot(x - 10, z + 261);
  if (lane < 10) h = T.MathUtils.lerp(12.49, h, T.MathUtils.smoothstep(lane, 4, 10));
  if (along < -15 && along > -50 && Math.abs(across) < 8) {
    const rise = 12.77 + 3.1 * T.MathUtils.smoothstep(-along, 16, 43);
    h = T.MathUtils.lerp(
      h,
      rise,
      (1 - T.MathUtils.smoothstep(Math.abs(across), 2, 8)) * T.MathUtils.smoothstep(-along, 15, 23) *
        (1 - T.MathUtils.smoothstep(-along, 35, 50)),
    );
  }
  return gradeDrive(x, z, h);
}

// Local coordinates for the two cultivated strips in the west meadow.
// The painted beds, planted rows and grass boundary use the same rotation.
export const crops = {
  x: -31,
  z: -345,
  angle: 0.23,
  rows: [
    ...Array.from({ length: 10 }, (_, j) => ({
      u: -32, v: -11 + j * 2.17, length: 61, width: 1.94, color: j % 2 ? '#7a8b47' : '#869454',
    })),
    ...Array.from({ length: 4 }, (_, j) => ({
      u: -39, v: 18 + j * 2.6, length: 72, width: 2, color: '#768641',
    })),
  ],
};

export function estatePaths(ctx: CanvasRenderingContext2D) {
  ctx.save();
  function path(points: Point[], w = 1.45, color = '#d7ccb5') {
    const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)));
    ctx.beginPath();
    for (const p of curve.getPoints(points.length * 6)) ctx.lineTo(p.x, p.z);
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  path(
    [
      [47, -282],
      [50, -275],
      [61, -260],
      [64, -237],
      [69, -214],
      [71, -198],
      [62, -174],
      [58, -160],
    ],
    0.98,
    '#537672',
  );
  path(
    [
      [5, -240],
      [8, -240],
      [11, -240],
      [13, -238],
    ],
    2.4,
  );
  path(
    [
      [10, -259],
      [7, -260],
      [5, -259],
      [4, -257],
    ],
    2.5,
  );
  path(
    [
      [22, -251],
      [27, -251],
      [30, -246],
      [33, -238],
    ],
    1.4,
  );
  path(
    [
      [37, -208],
      [39, -204],
      [40, -202],
    ],
    1.5,
  );
  // The west pasture includes two cultivated strips beyond the fence.
  ctx.save();
  ctx.translate(crops.x, crops.z);
  ctx.rotate(crops.angle);
  ctx.fillStyle = '#998964';
  ctx.fillRect(-34, -13, 68, 26);
  for (const row of crops.rows) {
    ctx.fillStyle = row.color;
    ctx.fillRect(row.u, row.v, row.length, row.width);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(49, -275, 4.25, 3.5, 0.45, 0, Math.PI * 2);
  ctx.fillStyle = '#436852';
  ctx.fill();
  // Gravel extends to the clapboards and the bench under the loft.
  path(
    [
      [3, -254],
      [6, -245],
      [9, -238],
      [14, -230],
    ],
    8.3,
    '#c7bfb1',
  );
  path(
    [
      [12, -236],
      [18, -233],
      [23, -233],
    ],
    6.8,
    '#c7bfb1',
  );
  // Asphalt ends at the gravel court. The uphill spur enters the other lot.
  path(
    [
      court,
      [0, -266],
      [6, -255],
      [13, -238],
      [22, -218],
      [23, -208],
      [17, -193],
      [14, -180],
    ],
    4.5,
    '#b4aa96',
  );
  path(
    [
      [-56, -242],
      [-46, -225],
      [-30, -226],
      [-18, -233],
    ],
    12,
    '#afa591',
  );
  path(
    [
      [-6, -272],
      [1, -265],
      [4, -257],
    ],
    10,
    '#b2a997',
  );
  path(
    [
      [-44, -224],
      [-47, -210],
      [-55, -207],
      [-41, -202],
      [-26, -212],
      [-18, -202],
      [-4, -194],
      [4, -179],
    ],
    2,
  );
  path(
    [
      [-62, -167],
      [-52, -174],
      [-39, -181],
      [-30, -177],
      [-14, -169],
      [-6, -164],
    ],
    1.5,
  );
  path([
    [-8, -165],
    [0, -160],
    [9, -161],
    [15, -164],
    [27, -169],
    [36, -176],
    [48, -186],
    [59, -190],
    [70, -198],
    [83, -200],
  ]);
  path(
    [
      [14, -169],
      [14, -163],
      [16, -154],
      [13, -149],
    ],
    1.9,
  );
  path([
    [34, -175],
    [37, -180],
    [36, -190],
  ]);
  path([
    [48, -186],
    [49, -190],
    [46, -203],
    [42, -205],
    [38, -214],
    [31, -224],
    [28, -229],
    [22, -229],
    [18, -231],
    [14, -236],
  ]);
  path([
    [26, -223],
    [31, -228],
    [28, -232],
    [23, -228],
    [26, -223],
  ]);
  path([
    [42, -214],
    [47, -217],
    [43, -228],
    [47, -237],
  ]);
  path([
    [25, -229],
    [37, -235],
    [50, -241],
    [67, -250],
  ]);
  path(
    [
      [23, -239],
      [28, -244],
      [45, -248],
      [49, -255],
      [44, -273],
      [58, -293],
      [44, -316],
      [29, -344],
      [27, -369],
      [19, -402],
    ],
    2,
  );
  path(
    [
      [2, -270],
      [14, -287],
      [36, -282],
      [46, -280],
      [58, -293],
      [76, -306],
      [96, -307],
    ],
    1.8,
  );
  path([
    [57, -293],
    [72, -278],
    [96, -295],
  ]);
  path(
    [
      [52, -245],
      [64, -254],
      [77, -263],
      [107, -275],
      [119, -302],
      [104, -344],
      [65, -382],
      [23, -403],
    ],
    1.1,
  );
  path(
    [
      [16, -408],
      [17, -419],
      [12, -435],
    ],
    3,
  );
  // Soft skylight occlusion at the base of each wall, including the shadow
  // side of the buildings, independent of the direction of the sun.
  for (const { x, z, w, d, yaw } of plots) {
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-yaw);
    for (const width of [4.6, 2.8, 1.4]) {
      ctx.strokeStyle = 'rgba(26,35,28,.19)';
      ctx.lineWidth = width;
      ctx.strokeRect(-w / 2, -d / 2, w, d);
    }
    ctx.restore();
  }
  ctx.restore();
}
