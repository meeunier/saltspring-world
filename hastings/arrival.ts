import * as T from 'three';
import { House, oak, ash, shake } from './house';

const iron = '#283337';
const shade = new T.CylinderGeometry(0.055, 0.19, 0.11, 20);

// December walk-through. Both faces are readable from the lane. Draw the
// lettering and flower here so no part of the recording becomes a texture.
function bladeSign(r: House) {
  const x = -4.57;
  r.box(x, 2.81, 3.47, 0.09, 0.72, 0.09, iron);
  r.box(x, 3.02, 4.14, 0.056, 0.065, 1.53, iron);
  r.box(x, 2.81, 3.73, 0.04, 0.04, 0.68, iron, 0, -0.68);
  for (const z of [3.86, 4.64]) r.post(x, 2.92, z, 0.025, 0.21, iron);
  for (const side of [-1, 1]) {
    const sign = r.sign(x + side * 0.012, 2.38, 4.25, 1.12, 0.95, (c) => {
      c.scale(1, 160 / 510);
      c.beginPath();
      c.moveTo(8, 9);
      c.lineTo(592, 9);
      c.lineTo(592, 185);
      c.lineTo(539, 185);
      c.bezierCurveTo(536, 380, 416, 477, 300, 500);
      c.bezierCurveTo(184, 477, 64, 380, 61, 185);
      c.lineTo(8, 185);
      c.closePath();
      c.fillStyle = '#17382e';
      c.fill();
      c.strokeStyle = '#bc985f';
      c.lineWidth = 12;
      c.stroke();
      c.fillStyle = '#ffe4a0';
      c.font = 'bold 92px Georgia';
      c.textAlign = 'center';
      c.fillText('RECEPTION', 300, 133, 542);
      c.fillRect(296, 216, 7, 207);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        c.beginPath();
        c.ellipse(300 + 33 * Math.sin(a), 231 + 33 * Math.cos(a), 28, 14, Math.PI / 2 - a, 0, 7);
        c.fill();
      }
      c.fillStyle = '#84a16a';
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(300 + s * 49, 349, 64, 24, -s * 0.6, 0, 7);
        c.fill();
      }
    });
    sign.rotation.y = (side * Math.PI) / 2;
  }
}

