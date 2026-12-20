import { DockDetail, meter, meterGlass, servicePlate } from './fuel-detail';
import * as T from 'three';
import { Model } from './model';
import { dockName, fuelPoint, yaw } from './fuel-views';
export { fuelPoint, fuelPose, fuelTarget, fuelViews, type FuelView } from './fuel-views';

const cream = '#faf6e6',
  trim = '#164640',
  charcoal = '#232d33',
  zinc = '#a9b7b5',
  gold = '#f7af21';
const timber = '#986343',
  red = '#c93827',
  glass = '#345665';
type XYZ = [number, number, number];
const ring = new T.TorusGeometry(0.5, 0.097, 10, 44);
const barrel = new T.CylinderGeometry(0.5, 0.398, 1, 16);

export function fuelDock(floats: T.Group, fixed: Model) {
  const group = new T.Group(),
    m = new Model();
  const [x, z] = fuelPoint(0, 0);
  group.name = dockName;
  group.position.set(x, 0, z);
  group.rotation.y = yaw;
  floats.add(group);
  // Decals face out across the basin. Keep the lettering crisp on oblique views.
  function sign(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    paint: (c: CanvasRenderingContext2D) => void,
  ) {
    const sheet = document.createElement('canvas');
    sheet.width = 768;
    sheet.height = Math.round((768 * h) / w);
    const c = sheet.getContext('2d')!;
    c.scale(sheet.width / 600, sheet.height / 200);
    paint(c);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const face = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0x777777 }),
    );
    face.position.set(x, y, z);
    group.add(face);
    return face;
  }
  function label(c: CanvasRenderingContext2D, text: string, y: number, size: number, ink: string) {
    c.fillStyle = ink;
    c.font = 'bold ' + size + 'px Arial';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 300, y, 554);
  }
  function pipe(points: XYZ[], diameter: number, colour: string) {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    m.add(new T.TubeGeometry(line, points.length * 10, diameter / 2, 12), 0, 0, 0, 1, 1, 1, colour);
  }

  // Continuous fuel face, wider office platform and the landing behind the pumps.
  function deck(a: number, b: number, back: number, front: number) {
    const width = b - a,
      depth = front - back;
    m.box((a + b) / 2, 0.18, (back + front) / 2, width, 0.8, depth, '#46463b');
    const n = Math.ceil(width / 0.205);
    for (let i = 0; i < n; i++) {
      const u = a + (width * (i + 0.5)) / n;
      m.box(
        u,
        0.634,
        (back + front) / 2,
        width / n - 0.009,
        0.14,
        depth,
        ['#ad9478', '#bc9e7e', '#b69a7d', '#c2a783', '#bfa887'][i % 5],
      );
    }
  }
  deck(-43, 14.46, -1.95, 2.15);
  deck(-7.8, 12.85, -10.5, -1.95);
  deck(-23, -18.8, -4.5, -1.95);
  m.box(-14.5, 0.49, 2.17, 57, 0.42, 0.175, gold);
  m.box(-14.5, 0.23, 2.19, 57, 0.1, 0.2, charcoal);
  for (let i = -41; i < 14; i += 3.6) {
    m.box(i, 0.36, 2.32, 0.31, 0.63, 0.21, '#353b40');
    m.box(i, 0.39, 2.435, 0.12, 0.48, 0.02, '#606264');
    m.post(i, 0.761, 1.88, 0.095, 0.16, zinc);
    m.box(i, 0.85, 1.88, 0.54, 0.07, 0.09, charcoal);
    for (const dx of [-0.15, 0.15]) m.post(i + dx, 0.743, 1.88, 0.06, 0.08, charcoal);
  }
  for (const [u, v] of [
    [-32, -1.55],
    [-16, -1.55],
    [-7.45, -9.9],
    [12.42, -9.95],
    [12.46, -2.54],
  ]) {
    const [px, pz] = fuelPoint(u, v);
    fixed.post(px, -1.6, pz, 0.53, 12, '#51453b');
    fixed.post(px, 4.42, pz, 0.56, 0.14, cream);
    m.post(u, 0.82, v, 0.69, 0.27, charcoal);
  }

  function windowGlass(u: number) {
    sign(u, 2.21, -3.799, 1.227, 1.507, (c) => {
      const sky = c.createLinearGradient(0, 0, 0, 200);
      sky.addColorStop(0, '#193348');
      sky.addColorStop(0.46, '#91b4be');
      sky.addColorStop(0.53, '#4d787f');
      sky.addColorStop(1, '#172f3c');
      c.fillStyle = sky;
      c.fillRect(0, 0, 600, 200);
      c.fillStyle = '#274653';
      c.beginPath();
      c.moveTo(0, 105);
      for (let i = 0; i <= 600; i += 5)
        c.lineTo(i, 77 - 8 * Math.sin((u * 160 + i) * 0.009) - 6 * Math.sin(i * 2.17));
      c.lineTo(600, 105);
      c.fill();
      for (const q of [113, 389]) {
        c.fillRect(q, 46, 4, 67);
        c.fillRect(q - 69, 111, 166, 3);
      }
      c.fillStyle = '#d5e8e621';
      for (const dx of [11, 90, 321]) c.fill(new Path2D('M' + dx + ' 200 l270 -200 h53 l-270 200Z'));
    });
  }
  // Low office, green trim, service window and payment shelf.
  m.box(4.74, 2.145, -6.47, 10.45, 2.88, 4.96, cream);
  for (let i = 0; i < 64; i++) m.box(-0.39 + i * 0.163, 2.14, -3.979, 0.018, 2.79, 0.027, '#bbc5b7');
  m.box(4.74, 3.635, -6.47, 10.96, 0.18, 5.64, '#999ea1');
  m.box(4.74, 3.55, -3.635, 11, 0.212, 0.09, trim);
  m.box(4.74, 0.84, -3.95, 10.52, 0.25, 0.095, trim);
  for (const u of [-0.46, 9.94]) {
    m.box(u, 2.17, -3.954, 0.13, 2.8, 0.14, trim);
    m.box(u + Math.sign(u) * 0.27, 3.55, -6.48, 0.1, 0.2, 5.64, trim);
  }
  for (let i = 0; i < 27; i++) m.box(-0.52 + i * 0.402, 3.742, -6.48, 0.029, 0.04, 5.54, '#cad0c9');
  for (const u of [1.07, 6.98]) {
    m.box(u, 2.21, -3.91, 1.39, 1.67, 0.12, trim);
    m.box(u, 2.21, -3.829, 1.235, 1.53, 0.048, glass);
    windowGlass(u);
    m.box(u, 2.52, -3.78, 1.235, 0.046, 0.046, cream);
    m.box(u, 2.2, -3.78, 0.046, 1.54, 0.046, cream);
    m.box(u, 1.36, -3.79, 1.52, 0.085, 0.28, trim);
  }
  m.box(8.86, 1.96, -3.91, 1.26, 2.52, 0.16, trim);
  m.box(8.86, 1.91, -3.812, 1.09, 2.4, 0.055, '#d7e3de');
  m.box(8.86, 2.44, -3.77, 0.85, 0.94, 0.04, glass);
  m.rock(8.45, 1.68, -3.73, 0.12, 0.12, 0.11, '#c19b52');
  m.box(4.08, 2.26, -3.89, 3.77, 1.57, 0.19, trim);
  m.box(4.08, 2.26, -3.78, 3.52, 1.39, 0.055, '#263538');
  sign(4.08, 2.23, -3.747, 3.49, 1.33, (c) => {
    const shade = c.createLinearGradient(0, 0, 0, 200);
    shade.addColorStop(0, '#111e24');
    shade.addColorStop(0.6, '#79604a');
    shade.addColorStop(1, '#213039');
    c.fillStyle = shade;
    c.fillRect(0, 0, 600, 200);
    c.fillStyle = '#bca583';
    c.fillRect(405, 68, 126, 85);
    c.fillStyle = '#4b7177';
    c.fillRect(409, 71, 119, 79);
    c.fillStyle = '#9db5a2';
    c.fill(new Path2D('M410 71H528L490 96L454 99L439 126L410 138Z'));
    c.fillStyle = '#e8dfbe';
    c.fillRect(65, 76, 65, 68);
    c.fillStyle = trim;
    for (let i = 0; i < 6; i++) c.fillRect(72, 84 + i * 9, 44, 2);
    c.fillStyle = '#242c30';
    c.fillRect(160, 82, 117, 73);
    c.fillRect(215, 140, 11, 28);
    c.fillRect(300, 118, 50, 45);
    c.fillStyle = '#b1b0a0';
    c.fillRect(305, 121, 40, 11);
    c.fillStyle = '#c8daba';
    c.fill(new Path2D('M528 83L497 114L506 122L474 148H528Z M474 110L452 131L466 128Z'));
    c.strokeStyle = '#ffffff55';
    c.lineWidth = 0.8;
    for (let i = 1; i < 6; i++) c.strokeRect(409, 71, i * 19, 79);
    for (let i = 1; i < 4; i++) c.strokeRect(409, 71, 119, i * 19);
    c.fillStyle = '#f7eacc';
    c.font = 'bold 10px Arial';
    c.fillText('GANGES', 467, 96);
    c.fillStyle = '#65787d';
    c.fillRect(164, 86, 109, 64);
    c.fillStyle = '#e4ebdb';
    c.fillRect(169, 90, 99, 55);
    c.fillStyle = trim;
    c.fillRect(169, 90, 99, 12);
    for (let i = 0; i < 5; i++) c.fillRect(175, 107 + i * 8, 76 - (i % 3) * 11, 3);
  });
  for (const u of [2.47, 5.67]) m.box(u, 2.25, -3.72, 0.18, 1.38, 0.055, '#74928d');
  m.box(4.09, 2.55, -3.719, 3.1, 0.06, 0.1, timber);
  for (let i = 0; i < 12; i++)
    m.box(2.8 + i * 0.23, 2.715, -3.7, 0.18, 0.26, 0.08, [cream, '#6bafa3', '#d9974b'][i % 3]);
  for (let i = 0; i < 12; i++) {
    const x = 2.8 + i * 0.23;
    for (const y of [2.594, 2.844]) m.box(x, y, -3.694, 0.186, 0.014, 0.09, zinc);
    m.box(x - 0.04, 2.862, -3.7, 0.065, 0.028, 0.053, charcoal);
  }
  m.box(4.08, 2.568, -3.636, 3.1, 0.016, 0.018, zinc);
  m.light(4.08, 2.918, -3.68, 3.16, 0.062, 0.075, '#ffdfac');
  m.box(4.08, 1.74, -3.49, 3.98, 0.18, 0.91, timber);
  m.box(4.08, 1.847, -3.49, 4.01, 0.045, 0.92, '#c1895a');
  m.box(4.08, 1.217, -3.83, 3.75, 0.91, 0.14, trim);
  sign(4.08, 1.24, -3.752, 2.49, 0.51, (c) => {
    c.fillStyle = trim;
    c.fillRect(0, 0, 600, 200);
    label(c, 'PAY STATION', 107, 100, cream);
  });
  m.box(4.08, 3.355, -3.528, 4.57, 0.89, 0.118, trim);
  sign(4.08, 3.355, -3.46, 4.42, 0.76, (c) => {
    c.fillStyle = cream;
    c.fillRect(0, 0, 600, 200);
    label(c, 'GANGES MARINA', 59, 76, trim);
    label(c, 'O F F I C E', 151, 63, trim);
  });
  // Countertop terminal, card slot and keypad. No transaction data.
  m.box(4.13, 1.91, -3.34, 0.26, 0.08, 0.23, charcoal);
  m.box(4.13, 2.02, -3.34, 0.22, 0.34, 0.11, charcoal, 0, -0.65);
  m.light(4.13, 2.12, -3.344, 0.178, 0.13, 0.012, '#a5ded6', 0, -0.65);
  for (const i of [-1, 0, 1])
    for (let j = 0; j < 3; j++)
      m.box(
        4.13 + i * 0.055,
        2.034 - j * 0.035,
        -3.268 + j * 0.027,
        0.039,
        0.026,
        0.02,
        j === 2 ? ['#da4031', gold, '#3e9764'][i + 1] : zinc,
        0,
        -0.65,
      );
  for (const u of [2.87, 3.08, 3.29])
    m.box(u, 2.04, -3.55, 0.193, 0.37, 0.04, u === 3.08 ? '#579795' : cream, 0, -0.16);
  m.box(3.08, 1.944, -3.5, 0.69, 0.15, 0.23, trim);
  sign(3.08, 1.948, -3.383, 0.648, 0.118, (c) => {
    c.fillStyle = trim;
    c.fillRect(0, 0, 600, 200);
    label(c, 'ISLAND GUIDES', 108, 118, cream);
  });
  m.add(barrel, 5.55, 1.99, -3.39, 0.3, 0.25, 0.3, '#c16842');
  for (let i = 0; i < 15; i++) {
    const px = 5.55 + 0.127 * Math.cos(i * 2.4),
      pz = -3.39 + 0.122 * Math.sin(i * 2.4);
    m.rock(px, 2.143, pz, 0.16, 0.23, 0.16, i % 2 ? '#375f32' : '#7c963e');
    if (i % 3 === 0) m.rock(px, 2.24, pz, 0.097, 0.084, 0.1, i % 2 ? '#f18d4d' : '#fcdb55');
  }
  for (const u of [1.96, 6.17]) {
    m.box(u, 2.92, -3.72, 0.12, 0.1, 0.49, charcoal);
    m.post(u, 2.87, -3.53, 0.32, 0.09, trim);
    m.light(u, 2.78, -3.53, 0.16, 0.14, 0.15, '#ffdda1');
  }
  const reflection = meterGlass();
  // Two enamel dispensers on a single spill tray, as seen from the fairway.
  m.box(0, 0.796, 0, 2.73, 0.182, 1.03, '#c8cacf');
  sign(0, 0.803, 0.521, 1.33, 0.167, (c) => {
    c.fillStyle = cream;
    c.fillRect(0, 0, 600, 200);
    label(c, 'NO SMOKING', 108, 143, '#ad2018');
  });
  for (const s of [-1, 1]) {
    const u = 0.553 * s,
      colour = s < 0 ? gold : red;
    m.box(u, 0.963, 0, 0.968, 0.15, 0.73, charcoal);
    for (const dx of [-0.349, 0.349]) {
      m.rock(u + dx, 1.674, 0.345, 0.039, 0.039, 0.033, zinc);
      m.rock(u + dx, 1.102, 0.345, 0.039, 0.039, 0.033, zinc);
    }
    m.box(u, 1.421, 0, 0.937, 0.8, 0.682, colour);
    m.box(u, 1.94, 0, 0.969, 0.322, 0.704, '#e6e8de');
    m.box(u, 2.037, 0, 1.02, 0.542, 0.753, zinc);
    m.box(u, 2.062, 0.377, 0.929, 0.417, 0.035, charcoal);
    m.box(u, 2.354, 0, 1.054, 0.109, 0.796, cream);
    m.box(u, 2.433, 0, 1.066, 0.068, 0.804, colour);
    for (const v of [1.036, 1.745]) m.box(u, v, 0.35, 0.947, 0.039, 0.042, zinc);
    const display = sign(u, 2.059, 0.414, 0.872, 0.373, meter);
    display.material.color.setHex(0xa4ada7);
    display.material.emissive.setHex(0xb4cfbe);
    display.material.envMap = reflection;
    display.material.combine = T.AddOperation;
    display.material.reflectivity = 0.084;
    sign(u + s * 0.232, 1.338, 0.37, 0.215, 0.058, servicePlate);
    m.light(u, 2.288, 0.42, 0.801, 0.012, 0.012, '#fff0c1');
    const badge = sign(u, 1.518, 0.369, 0.788, 0.218, (c) => {
      const ink = s < 0 ? charcoal : cream;
      c.fillStyle = s < 0 ? '#f8b923' : '#cf3728';
      c.fillRect(0, 0, 600, 200);
      c.strokeStyle = ink;
      c.lineWidth = 5;
      c.strokeRect(6, 8, 588, 184);
      label(c, s < 0 ? 'DIESEL' : 'PREMIUM', 108, 108, ink);
    });
    badge.material.emissive.setHex(0x292929);
    badge.material.envMap = reflection;
    badge.material.combine = T.AddOperation;
    badge.material.reflectivity = 0.044;
    for (let i = 0; i < 5; i++) m.box(u, 1.137 + 0.032 * i, 0.344, 0.56, 0.018, 0.015, '#563e32');
    const side = u + s * 0.56;
    m.box(side, 1.804, 0.032, 0.21, 0.43, 0.3, charcoal);
    pipe(
      [
        [side, 2.12, -0.019],
        [s * 1.197, 2.1, -0.034],
        [s * 1.3, 2.075, -0.053],
        [side + s * 0.39, 1.97, -0.08],
        [side + s * 0.53, 1.12, 0.05],
        [side + s * 0.45, 0.838, 0.19],
        [side + s * 0.345, 0.777, 0.26],
        [side + s * 0.313, 0.858, 0.291],
        [side + s * 0.291, 0.975, 0.3],
        [side + s * 0.17, 1.15, 0.3],
        [side + s * 0.162, 1.3, 0.277],
        [side + s * 0.162, 1.59, 0.255],
      ],
      0.061,
      charcoal,
    );
    pipe(
      [
        [side + s * 0.162, 1.58, 0.255],
        [side + s * 0.078, 1.81, 0.245],
        [side, 1.913, 0.151],
        [side, 2.038, 0.012],
      ],
      0.057,
      zinc,
    );
    pipe(
      [
        [side + s * 0.16, 1.57, 0.24],
        [side + s * 0.272, 1.66, 0.24],
        [side + s * 0.245, 1.825, 0.24],
        [side + s * 0.091, 1.888, 0.24],
      ],
      0.028,
      zinc,
    );
    m.box(side + s * 0.096, 1.722, 0.252, 0.12, 0.305, 0.098, '#23312d', 0, 0, 0.36 * s);
    m.box(side + s * 0.04, 1.89, 0.191, 0.156, 0.146, 0.171, colour);
    for (const v of [1.49, 1.59]) m.post(side + s * 0.161, v, 0.259, 0.085, 0.047, zinc);
    m.post(s * 1.955, 1.089, 0.08, 0.119, 0.77, gold);
    m.post(s * 1.955, 1.396, 0.08, 0.124, 0.089, charcoal);
  }

  // Picnic table, planters, peaked canvas shelter and equipment behind the pump.
  for (const u of [7.26, -4.88]) {
    const v = u > 0 ? -1.5 : -4.4;
    for (const s of [-1, 1]) {
      m.box(u + s * 0.84, 1.096, v, 0.09, 0.12, 1.75, trim);
      for (const k of [-1, 1]) m.box(u + s * 0.84, 1.067, v + k * 0.36, 0.118, 0.88, 0.1, trim, 0, -0.51 * k);
      m.box(u, 1.187, v + s * 0.738, 2.46, 0.09, 0.33, timber);
    }
    for (let i = -2; i < 3; i++) m.box(u, 1.487, v + i * 0.157, 2.46, 0.088, 0.149, '#a96f47');
  }
  for (const u of [-0.39, 1.29, 9.78, 11.93]) {
    const v = u > 11 ? 0.16 : -2.87;
    m.add(barrel, u, 1.025, v, 0.758, 0.64, 0.758, '#926f50');
    for (const h of [0.852, 1.221]) m.post(u, h, v, h > 1 ? 0.78 : 0.694, 0.045, charcoal);
    m.post(u, 1.347, v, 0.68, 0.027, '#4c3e36');
    for (let j = 0; j < 23; j++) {
      const a = j * 2.4,
        d = 0.36 * Math.sqrt(j / 23);
      const px = u + d * Math.cos(a),
        pz = v + d * Math.sin(a),
        py = 1.73 - 0.63 * d;
      m.rock(px, py - 0.078, pz, 0.25, 0.4, 0.29, ['#457436', '#65933e', '#295237'][j % 3]);
      if (j % 3) m.rock(px, py + 0.128, pz, 0.126, 0.137, 0.122, j % 2 ? '#ef8b53' : '#ffd550');
    }
  }
  for (const dx of [-2.36, 2.36])
    for (const dz of [-2.36, 2.36]) m.post(-4.62 + dx, 1.94, -5.73 + dz, 0.078, 2.47, cream);
  const tent = new T.ConeGeometry(3.65, 1.796, 4).rotateY(Math.PI / 4);
  m.add(tent, -4.62, 4, -5.73, 1, 1, 1, cream);
  m.box(-4.62, 3.059, -5.73, 5.16, 0.214, 5.16, cream);
  m.box(-4.62, 2.959, -5.73, 5.17, 0.049, 5.17, '#d8d1be');
  m.box(-2.71, 1.392, -1.193, 0.153, 1.404, 0.195, trim);
  m.box(-2.71, 1.86, -1.172, 0.85, 0.29, 0.197, red);
  sign(-2.71, 1.907, -1.069, 0.78, 0.136, (c) => {
    c.fillStyle = red;
    c.fillRect(0, 0, 600, 200);
    label(c, 'LIFEBUOY', 107, 130, cream);
  });
  m.add(ring, -2.71, 1.438, -0.967, 0.681, 0.681, 0.681, '#e34b25');
  for (const k of [-1, 1]) {
    m.box(-2.71 + k * 0.344, 1.438, -0.967, 0.142, 0.098, 0.14, cream);
    m.box(-2.71, 1.438 + k * 0.34, -0.967, 0.09, 0.152, 0.15, cream);
  }
  for (const u of [-7.54, -6.42]) {
    m.box(u, 1.227, -0.48, 0.875, 1.04, 0.8, u < -7 ? gold : '#6e858a');
    m.box(u, 1.779, -0.48, 0.926, 0.109, 0.876, u < -7 ? '#eaa929' : charcoal);
  }
  m.bake(group);
  const detail = new DockDetail(reflection);
  group.add(detail);
  return Object.assign(group, { detail });
}
