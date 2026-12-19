import { guestLot } from './office';
import { car as parkedCar } from '../downtown/car';
import * as T from 'three';
import { Front, iron, silver, sphere, hoop, cedar, navy, white } from './front';

function scooter(m: Front, x: number, z: number, colour: string) {
  const black = '#232831';
  for (const k of [-1, 1]) {
    const v = z + k * 0.636;
    m.add(hoop, x, 0.264, v, 0.53, 0.53, 0.74, black, Math.PI / 2);
    m.add(sphere, x, 0.264, v, 0.207, 0.35, 0.35, silver);
    m.add(sphere, x, 0.264, v, 0.218, 0.19, 0.19, iron);
    m.box(x + k * 0.117, 0.548, z + 0.571, 0.058, 0.638, 0.071, silver, 0, -0.19);
    m.box(x + k * 0.267, 1.19, z + 0.41, 0.023, 0.382, 0.021, silver, 0, -0.18, -k * 0.25);
    m.add(sphere, x + k * 0.308, 1.386, z + 0.38, 0.178, 0.118, 0.082, black);
    m.add(sphere, x + k * 0.119, 0.805, z + 0.616, 0.229, 0.228, 0.178, black);
    m.add(sphere, x + k * 0.119, 0.805, z + 0.654, 0.194, 0.191, 0.146, '#fbe8c1');
    m.add(sphere, x + k * 0.234, 0.972, z + 0.603, 0.113, 0.082, 0.103, '#dc791e');
  }
  m.box(x, 0.325, z, 0.44, 0.137, 1.14, iron);
  m.add(sphere, x, 0.567, z - 0.402, 0.52, 0.373, 0.962, colour);
  m.add(sphere, x, 0.781, z - 0.404, 0.546, 0.198, 0.95, black);
  m.box(x, 0.73, z + 0.466, 0.476, 0.48, 0.207, colour, 0, -0.178);
  m.box(x, 1.048, z + 0.445, 0.843, 0.061, 0.073, black);
  m.add(sphere, x, 0.518, z + 0.655, 0.349, 0.114, 0.512, colour);
}