export function porch(r: House) {
  const trim = '#68716a';
  const cedar = ['#926b54', '#94634b', '#ad8064', '#825c48', '#996a50', '#90614c', '#a57760'];
  for (let i = 0; i < 17; i++) {
    const y = 0.09 + i * 0.198;
    r.box(0, y, 3.36, 9.91, 0.205, 0.075, cedar[i % 7], 0, -0.19);
    for (const s of [-1, 1])
      r.box(s * 4.94, y, 0, 6.72, 0.205, 0.075, cedar[(i * 3) % 7], (s * Math.PI) / 2, -0.19);
  }
  r.box(0, 1.28, 3.47, 1.38, 2.58, 0.15, trim);
  r.box(0, 1.23, 3.56, 1.18, 2.43, 0.06, '#874f38');
  r.window(0, 1.65, 3.61, 0.91, 1.26, 3, 0, oak);
  r.box(0.48, 0.94, 3.69, 0.046, 0.31, 0.08, '#bd9354');
  for (const s of [-1, 1]) {
    const x = s * 2.96;
    r.window(x, 1.8, 3.46, 2.72, 1.77, 5, 0, trim);
    for (const edge of [-1, 1]) r.box(x + edge * 1.43, 1.8, 3.53, 0.21, 2.03, 0.13, trim);
    r.box(x, 0.69, 3.68, 2.87, 0.39, 0.52, '#86583d');
    r.box(x, 0.88, 3.68, 2.96, 0.066, 0.59, ash);
    for (let j = 0; j < 24; j++) {
      const u = x - 1.32 + j * 0.115,
        a = j * 2.4;
      r.shrub(
        u,
        0.98 + 0.086 * Math.sin(a),
        3.86,
        0.42,
        0.41,
        0.43,
        ['#708556', '#445b32', '#93a174'][j % 3],
        a,
      );
      if (Math.sin(a * 1.3 + s) > 0.1) {
        const length = 0.37 + 0.29 * Math.cos(a + s);
        r.shrub(u, 0.93 - length / 2, 3.995, 0.23, length, 0.22, '#708b42', a);
      }
      if (j % 4 === 1) r.flower(u, 1.14, 3.95, 0.135, 0.13, 0.13, '#f3e5bb', a);
    }
    r.box(s * 1.24, 1.37, 4.62, 0.16, 2.86, 0.16, oak);
    r.box(s * 0.98, 2.44, 4.62, 0.12, 0.79, 0.13, ash, 0, 0, s * 0.78);
    r.box(s * 1.21, 2.83, 4.04, 0.17, 0.21, 1.48, oak);
    r.box(s * 1.24, 0.16, 4.62, 0.23, 0.36, 0.23, '#635449');
    for (let j = 0; j < 12; j++)
      r.shrub(
        s * (1.23 + 0.1 * Math.sin(j)),
        2.6 - 0.053 * j,
        4.74,
        0.46 - j * 0.019,
        0.36,
        0.27,
        j % 2 ? '#345438' : '#59734a',
        j,
      );
    const lamp = s * 1.44;
    r.box(lamp, 2.76, 3.72, 0.05, 0.055, 0.64, iron);
    r.post(lamp, 2.68, 4, 0.07, 0.2, iron);
    r.add(shade, lamp, 2.56, 4, 1, 1, 1, iron);
    // Keep the bulb visible after the streamed window glass replaces the base lights.
    const bulb = new T.Mesh(new T.SphereGeometry(0.084, 12, 8), new T.MeshBasicMaterial({ color: 0xffdf9d }));
    bulb.position.set(lamp, 2.49, 4);
    r.root.add(bulb);
  }
  r.box(0, 3.05, 4.08, 3.16, 0.15, 1.78, shake, 0, 0.22);
  r.box(0, 2.79, 4.78, 3.07, 0.16, 0.15, oak);
  for (let j = 0; j < 9; j++) r.box(0, -0.055, 3.48 + j * 0.16, 2.86, 0.115, 0.15, cedar[(j * 3) % 7]);
  r.box(0, -0.32, 4.14, 2.76, 0.45, 1.43, oak);
  r.box(0, -0.34, 4.97, 2.9, 0.41, 0.34, ash);
  r.box(0, 0.013, 4.09, 1.16, 0.02, 0.68, '#403a31');
  // The lane continues past reception to a lower service wing. Its depth
  // and rear wall are estimates. Keep the walk through to the spa clear.
  r.walls(9.4, 0.51, 9, 2.89, 5.58, oak);
  r.roof(9.4, 2.89, 0.51, 5.58, 9, 1.41, ash, shake, true);
  for (let i = 0; i < 15; i++) r.box(9.4, 0.1 + 0.19 * i, 3.34, 9, 0.195, 0.08, cedar[(i * 4) % 7], 0, -0.18);
  for (const x of [5.83, 12.82]) {
    r.box(x, 1.15, 3.42, 1.31, 2.34, 0.15, trim);
    r.box(x, 1.1, 3.51, 1.09, 2.24, 0.08, '#8d513c');
    for (const y of [0.62, 1.64]) r.box(x, y, 3.56, 0.87, 0.88, 0.03, '#7a4635');
    r.box(x + 0.44, 1.04, 3.62, 0.08, 0.14, 0.09, iron);
    r.add(shade, x, 2.52, 3.68, 1, 1, 1, iron);
    r.box(x, 2.61, 3.53, 0.05, 0.06, 0.35, iron);
  }
  r.box(9.33, 1.15, 3.44, 4.94, 2.45, 0.16, trim);
  for (let j = 0; j < 6; j++) r.box(9.33, 0.18 + j * 0.375, 3.54, 4.61, 0.365, 0.05, '#dbdcd6');
  for (const x of [7.24, 11.42]) r.box(x, 0.92, 3.6, 0.14, 0.06, 0.05, iron);
  // South gable and a sash overlooking the approach.
  for (let j = 0; j < 11; j++)
    r.box(
      -4.94,
      3.46 + j * 0.19,
      0,
      6.42 - j * 0.56,
      0.196,
      0.077,
      cedar[(3 * j + 2) % 7],
      -Math.PI / 2,
      -0.18,
    );
  r.window(-5.02, 1.72, 0.18, 2.34, 1.64, 4, -Math.PI / 2, trim);
  r.box(-5.07, 0.74, 0.18, 0.46, 0.34, 2.56, ash);
  for (let j = 0; j < 15; j++)
    r.shrub(-5.24, 0.98, -0.94 + j * 0.16, 0.47, 0.36, 0.49, j % 2 ? '#708556' : '#526d40', j);
  for (const x of [-4.81, 4.8, 13.74]) {
    r.post(x, 1.51, 3.55, 0.088, 3.19, iron);
    for (const y of [0.36, 2.38]) r.post(x, y, 3.55, 0.114, 0.064, iron);
  }
  // A lattice screen beside the service doors leaves the lane open.
  for (const end of [14.1, 16.52]) r.box(end, 0.89, 3.36, 0.14, 2.26, 0.14, ash);
  for (const y of [0.13, 1.82]) r.box(15.31, y, 3.36, 2.39, 0.13, 0.14, ash);
  for (let i = -8; i <= 8; i++) {
    const mid = i * 0.24;
    const left = Math.max(-1.16, mid - 0.81),
      right = Math.min(1.16, mid + 0.81);
    for (const s of [-1, 1])
      r.box(
        15.31 + (left + right) / 2,
        0.975 + s * ((left + right) / 2 - mid),
        3.36 + s * 0.024,
        (right - left) * Math.SQRT2,
        0.045,
        0.04,
        ash,
        0,
        0,
        (s * Math.PI) / 4,
      );
  }
  bladeSign(r);
}

