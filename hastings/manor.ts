import { parasol } from '../study/canvas';
import * as T from 'three';
import { attic, House, oak, sash, granite, lime, tile } from './house';
import { site } from './layout';

export function manor(scene: T.Scene, ground: (x: number, z: number) => number) {
  const b = new House(scene, 'Manor House', site.manor);
  b.walls(0, -1.3, 18, 6.38, 9.6, lime);
  b.roof(0, 6.36, -1.3, 9.6, 18, 3.66, lime, tile, true);
  // The east gable is weatherboarded, the west one half timbered.
  for (const side of [-1, 1]) {
    const x = side * 5.75;
    b.walls(x, 0.1, 6.6, 6.4, 10.6, lime);
    b.roof(x, 6.39, 0.1, 6.6, 10.6, 3.48, side < 0 ? lime : '#867e6e');
    b.stone(x, -0.6, 5.44, 6.65, 1.18);
    for (const y of [1.67, 4.84]) {
      b.window(x, y, 5.425, 3.02, 1.56, 4, 0, sash, 6);
      for (const dir of [-1, 1]) b.window(side * 9.07, y, dir * 2.14, 1.1, 1.34, 2, (side * Math.PI) / 2);
    }
    b.box(x, 6.38, 5.49, 6.57, 0.15, 0.19, sash);
    if (side < 0) {
      for (const u of [-1.72, 0, 1.72]) {
        const h = 3.5 - Math.abs(u) * 1.06;
        b.box(x + u, 6.38 + h / 2, 5.48, 0.19, h, 0.2, sash);
      }
      for (const k of [-3.12, 3.12]) b.box(x + k, 3.2, 5.48, 0.2, 6.41, 0.2, sash);
      b.box(x, 3.38, 5.5, 6.57, 0.17, 0.18, sash);
    } else {
      for (let i = 1; i < 16; i++) b.box(x, 6.38 + i * 0.21, 5.414, 6.5 - i * 0.39, 0.035, 0.045, '#655e56');
      for (const v of [2.4, 2.87, 3.34, 3.81]) b.box(x, v, 5.411, 4.04, 0.065, 0.036, '#d6cdb8');
    }
    b.stack(x + side * 0.25, 11.01, -1.65);
    for (let j = 0; j < 12; j++) b.box(side * 9.27, 6.19, -5.05 + j * 0.93, 0.56, 0.19, 0.13, oak);
  }
  // The snug, east bay and exposed stone lower door step down with the lawn.
  b.walls(10.5, -2.28, 3.4, 3.32, 5, lime);
  b.box(10.46, 3.45, -2.28, 4, 0.29, 5.55, tile, 0, 0.12);
  b.window(10.6, 1.89, 0.23, 2.85, 2.21, 4);
  b.window(12.22, 1.91, -2.29, 4, 2.2, 6, Math.PI / 2);
  b.walls(9.3, 3.41, 1.92, 2.94, 2.95, lime);
  b.stone(9.32, -0.9, 4.94, 2.02, 2);
  b.box(9.38, -0.6, 5.08, 0.99, 1.7, 0.09, oak);
  b.window(9.63, 1.61, 4.89, 1.29, 1.99, 2);
  b.window(10.27, 1.61, 3.4, 2.77, 1.99, 4, Math.PI / 2);
  b.box(9.65, 3.27, 3.4, 2.4, 0.22, 3.45, tile, 0, 0, -0.32);
  b.window(0, 4.94, 3.53, 4.54, 1.07, 7);
  b.box(0, 1.36, 3.54, 1.78, 2.72, 0.14, sash);
  b.box(0, 1.27, 3.59, 1.42, 2.56, 0.16, oak);
  b.window(0, 1.77, 3.68, 0.91, 0.88, 2);
  b.box(0, 3.67, 4.75, 5.69, 0.25, 3.28, tile, 0, 0.42);
  for (const x of [-2.05, 2.05]) {
    b.box(x, 1.56, 5.99, 0.2, 3.12, 0.2, sash);
    b.box(x * 0.83, 2.62, 6, 0.14, 1.18, 0.18, sash, 0, 0, -Math.sign(x) * 0.68);
    b.lamp(x * 0.6, 2.07, 3.56);
  }
  b.box(0, 3.03, 6.03, 5.34, 0.21, 0.23, oak);
  for (let i = 0; i < 3; i++) b.box(0, -0.12 - i * 0.115, 5 + i * 0.39, 4.35 + i * 0.44, 0.235, 3.4, granite);
  // Garden terrace on the west, overlooking the harbour.
  b.walls(-10.66, -1, 3.6, 3.55, 6, lime);
  b.box(-10.6, 3.84, -1, 4.3, 0.36, 7.6, tile, 0, 0.16);
  const v = new House(scene, 'Verandah', site.verandah);
  v.walls(0, 0, 8.4, 3.73, 7.5, oak);
  v.roof(0, 3.71, 0, 8.4, 7.5, 2.38, lime);
  v.add(attic, 0, 3.76, 3.81, 7.04, 2, 0.05, '#284354');
  for (let j = -2; j <= 2; j++) {
    const h = 1.98 - Math.abs(j) * 0.663;
    v.box(j * 1.16, 3.75 + h * 0.5, 3.89, 0.135, h, 0.135, lime);
    v.window(j * 1.62, 1.99, 3.76, 1.46, 2.72, 2, 0, oak, 6);
    v.window(-4.21, 1.96, j * 1.46, 1.28, 2.77, 2, -Math.PI / 2, oak, 6);
  }
  v.box(0, 3.75, 3.85, 8.58, 0.15, 0.12, lime);
  v.stone(0, -0.49, 9.45, 10.1, 0.97);
  v.box(0, -0.105, 6.6, 10.05, 0.21, 5.7, '#b29f88');
  for (const x of [-3.2, 0, 3.2]) {
    v.post(x, 0.4, 6.3, 0.09, 0.8, oak);
    v.post(x, 0.81, 6.3, 1.47, 0.09, lime);
    for (const side of [-1, 1]) {
      v.box(x, 0.42, 6.3 + side, 0.62, 0.09, 0.52, oak);
      v.box(x, 0.7, 6.3 + side * 1.21, 0.62, 0.62, 0.098, oak);
      for (const dx of [-0.21, 0.21]) v.post(x + dx, 0.21, 6.3 + side, 0.052, 0.42, oak);
    }
    if (x !== 0) {
      v.post(x, 1.61, 6.3, 0.064, 3.24, oak);
      v.add(parasol(1.56, 0.71, 10), x, 2.95, 6.3, 1, 1, 1, '#6191b0');
    }
  }
  for (const x of [-4.62, 4.62]) for (const z of [4.54, 8.61]) v.planter(x, 0, z, 0.58);
  v.finish();
  // The ground drops away from the stone plinth on the east side.
  const { yaw, x: mx, z: mz, level } = site.manor;
  function soil(x: number, z: number) {
    return (
      ground(mx + x * Math.cos(yaw) + z * Math.sin(yaw), mz + z * Math.cos(yaw) - x * Math.sin(yaw)) - level
    );
  }
  // Keep the garden independent of the forest and mooring random sequences.
  let seed = 313;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const [x, z, h, width, c] of [
    [-9, 6.9, 3.74, 1.18, '#43552c'],
    [-6.1, 6.79, 1.82, 1.35, '#475f31'],
    [-3.42, 6.52, 2.26, 1.1, '#697c37'],
    [3.62, 6.5, 3.06, 1.16, '#394f32'],
    [6.28, 6.71, 2.02, 1.41, '#88913f'],
    [10.1, 1.3, 2.8, 0.96, '#48612e'],
  ] as const) {
    const foot = soil(x, z);
    b.shrub(x, foot + h * 0.39, z, width * 1.79, h, 1.64, c, x);
    for (let i = 0; i < 38; i++) {
      const t = i / 38,
        a = i * 2.4,
        r = (0.59 + 0.28 * rand()) * Math.sqrt(1 - (1.64 * t - 0.71) ** 2);
      const u = x + Math.cos(a) * r * width,
        v = z + Math.sin(a) * r;
      const span = 0.47 + 0.49 * rand();
      b.shrub(u, foot + h * (0.09 + t * 0.79), v, span, span * (0.87 + 0.52 * rand()), span, c, a);
    }
    // Mixed low foliage under the taller shrubs hides the foundation seam.
    for (let i = 0; i < 21; i++) {
      const u = x + (rand() - 0.5) * width * 2.15,
        v = z + 0.65 + rand() * 0.48;
      const y = soil(u, v),
        h = 0.33 + rand() * 0.54;
      b.shrub(u, y + h * 0.32, v, 0.73, h, 0.62, ['#446036', '#334b2e', '#708045', '#657443'][i % 4], i);
      b.grass(u, y + h * 0.45, v + 0.19, 0.49, h * 1.26, 0.43, '#829352', i);
      if (i % 4 === 0) b.flower(u, y + h * 0.8, v + 0.13, 0.18, 0.19, 0.15, i % 3 ? '#f5e5cc' : '#aa627e', i);
    }
  }
  for (let j = 0; j < 4; j++) {
    const x = [-8.57, -2.84, 2.62, 8.41][j];
    for (let i = 0; i < 52; i++) {
      const y = i * 0.065 + 0.07,
        u = x + 0.08 * Math.sin(i * 0.416 + j) + 0.24 * Math.sin(i * 0.124 + j * 2) + 0.08 * Math.sin(4 * i);
      b.shrub(u, y, 5.51, 0.26, 0.33, 0.18, i % 3 ? '#54723d' : '#749647', i);
      if (i % 3 === 0) b.flower(u + 0.13, y, 5.605, 0.11, 0.13, 0.09, i % 2 ? '#f3e6b3' : '#d5878a');
    }
  }
  for (let i = 0; i < 108; i++) {
    const x = -10.8 + i * 0.208,
      z = x < 1 ? 8 + Math.cos(i * 0.17) * 0.64 : 10.61 + Math.sin(i * 0.18) * 0.51;
    if (Math.abs(x) < 1.45) continue;
    const y = soil(x, z);
    const h = 0.31 + 0.16 * Math.cos(i * 0.48) + 0.16 * rand();
    b.shrub(x, y + h * 0.47, z, 0.81, h + 0.23, 0.78, i % 3 ? '#475d32' : '#556b36', i);
    for (let j = 0; j < 3; j++) {
      const u = x + 0.22 * (rand() - 0.5),
        v = z + 0.38 * (j - 1) + 0.14 * rand();
      const height = h + 0.07 + rand() * 0.26;
      b.grass(u, y + height * 0.43, v, 0.36, height, 0.36, j === 2 ? '#808e47' : '#687538', i + j);
      if (rand() < 0.74)
        b.flower(
          u,
          y + height,
          v,
          0.14,
          0.15,
          0.14,
          ['#e0ad66', '#cb5c58', '#fff5dc', '#d08999', '#947fae'][Math.floor((i + j) / 5) % 5],
          i,
        );
    }
  }
  b.finish();
}