// A cedar-shingle skirt follows the L-shaped parapet at 126 Upper Ganges.
// It hides the low roof behind it when viewed from the road.
function arcade(
  scene: T.Scene,
  x: number,
  z: number,
  angle: number,
  w: number,
  side: 'west' | 'north' | 'south' | 'east',
) {
  const m = new Front(scene, '126 Upper Ganges – ' + side, x, 4.025, z, angle);
  const shingle = '#766456',
    trim = '#344563',
    stone = ['#6d6460', '#99836d', '#61584d', '#a69a82'];
  m.box(0, 1.7, -0.54, w, 3.4, 1.08, '#bbb4a1');
  const depth = 1.04,
    height = 1.79;
  const tiles = new T.BufferGeometry(),
    positions: number[] = [],
    uv: number[] = [];
  // Taper the eaves into mitred corners where the four roof slopes meet.
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ]) {
    positions.push((u - 0.5) * (w + 1.4 - 2 * depth * v), 3.17 + v * height, 0.7 - depth * v);
    uv.push(u, v);
  }
  tiles.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  tiles.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  tiles.computeVertexNormals();
  const sheet = document.createElement('canvas');
  sheet.width = 1536;
  sheet.height = 192;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#594942';
  c.fillRect(0, 0, sheet.width, 192);
  for (let i = 0; i < 12; i++) {
    let u = -i * 3;
    for (let j = 0; u < 1536; j++) {
      const size = 11 + Math.round(6 * Math.cos(i + j * 53.83));
      c.fillStyle = ['#796b5e', '#8b7b6c', '#998675', '#71685e', '#938272'][
        (j * 13 + i * 3 + Math.floor(j * i * 0.43)) % 5
      ];
      c.fillRect(u, i * 16, size - 0.9, 15);
      u += size;
    }
  }
  const tex = new T.CanvasTexture(sheet);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new T.Mesh(tiles, new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  m.root.add(mesh);
  m.box(0, 3.148, 0.59, w + 1.387, 0.119, 0.23, shingle);
  m.box(0, 4.947, -0.328, w - 0.58, 0.077, 0.19, iron);
  const posts = side === 'west' ? 5 : side === 'north' ? 2 : 4;
  for (let j = 0; j < posts; j++) {
    const u = ((j + 0.5) / posts - 0.5) * w,
      bay = w / posts;
    if (side === 'north' && j === 0) m.glass(u, 1.957, 0.03, bay - 0.72, 0.92, white, 3);
    else if (side === 'north' || side === 'east' || side === 'west' || j === 0) {
      m.glass(u, 1.418, 0.03, bay - 0.509, 2.586, trim, 3);
      if (j % 2 === 0) m.box(u + 0.39, 1.128, 0.243, 0.04, 0.525, 0.052, silver);
    } else {
      m.glass(u - 0.655, 1.854, 0.044, bay - 1.874, 1.184, trim, 2);
      m.glass(u + 1.672, 1.232, 0.067, 1.125, 2.413, trim, 1);
    }
  }
  for (let j = 0; j <= posts; j++) {
    const x = (j / posts - 0.5) * (w - 0.36);
    if (side === 'north' && j === 1) continue;
    if (side === 'south' && j > 0) continue;
    for (let i = 0; i < 22; i++) {
      m.box(x, 0.067 + i * 0.143, 0.074, 0.482, 0.138, 0.389, stone[(i * 7 + j) % 4]);
      m.box(
        x + (i % 2 ? 0.096 : -0.123),
        0.071 + i * 0.143,
        0.274,
        0.185,
        0.117,
        0.036,
        stone[(i * 3 + j + 1) % 4],
      );
    }
  }
  if (side === 'south') {
    m.box(7.492, 1.531, 0.05, 4.894, 3.007, 0.019, '#506e8a');
    m.box(8.759, 1.637, 0.208, 1.815, 1.492, 0.139, white);
    m.glass(8.759, 1.637, 0.311, 1.495, 1.27, trim, 1);
  }
  if (side === 'south' || side === 'north') {
    const u = side === 'north' ? 1.45 : -5.89;
    const sign = m.sign(u, 4.116, 0.217, side === 'north' ? 5.043 : 3.074, 0.846, (c) => {
      c.fillStyle = 'white';
      c.font = '900 126px Arial';
      c.textAlign = 'center';
      c.fillText(side === 'north' ? '↑PUB  ↑CAFÉ' : 'CAFÉ', 300, 129, 584);
    });
    sign.rotation.x = -0.526;
  }
  if (side === 'south') {
    m.box(-2.415, 4.088, 0.195, 2.9, 0.808, 0.029, '#dedbd3', 0, -0.526);
    for (let j = 0; j < 21; j++)
      m.post(
        -w / 2 + 0.11,
        0.256 + j * 0.132,
        0.427,
        0.139,
        0.132,
        ['#9c302c', white, '#36517c', white][j % 4],
      );
  }
  if (side === 'west') {
    m.board(-7.832, 2.802, 0.286, 1.697, 0.398, 'SCOOTER RENTALS', '#ded2b7', '#9e3533');
    m.planter(-8.927, 0, 0.608, 0.351);
  }
  m.finish();
}

function north(scene: T.Scene) {
  const m = new Front(scene, 'North commercial building', -123, 4, -206.8);
  for (const [x, z, w, d] of [
    [6.49, 9.6, 12.98, 19.2],
    [16.49, 14.88, 7.03, 8.6],
  ]) {
    m.box(x, 1.831, z, w, 3.845, d, '#ada898');
    m.box(x, 4.197, z, w - 0.24, 0.945, d - 0.23, '#736d66');
    m.box(x, 4.722, z, w - 0.76, 0.154, d - 0.76, '#656262');
  }
  for (const [x, z, w, d] of [
    [6.5, 0, 13, 0.217],
    [0, 9.6, 0.217, 19.2],
    [10, 19.2, 20, 0.217],
    [13, 5.32, 0.217, 10.64],
    [16.51, 10.6, 7, 0.217],
    [20, 14.97, 0.217, 8.92],
  ])
    m.box(x, 4.829, z, w, 0.203, d, '#b5aba0');
  for (const z of [6.8, 10.56]) m.box(6.43, 4.87, z, 12.74, 0.202, 0.22, '#a79e94');
  m.box(15.27, 4.891, 15, 0.189, 0.191, 8.85, silver);
  m.finish();
  arcade(scene, -123, -197.2, -Math.PI / 2, 19.2, 'west');
  arcade(scene, -113, -187.6, 0, 20, 'south');
  arcade(scene, -116.5, -206.8, Math.PI, 13, 'north');
  arcade(scene, -103, -192.1, Math.PI / 2, 9, 'east');
  const bikes = new Front(scene, 'Scooter parking', -121, 4.06, -208.59, Math.PI);
  for (let i = 0; i < 8; i++)
    scooter(
      bikes,
      -3.56 + i * 1.013,
      Math.sin(i * 7) * 0.18,
      [iron, '#7e2523', '#424852', silver, iron, '#823233', iron, iron][i],
    );
  bikes.finish();
}

