import { porch, loft } from './arrival';
import * as T from 'three';
import { site } from './layout';
import { House, ash, oak, lime, shake, granite } from './house';
const green = '#435847',
  cedar = '#84593b',
  grey = '#766c5e';
const side = Math.PI / 2;
function planks(b: House, w: number, h: number, z: number, axis = 0) {
  const n = Math.ceil(w / 0.24);
  for (let i = 0; i < n; i++) {
    const u = w * ((i + 0.5) / n - 0.5);
    b.box(
      u * Math.cos(axis) + z * Math.sin(axis),
      h / 2,
      z * Math.cos(axis) - u * Math.sin(axis),
      w / n - 0.014,
      h,
      0.052,
      [grey, '#796856', '#645445', '#837467', '#74665a'][(i * 47 + Math.floor(i / 5)) % 5],
      axis,
    );
  }
}
export function barn(scene: T.Scene, ground: (x: number, z: number) => number) {
  // Spa faces up the lane. The guest room doors open onto the east lawn.
  const b = new House(scene, 'The Barn', { ...site.barn, yaw: site.barn.yaw + Math.PI });
  b.walls(0, 0, 9.8, 4.1, 21.6, oak);
  b.roof(0, 4.09, 0, 9.8, 21.6, 3.65, grey, shake);
  planks(b, 9.8, 4.13, 10.81);
  planks(b, 9.8, 4.13, 10.81, Math.PI);
  // Follow the sloping grade outside the level foundation.
  for (let i = 0; i < 23; i++) {
    if (i >= 6 && i <= 15) continue;
    const x = -4.96 + i * 0.46;
    const h = 0.84 + 0.26 * Math.sin(i * 1.34);
    const pos = b.root.localToWorld(new T.Vector3(x, 0, -11.45));
    const y = ground(pos.x, pos.z) - site.barn.level;
    b.shrub(x, y + h * 0.32, -11.2, 1.02, h, 1.19, i % 3 ? '#496d38' : '#759748', i);
    b.grass(x, y + 0.1, -11.68, 0.76, 0.48, 0.69, '#808f49', i);
    for (let j = 0; j < 3; j++)
      b.flower(
        x + 0.18 * Math.cos(j * 2.4),
        y + h * 0.77,
        -11.33 + 0.21 * Math.sin(j * 2.4),
        0.21,
        0.23,
        0.22,
        i % 4 ? '#eddfd0' : '#cb82a3',
        j,
      );
  }
  planks(b, 21.6, 4.1, 4.91, -side);
  b.box(-0.4, 4.91, 11.09, 3.51, 2.93, 1.28, grey);
  b.window(-0.4, 5.03, 11.76, 2.02, 1.53, 2, 0, oak, 3);
  for (let i = 0; i < 18; i++)
    b.box(-2.08 + i * 0.2, 4.9, 11.743, 0.185, 2.91, 0.048, [grey, ash, '#756858'][i % 3]);
  for (let i = 0; i < 32; i++) {
    const x = -4.63 + i * 0.3,
      h = 3.58 - Math.abs(x) * 0.74;
    b.box(x, 4.09 + h / 2, 10.827, 0.281, h, 0.046, [grey, '#796856', '#837467'][i % 3]);
  }
  b.box(-1.15, 1.29, 10.87, 1.45, 2.57, 0.14, cedar);
  b.window(-1.15, 1.84, 10.99, 1.09, 1.11, 3, 0, oak, 3);
  for (const x of [-2.94, -0.19, 2.63]) b.box(x, 1.42, 12.28, 0.17, 2.86, 0.18, grey);
  for (let i = 0; i < 7; i++)
    b.box(-0.18, 3.52 - 0.11 * i, 10.83 + i * 0.288, 6.12, 0.118, 0.47, ash, 0, 0.32);
  b.box(-0.18, 2.7, 12.29, 5.72, 0.2, 0.19, oak);
  for (let i = -6; i <= 6; i++) {
    const l = 2.47 - Math.abs(i) * 0.36;
    for (const sign of [-1, 1])
      b.box(
        1.25 + i * 0.18,
        1.48 + sign * i * 0.18,
        12.3,
        0.054,
        l * 1.4,
        0.047,
        ash,
        0,
        0,
        (sign * Math.PI) / 4,
      );
  }
  for (let i = 0; i < 29; i++)
    b.shrub(
      1.24 + Math.sin(i * 63) * 0.63,
      0.38 + i * 0.063,
      12.32 + 0.24 * Math.sin(i * 3),
      0.5,
      0.75,
      0.44,
      i % 2 ? '#4b672d' : '#779334',
    );
  b.board(-1.25, 2.48, 12.44, 0.98, 0.27, 'Spa', '#24413a', '#f2cc81');
  b.board(3.65, 3.13, 10.94, 1.61, 0.39, 'Hastings House', '#24413a', '#f2cc81');
  b.sign(3.65, 2.09, 11, 1.46, 1.52, (c) => {
    c.fillStyle = '#294a3d';
    c.beginPath();
    c.ellipse(300, 80, 299, 79, 0, 0, 7);
    c.fill();
    c.fillStyle = '#eccf92';
    c.textAlign = 'center';
    c.font = 'bold 27px Georgia';
    c.fillText('WELLSPRING', 300, 72, 496);
    c.font = '24px Georgia';
    c.fillText('SPA', 300, 104);
  });
  for (let j = 0; j < 4; j++) b.box(4.45, -0.19 - j * 0.123, 11.16 + j * 0.44, 2.37, 0.37, 0.46, granite);
  for (let i = 0; i < 6; i++) {
    const z = -8 + i * 3.19;
    b.box(-3.08, 5.55, z, 2.04, 0.14, i % 2 ? 1.94 : 1.2, oak, 0, 0, 0.641);
    b.box(-3.16, 5.65, z, 1.84, 0.115, i % 2 ? 1.74 : 1, '#a2b3b3', 0, 0, 0.641);
    b.window(-4.96, 1.62, z, 2.31, 1.64, 3, -side, oak);
  }
  b.box(-5.36, 3.51, 0, 2.44, 0.21, 22.07, shake, 0, 0, 0.29);
  b.box(-5.81, -0.16, 0, 2.64, 0.32, 16, ash);
  for (let j = -3; j <= 3; j++) b.box(-6.88, -0.78, j * 2.5, 0.2, 1.2, 0.2, oak);
  for (const z of [-3.27, 3.12]) {
    b.box(-5.1, 1.21, z, 0.23, 2.47, 1.83, cedar);
    b.window(-5.23, 1.44, z, 1.56, 1.7, 2, -side, oak);
  }
  b.planter(-2.38, -0.12, 12.39, 0.47);
  b.planter(2.13, -0.12, 12.63, 0.44);
  for (const z of [-5.4, 0, 5.4]) b.planter(-6.64, 0, z, 0.45);
  loft(b);
  b.finish();
  const chairs = new House(scene, 'Barn lawn', { ...site.barn, yaw: site.barn.yaw + Math.PI / 2 });
  for (const x of [-1.48, 1.48]) {
    const pos = chairs.root.localToWorld(new T.Vector3(x, 0, 8.1));
    const y = ground(pos.x, pos.z) - site.barn.level;
    chairs.box(x, y + 0.45, 8.1, 0.72, 0.105, 0.71, lime);
    for (let j = -2; j <= 2; j++)
      chairs.box(x + j * 0.137, y + 0.84, 7.65, 0.12, 1.09, 0.061, lime, 0, -0.26);
    for (const u of [-1, 1]) {
      chairs.box(x + 0.34 * u, y + 0.15, 8.05, 0.072, 1.02, 0.077, lime);
      chairs.box(x + 0.34 * u, y + 0.67, 8.05, 0.11, 0.075, 0.79, lime);
    }
  }
  chairs.finish();
  const r = new House(scene, 'Reception', site.office);
  r.walls(0, 0, 9.8, 3.38, 6.65, oak);
  r.roof(0, 3.38, 0, 6.65, 9.8, 2.26, cedar, shake, true);
  porch(r);
  r.finish();
  const s = new House(scene, 'Housekeeping', site.service);
  s.walls(0, 0, 8.86, 3.8, 18.4, grey);
  s.roof(0, 3.8, 0, 8.86, 18.4, 2.74, grey, shake);
  s.walls(6, -1, 4, 2.7, 6, ash);
  s.box(6, 2.94, -1, 5, 0.27, 6.67, '#d5d2c0');
  for (let i = -2; i <= 2; i++) s.window(-4.45, 1.75, i * 3.58, 2.03, 1.69, 2, -side, oak);
  s.finish();
}