// South end, opposite the existing spa entrance.
export function loft(b: House) {
  const boards = [ash, '#76665b', '#8e7f71', '#625349', '#998779'];
  for (let i = -20; i <= 20; i++) {
    const x = i * 0.236,
      h = 3.56 - Math.abs(x) * 0.74;
    b.box(x, 4.09 + h / 2, -10.84, 0.224, h, 0.073, boards[(i + 20) % 5]);
  }
  for (let i = 0; i < 86; i++)
    b.box(4.92, 2.04, i * 0.25 - 10.62, 0.072, 4.12, 0.239, boards[(i * 3 + Math.floor(i / 7)) % 5]);
  b.box(0, 4.72, -10.93, 2.64, 2.31, 0.14, oak);
  for (let i = 0; i < 12; i++) b.box((i - 5.5) * 0.2, 4.72, -11.04, 0.191, 2.07, 0.11, boards[i % 5]);
  for (const s of [-1, 1]) {
    for (const y of [3.99, 5.49]) b.box(s * 0.62, y, -11.13, 1.17, 0.075, 0.055, iron);
    b.box(s * 0.58, 4.72, -11.115, 0.12, 2.16, 0.08, ash, 0, 0, -s * 0.48);
    b.box(s * 1.66, 1.36, -11.99, 0.16, 3.06, 0.16, oak);
    b.box(s * 1.26, 0.24, -11.58, 0.115, 1.26, 0.12, ash);
    for (const z of [-11.54, -12.03]) b.box(s * 1.26, -0.03, z, 0.13, 0.84, 0.13, ash);
  }
  b.box(0, 3.15, -11.53, 4.22, 0.15, 1.79, shake, 0, -0.32);
  b.box(0, 2.79, -12.15, 3.84, 0.18, 0.17, oak);
  for (let i = 0; i < 17; i++) b.box((i - 8) * 0.16, 0.68, -11.56, 0.121, 0.56, 0.072, boards[i % 5]);
  for (let i = 0; i < 5; i++) b.box(0, 0.37, -11.59 - i * 0.11, 2.86, 0.077, 0.098, ash);
  b.box(0, 0.96, -11.56, 2.87, 0.095, 0.13, ash);
  // Lane-side windows, eaves, service door and iron rainwater goods.
  for (const z of [-8, -4, 3, 7]) {
    b.window(5, 1.95, z, 1.31, 1.63, 3, Math.PI / 2, oak);
    b.box(5.18, 3.01, z, 0.69, 0.09, 1.88, shake, 0, 0, -0.27);
  }
  b.box(5, 1.41, -0.47, 0.19, 2.94, 1.64, oak);
  b.box(5.1, 1.36, -0.47, 0.09, 2.74, 1.39, '#794832');
  b.window(5.17, 1.89, -0.47, 0.93, 0.96, 2, Math.PI / 2, oak);
  b.box(5.22, -0.12, -0.47, 0.62, 0.8, 1.74, ash);
  b.box(5.26, 3.81, 0, 0.13, 0.16, 22.4, iron);
  for (const z of [-10.52, 10.51]) b.post(5.17, 1.87, z, 0.11, 3.83, iron);
  b.post(-3.85, 4.06, -10.02, 0.21, 6.35, iron);
  b.post(-3.85, 7.22, -10.02, 0.33, 0.12, iron);
  const sign = b.sign(3.34, 2.31, -10.91, 2.03, 1.2, (c) => {
    c.fillStyle = '#254736';
    c.beginPath();
    c.ellipse(300, 80, 299, 79, 0, 0, 7);
    c.fill();
    c.strokeStyle = '#dbbd80';
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = '#f4deb0';
    c.font = 'bold 35px Georgia';
    c.textAlign = 'center';
    c.fillText('Hastings House', 300, 77, 512);
    c.font = '19px Georgia';
    c.fillText('COUNTRY HOUSE HOTEL', 300, 111, 412);
  });
  sign.rotation.y = Math.PI;
}