function paintShop(scene: T.Scene) {
  const m = new Front(scene, '122 Upper Ganges', -123, 4.046, -161.61, -Math.PI / 2);
  const trim = '#384947';
  m.box(0, 1.872, -9.664, 13.35, 3.765, 19.328, '#bac1ba');
  for (let j = 0; j < 79; j++) {
    const x = (j - 39) * 0.169;
    const h = 6.68 - 0.452 * Math.abs(x);
    m.box(x, h / 2, -9.69, 0.17, h, 19.358, '#abb2ae');
    m.box(x, 1.823, 0.031, 0.171, 3.655, 0.102, trim);
    m.box(x, h / 2, 0.086, 0.025, h, 0.04, '#697572');
  }
  for (const k of [-1, 1]) {
    m.box(3.498 * k, 5.194, -9.654, 7.83, 0.177, 20.21, '#80705c', 0, 0, -k * 0.425);
    m.box(3.498 * k, 5.151, 0.462, 7.89, 0.22, 0.157, '#c2c4b7', 0, 0, -k * 0.425);
    for (let j = 0; j < 25; j++)
      m.box(3.498 * k, 5.29, -19.5 + j * 0.821, 7.819, 0.018, 0.041, '#97816a', 0, 0, -k * 0.425);
  }
  m.glass(0, 5.017, 0.119, 1.42, 0.827, trim, 1);
  m.glass(-2.12, 1.587, 0.117, 3.374, 1.522, trim, 2);
  m.box(-0.88, 3.715, 0.19, 3.447, 0.872, 0.143, '#b62639');
  m.sign(-0.88, 3.715, 0.27, 3.369, 0.822, (c) => {
    c.fillStyle = 'white';
    c.beginPath();
    c.moveTo(6, 139);
    c.lineTo(76, 13);
    c.lineTo(146, 139);
    c.fill();
    c.fillStyle = '#b62639';
    c.fillRect(63, 94, 27, 35);
    c.fillStyle = 'white';
    c.font = 'bold 74px Arial';
    c.fillText('Benjamin Moore', 153, 109, 442);
  });
  // Opposite gable and roller door on the marina side.
  for (let j = 0; j < 18; j++) m.box(0, 0.12 + 0.213 * j, -19.392, 4.36, 0.196, 0.069, '#d5d9d1');
  m.finish();
  const n = new Front(scene, 'Pacific Paint & More', -113.33, 4.046, -168.33, Math.PI);
  for (let j = 0; j < 118; j++) n.box(-9.57 + j * 0.164, 1.786, 0.018, 0.025, 3.574, 0.046, '#969f9b');
  n.glass(6.23, 1.574, 0.044, 4.581, 1.928, trim);
  n.box(6.23, 2.876, 0.77, 5.176, 0.148, 1.774, '#566f90', 0, 0.344);
  n.glass(0.73, 1.245, 0.08, 1.74, 2.435, cedar, 1);
  n.board(0.73, 2.87, 0.163, 2.923, 0.571, 'Benjamin Moore', '#b62639');
  for (const x of [-3.24, -6.89]) n.glass(x, 1.944, 0.026, 1.475, 1.016, trim, 1);
  n.box(3.185, 0.479, 1.02, 1.266, 0.11, 1.373, white, 0, -0.843);
  n.box(3.185, 0.583, 1.17, 1.123, 0.061, 1.163, '#ac383a', 0, -0.843);
  n.finish();
}