export function cottages(scene: T.Scene) {
  const f = new House(scene, 'Farmhouse', site.farm);
  f.walls(0, 0, 12.2, 3.5, 9.7, lime);
  f.roof(0, 3.49, 0, 9.7, 12.2, 3.76, lime, shake, true);
  // Two small harbour dormers, one long shed dormer on the lane.
  for (const x of [-3.5, 3.5]) {
    f.walls(x, 2.49, 2.58, 5.61, 3.06, lime);
    f.roof(x, 5.6, 2.49, 2.58, 3.06, 1.42, green);
    f.window(x, 4.91, 4.04, 1.61, 1.09, 2, 0, green);
    f.window(x, 1.69, 4.85, 2.49, 1.48, 3, 0, green);
    f.window(x * 1.25, 1.7, -4.87, 1.63, 1.13, 3, Math.PI, green, 2);
    f.stack(x * 1.04, 7.77, -0.97, lime);
    f.window(6.12 * Math.sign(x), 1.62, 0, 1.82, 1.23, 2, side * Math.sign(x), green);
  }
  f.box(0, 4.95, -2.04, 7.5, 2.43, 3.17, lime);
  f.box(0, 6.55, -1.82, 8, 0.22, 4.47, shake, 0, -0.19);
  for (const x of [-2, 2]) f.window(x, 5.32, -3.65, 1.72, 0.71, 3, Math.PI, green, 2);
  f.box(0, 1.28, -4.92, 1.24, 2.55, 0.18, oak);
  for (const x of [-2.21, 2.21]) {
    f.box(x, 1.39, -6.14, 0.15, 2.78, 0.15, green);
    f.box(x * 0.73, 0.85, -6.14, 1.29, 0.12, 0.14, green);
    for (let j = 0; j < 8; j++) f.box(x * 0.73 + j * 0.15 - 0.53, 0.49, -6.14, 0.058, 0.78, 0.07, lime);
  }
  for (let j = 0; j < 3; j++) f.box(0, -0.07 - j * 0.135, -5.59 - j * 0.36, 4.65, 0.19, 1.69, ash);
  f.box(0, 2.98, -5.33, 5.1, 0.22, 2.3, shake, 0, -0.24);
  f.box(0, 1.18, 4.93, 1.46, 2.36, 0.17, green);
  f.window(0, 1.51, 5.02, 1.17, 1.38, 2);
  f.box(0, -0.15, 5.93, 12.47, 0.31, 2.28, ash);
  f.box(0, 3.03, 5.92, 12.99, 0.2, 2.69, shake, 0, 0.23);
  for (let j = -5; j <= 5; j++) f.box(j * 1.21, 1.37, 6.85, 0.11, 2.74, 0.11, lime);
  f.rail(0, 6.96, 12.35);
  f.finish();
  const p = new House(scene, 'Post Cottage', site.post);
  p.walls(0, 0, 6.55, 3.44, 9.3, lime);
  p.roof(0, 3.43, 0, 6.55, 9.3, 2.41, lime, grey);
  p.stack(1.64, 6.26, -0.5, lime);
  p.box(-0.43, 1.25, 4.67, 1.55, 2.5, 0.18, cedar);
  p.window(-0.43, 1.6, 4.79, 1.13, 1.22, 2, 0, oak);
  p.window(1.91, 1.62, 4.67, 1.6, 1.38, 2, 0, green);
  for (const a of [-1, 1])
    for (const z of [-2, 1.2]) p.window(a * 3.29, 1.67, z, 1.68, 1.51, 2, side * a, green);
  p.box(-0.44, 2.94, 5.13, 2.51, 0.16, 1.12, shake, 0, 0.29);
  p.box(-0.44, -0.12, 5.01, 2.61, 0.28, 0.92, granite);
  p.lamp(-1.6, 2.21, 4.7);
  p.finish();
  for (const [index, plot] of [site.upper, site.lower, site.churchill].entries()) {
    const hillside = index < 2,
      h = hillside ? 6.44 : 3.59,
      w = plot.w,
      d = plot.d,
      color = hillside ? '#875434' : '#777962';
    const b = new House(scene, hillside ? 'Hillside Suites' : 'Churchill Cottage', plot);
    b.walls(0, 0, w, h, d, color);
    b.roof(0, h, 0, d, w, hillside ? 2.42 : 2.08, color, shake, true);
    for (let j = 0; j < h / 0.22; j++) b.box(0, j * 0.22, d / 2, w, 0.029, 0.051, oak);
    for (const level of hillside ? [0, 3.2] : [0]) {
      b.box(0, level - 0.11, d / 2 + 0.98, w, 0.22, 2.11, grey);
      b.box(0, level + 1, d / 2 + 2, w, 0.09, 0.15, oak);
      for (let j = 0; j <= w / 0.23; j++)
        b.box(j * 0.23 - w / 2, level + 0.49, d / 2 + 2, 0.06, 1, 0.06, grey);
      for (let i = 0; i < 4; i++) {
        const x = w * ((i + 0.5) / 4 - 0.5);
        b.window(x, level + 1.49, d / 2 + 0.025, w / 4 - 0.85, 1.97, 3, 0, oak);
        b.box(x - w / 8, level + 1.52, d / 2 + 1.97, 0.145, 3.14, 0.145, oak);
      }
      b.window(w / 2 + 0.02, level + 1.56, 0, 2.56, 1.65, 3, side, oak);
    }
    b.box(0, h + 0.15, d / 2 + 1, w + 0.84, 0.19, 3.1, shake, 0, 0.18);
    b.stack(-w * 0.27, h + 2.64, 0);
    for (const x of [-w / 2 + 0.4, w / 2 - 0.4]) b.planter(x, 0, d / 2 + 1, 0.38);
    b.finish();
  }
}