function parking(scene: T.Scene) {
  const lot = new Front(scene, 'Upper Ganges Road parking', 0, 4.035, 0);
  function car(x: number, z: number, yaw: number, colour: string, high = false) {
    parkedCar(lot, x, 0, z, colour, yaw - Math.PI / 2, {high});
  }
  const colours = ['#35414b', '#c7cac6', '#f3f0e9', '#46525b', '#a1362c', '#858781', white, iron];
  for (const [x, z, n, angle] of [
    [-120, -183.88, 7, 0],
    [-117, -171.97, 6, Math.PI],
    [-126.54, -195, 3, Math.PI / 2],
    [-111, -211.11, 3, Math.PI],
    [-98.28, -201.7, 4, -0.8],
    [-109.67, -151.934, 2, 0],
  ]) {
    for (let j = 0; j < n; j++) {
      const a = x + j * 2.834 * Math.cos(angle === Math.PI ? 0 : angle),
        b = z - j * 2.834 * Math.sin(angle);
      if ((j === 1 && n === 6) || (j === 3 && n === 7)) continue;
      car(
        a,
        b,
        angle + 0.041 * Math.sin(j),
        n === 6
          ? j === 0
            ? silver
            : j === 2
              ? white
              : colours[j % 4]
          : n === 7
            ? [iron, white, '#313535', iron, '#637285', '#4f4f58', iron][j]
            : colours[(j + Math.floor(-x)) % 8],
        j % 3 === 0 || (n === 7 && j === 1),
      );
      if (n === 6 && j === 0) {
        for (const s of [-1, 1]) lot.box(a + 0.21 + s * 0.236, 1.936, b, 0.041, 0.078, 5.882, silver);
        for (let q = 0; q < 13; q++)
          lot.box(a + 0.21, 1.935, b - 2.754 + q * 0.447, 0.495, 0.038, 0.063, silver);
        for (const l of [-1, 1]) lot.box(a, 1.875, b + l * 0.877, 2.016, 0.06, 0.089, iron);
      }
      if (n > 4) lot.box(a - 1.378, 0.014, b, 0.084, 0.018, 5.62, '#e7e3cd');
    }
  }
  for (const [x, z] of [
    [-128, -170.77],
    [-127, -206.8],
    [-125, -224],
  ]) {
    lot.post(x, 5.7, z, 0.302, 11.619, '#7b6349');
    lot.box(x, 10.37, z, 3.193, 0.163, 0.152, cedar);
  }
  for (const x of [-127.15, -128.39]) {
    for (let j = 0; j < 14; j++) {
      const pitch = 0.068 * Math.cos((Math.PI * j) / 14);
      lot.box(
        x,
        10.773 - 0.827 * Math.sin((Math.PI * j) / 14),
        -205.5 + j * 2.532,
        0.037,
        0.037,
        2.551,
        iron,
        0,
        pitch,
      );
    }
  }
  for (let j = 0; j < 7; j++) lot.box(-128.29, 0.694, -169.8 + j * 2.472, 0.184, 1.388, 0.185, cedar);
  for (const y of [0.557, 1.146]) lot.box(-128.29, y, -162.43, 0.129, 0.138, 14.901, cedar);
  car(-99.36, -180.99, 1.451, '#465663');
  // Leave an empty bay and the aisle between the office and paint shop open.
  const { x, z, yaw, spacing } = guestLot;
  for (let i = -2; i <= 2; i++) {
    const u = x + i * spacing * Math.cos(yaw),
      v = z - i * spacing * Math.sin(yaw);
    lot.box(u, -0.012, v, 0.084, 0.024, 5.42, '#e7e3cd', yaw);
    if (i === 2 || i === 0) continue;
    car(
      u + 0.5 * spacing * Math.cos(yaw),
      v - 0.5 * spacing * Math.sin(yaw),
      yaw,
      i === -2 ? '#465663' : i === -1 ? '#d3d7d4' : '#8d4435',
      i === -2,
    );
  }
  lot.finish();
}
export function roadside(scene: T.Scene) {
  north(scene);
  paintShop(scene);
  parking(scene);
}
