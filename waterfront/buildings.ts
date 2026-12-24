import { officeSite, iceSite } from './office';
import { parasol } from '../study/canvas';
import * as T from 'three';
import { Front, cedar, red, wine, iron, white, silver, sphere } from './front';

// Outdoor timber near the water weathers to a grey brown.
const timber = '#94816f', pine = '#a6927e', frame = '#75655a', trim = '#3b6690', painted = '#d2d5d1';
const weathered = { base: frame, tones: [timber, '#a08b77', '#8a7868', pine], posts: '#5f5349', edge: '#7d6d60', cap: '#a08b77' };
import { roadside } from './roadside';

function pub(scene: T.Scene) {
  const m = new Front(scene, 'Moby’s Pub', -79.2, 4.92, -173.6, 0.747);
  m.boards = weathered;
  const roof = '#4a4c49';
  // Long western roof plane, offset ridge and lower dining room wing.
  m.box(0, -1.42, 0, 17, 2.82, 15, '#4b3b34');
  m.box(0, 1.52, 0, 17, 3.05, 15, red);
  for (let i = 0; i < 92; i++) {
    const x = -8.5 + ((i + 0.5) * 17) / 92;
    const h = x < 5.6 ? 7.65 - Math.abs(x - 2.1) * 0.46 : 4.58 - (x - 5.6) * 0.45;
    m.box(x, h / 2, 0, 17 / 92, h, 15, red);
    m.box(x, h / 2, 7.515, 0.036, h, 0.042, wine);
  }
  function slope(a: number, b: number, ya: number, yb: number) {
    const angle = Math.atan2(yb - ya, b - a),
      w = Math.hypot(b - a, yb - ya);
    m.box((a + b) / 2, (ya + yb) / 2, 0, w, 0.235, 16.42, roof, 0, 0, angle);
    m.box((a + b) / 2, (ya + yb) / 2, 8.22, w, 0.29, 0.17, iron, 0, 0, angle);
    for (let i = -7.7; i < 8; i += 0.62)
      m.box((a + b) / 2, (ya + yb) / 2 + 0.126, i, w, 0.045, 0.057, '#626361', 0, 0, angle);
  }
  slope(-9.34, 2.1, 2.48, 7.75);
  slope(2.1, 6.12, 7.75, 5.89);
  slope(5.45, 9.05, 4.75, 3.13);
  for (const z of [-1.58, 3.06]) {
    m.post(-0.55, 7.62, z, 0.32, 2.94, red);
    m.post(-0.55, 9.11, z, 0.42, 0.16, silver);
    for (let k = 0; k < 4; k++) {
      m.box(-3.22, 5.508, z - 0.96 + k * 0.65, 3.68, 0.107, 0.64, '#536881', 0, 0, 0.43);
      m.box(-3.22, 5.554, z - 1.28 + k * 0.65, 3.68, 0.04, 0.038, silver, 0, 0, 0.43);
    }
  }
  m.glass(2.06, 2.23, 7.57, 4.19, 2.69, wine, 3);
  m.glass(6.96, 1.93, 7.57, 2.4, 1.99, wine);
  m.glass(-3.48, 1.73, 7.55, 4.93, 2.29, wine, 4);
  m.box(-7.24, 1.27, 7.58, 1.43, 2.56, 0.16, wine);
  m.glass(-7.24, 1.65, 7.68, 0.99, 1.49, iron, 1);
  m.box(-6.73, 1.05, 7.78, 0.09, 0.37, 0.12, silver);
  m.box(2.12, 4.96, 7.67, 4.78, 1.91, 0.17, iron);
  m.sign(2.12, 4.96, 7.775, 4.62, 1.78, (c) => {
    c.fillStyle = '#f9f5e9';
    c.fillRect(0, 0, 600, 160);
    c.strokeStyle = '#1b2e43';
    c.lineWidth = 6;
    c.font = 'bold 119px Georgia';
    c.textAlign = 'center';
    c.strokeText('M.O.B.Y’S', 300, 121, 540);
  });
  // Upper deck sits under the west roof plane. The picnic patio is separate.
  m.deck(-4.1, 9.18, 8.96, 3.36);
  m.deck(-9.91, 9.02, 2.73, 1.125);
  for (let j = 0; j < 63; j++)
    m.box(-8.49 + 0.141 * j, 0.54, 10.8, 0.134, 1.045, 0.103, j % 2 ? '#8a7868' : '#9d8975');
  m.box(-4.1, 1.094, 10.8, 9.14, 0.112, 0.212, pine);
  for (const x of [-8.54, -4.1, 0.32]) {
    m.box(x, 0.44, 10.8, 0.21, 5.34, 0.21, frame);
    m.box(x, 3.04, 9.2, 0.16, 0.18, 3.38, iron);
    m.planter(x, 1.7, 10.91, 0.32);
    m.post(x, 2.63, 10.91, 0.018, 0.81, iron);
  }
  m.box(-4.1, 3.03, 10.82, 9.22, 0.21, 0.18, iron);
  for (let i = 0; i < 18; i++) m.light(-8.37 + i * 0.496, 2.885, 10.827, 0.066, 0.118, 0.065, '#ffdc95');
  for (const x of [-6.6, -3.74, -0.99]) {
    m.post(x, 0.46, 9, 0.095, 0.88, iron);
    m.post(x, 0.938, 9, 1.08, 0.085, timber);
  }
  // Slender red guard rails from the pub to the right-hand wing.
  for (const x of [-8.22, -6.15, -4.12, -2.08, 0.12]) {
    m.post(x, -2.12, 10.66, 0.235, 3.76, '#48382e');
  }
  for (let i = 0; i < 18; i++)
    m.add(sphere, -8.37 + i * 0.496, 2.867, 10.877, 0.081, 0.102, 0.081, '#ffffdf');
  m.box(4.18, -0.15, 8.48, 7.63, 0.29, 1.99, frame);
  for (let i = 0; i < 7; i++) m.post(0.54 + i * 1.2, 0.502, 9.41, 0.065, 1.02, red);
  for (const h of [0.35, 1]) m.box(4.16, h, 9.41, 7.4, 0.064, 0.063, red);
  m.add(sphere, 8.84, -0.4, 9.03, 4.15, 0.99, 0.98, '#a0b69a');
  // The parking side has a projecting gable, two dormers and a central stair.
  // Vertical glazing and diagonal braces below the long sloping roof.
  for (let j = 0; j < 6; j++) {
    const x = -5.56 + j * 0.85,
      h = 7.65 - (2.1 - x) * 0.46 - 3.38;
    m.box(x, 3.171 + h / 2, 7.58, 0.765, h, 0.087, '#4c5f66');
    m.box(x - 0.402, 3.171 + h / 2, 7.642, 0.081, h, 0.064, '#d0c7af');
  }
  m.box(-3.275, 4.153, 7.704, 4.986, 0.106, 0.107, '#e5d7bd', 0, 0, 0.43);
  // Return of the upper deck along the west wall, meeting the approach steps.
  m.deck(-10.024, 6.912, 3.084, 3.48);
  m.box(-9.846, 0.528, 5.248, 3.196, 0.09, 0.1, red);
  m.box(-10.144, 1.048, 5.248, 3.186, 0.079, 0.084, red);
  for (let j = 0; j < 4; j++) m.post(-11.63 + j, 0.52, 5.248, 0.061, 1.06, red);
  for (let j = 0; j < 70; j++) m.box(-8.513, 1.5, j * 0.214 - 7.405, 0.05, 2.997, 0.025, wine);
  m.finish();
  const front = new Front(scene, 'Pub entrance', -89.63, 4.92, -176.62, -1.625);
  // The entrance gable faces the car park, at an angle to the waterside ridge.
  for (let j = 0; j < 84; j++) {
    const x = (j - 41.5) * 0.19,
      h = 5.906 - Math.abs(x) * (x < 0 ? 0.279 : 0.414);
    front.box(x, h / 2 - 0.43, -2.882, 0.192, h + 0.864, 5.982, red);
    front.box(x, h / 2, 0.115, 0.033, h, 0.039, wine);
  }
  for (const k of [-1, 1]) {
    const a = k < 0 ? 0.279 : 0.414;
    front.box(
      k * 4.23,
      6.007 - a * 4.23,
      -2.873,
      8.58 * Math.hypot(1, a),
      0.191,
      7.26,
      roof,
      0,
      0,
      -k * Math.atan(a),
    );
  }
  for (const x of [-5.805, -3.346]) {
    front.box(x, 4.73, -1.035, 1.79, 1.849, 2.099, red);
    front.glass(x, 5.153, 0.061, 1.397, 0.712, iron, 2);
    for (const k of [-1, 1])
      front.box(x + k * 0.555, 5.829, -1.044, 1.331, 0.171, 2.808, roof, 0, 0, -k * 0.526);
  }

  front.box(0, -0.46, 0.41, 15.9, 0.92, 0.99, '#4b3b34');
  for (let j = 0; j < 50; j++) {
    const x = j * 0.132 - 3.25,
      h = 5.998 - Math.abs(x) * 0.733;
    front.box(x, h / 2, 0.68, 0.134, h, 1.29, red);
  }
  for (const k of [-1, 1]) {
    front.box(k * 1.82, 4.778, 0.65, 4.43, 0.198, 2.31, roof, 0, 0, -k * 0.586);
    front.glass(k * 2.075, 1.52, 1.375, 1.455, 1.93, wine, 2);
    front.glass(k * 0.536, 1.25, 1.405, 0.992, 2.415, wine, 1);
    front.glass(k * 4.59, 1.914, 0.19, 1.69, 1.02, wine, 2);
    front.lamp(k * 1.52, 2.98, 1.38);
  }
  front.glass(0, 3.97, 1.359, 2.37, 0.795, wine, 2);
  front.box(0, 3.094, 1.535, 2.87, 0.943, 0.131, wine);
  front.sign(0, 3.094, 1.61, 2.721, 0.851, (c) => {
    c.fillStyle = 'white';
    c.fillRect(0, 0, 600, 160);
    c.fillStyle = '#391f24';
    c.font = 'bold 76px Georgia';
    c.fillText('MOBY’S', 18, 73, 303);
    c.fillText('PUB', 76, 144, 185);
    c.fillStyle = '#202d32';
    c.beginPath();
    c.moveTo(456, 136);
    c.bezierCurveTo(437, 82, 349, 118, 338, 31);
    c.quadraticCurveTo(417, 17, 460, 60);
    c.quadraticCurveTo(512, 20, 585, 30);
    c.bezierCurveTo(581, 110, 502, 83, 480, 136);
    c.fill();
  });
  // Charcoal posts carry the porch, as at the car park entrance.
  for (const x of [-3.06, 3.06]) front.box(x, 1.5, 1.44, 0.2, 3, 0.2, '#39434a');
  front.box(0, -0.15, 2.12, 7.12, 0.28, 1.79, timber);
  for (let i = 0; i < 5; i++)
    front.box(0, -0.172 - i * 0.168, 3.16 + i * 0.312, 7.1, 0.195, 0.33, i % 2 ? pine : timber);
  front.box(-2.89, 2.762, 1.84, 0.167, 0.172, 0.974, iron);
  // Community newspaper boxes.
  for (const [x, colour] of [[-7.25, trim], [-6.48, '#c78a2c'], [-5.66, '#41685a']] as const) {
    front.box(x, -0.24, 1.2, 0.5, 0.82, 0.42, colour);
    front.box(x, -0.08, 1.42, 0.4, 0.36, 0.02, '#2b3135');
    front.box(x, -0.78, 1.2, 0.36, 0.28, 0.32, iron);
  }
  front.finish();
}

// Islands Trust SS-DP-2021.12, figures 3–4. Local X follows the 40' deck edge.
// Z is positive towards the water. The landward walkway is outside the fence.
function lowerDeck(scene: T.Scene) {
  const m = new Front(scene, 'Moby’s lower patio', -97.22, 4.065, -149.18, 0.675);
  m.boards = weathered;
  const ft = 0.3048,
    w = 40 * ft,
    depth = (15 + 8 / 12 + 11 + 4 / 12) * ft;
  m.deck(5.672, (3.48 + depth) / 2, 11.36, depth - 3.48);
  m.deck(6.342, 1.74, 7.86, 3.48);
  m.deck(11.76, 5.88, 0.864, 4.716);
  m.deck(11.279, 8.71, 1.824, 0.96);
  m.deck(8.635, -0.865, 14.87, 1.73);
  m.deck(12.39, 1.76, 4.34, 3.54);
  m.deck(16.875, -0.864, 1.716, 2.33);
  m.rail(5.18, depth, 10.36);
  m.rail(11.29, 9.139, 1.8);
  for (const [x, z, d] of [
    [0.04, 3.53, 4.67],
    [w, 4.76, 4.36],
    [2.411, 0.13, 3.31],
  ]) {
    for (let j = 0; j < 4; j++) m.post(x, 0.52, z + (j * d) / 3, 0.126, 1.07, frame);
    for (const y of [0.31, 1.028]) m.box(x, y, z + d / 2, 0.105, 0.092, d, pine);
  }
  for (let i = 0; i < 57; i++)
    m.box(2.451 + i * 0.138, 0.763, 0.018, 0.13, 1.524, 0.083, ['#6d645b', '#7c7167', '#645b53'][(i * 5) % 3]);
  m.box(6.322, 1.54, 0.02, 7.96, 0.076, 0.142, frame);
  for (let i = 0; i < 81; i++)
    m.box(2.466 + i * 0.168, 0.912, -1.695, 0.162, 1.825, 0.075, ['#6d645b', '#7c7167', '#645b53', '#877b70'][(i * 7) % 4]);
  for (let i = 0; i < 8; i++) m.box(2.405 + i * 1.94, 0.922, -1.635, 0.127, 1.96, 0.127, '#b9b4aa');
  // Eleven six-seat picnic tables. The reference aerial shows red sun umbrellas.
  const umbrella = parasol(1.398, 0.521, 8);
  for (const [row, xs] of [
    [0.88, [3.31, 6.23, 9.2]],
    [4.23, [0.952, 3.883, 6.765, 9.821]],
    [7.24, [0.952, 3.883, 6.765, 9.821]],
  ] as const) {
    for (const x of xs) {
      for (const k of [-1, 1]) {
        m.box(x + k * 0.601, 0.431, row, 0.294, 0.081, 1.72, timber);
        for (const l of [-1, 1])
          m.box(x + k * 0.346, 0.35, row + l * 0.55, 0.085, 0.88, 0.115, frame, 0, 0, k * 0.51);
        m.box(x, 0.379, row + k * 0.55, 1.491, 0.114, 0.098, frame);
      }
      for (let i = -2; i <= 2; i++) m.box(x + i * 0.151, 0.761, row, 0.142, 0.081, 1.69, timber);
      if (row === 0.88 && x === 6.23) continue;
      m.post(x, 1.34, row, 0.049, 2.72, iron);
      m.add(umbrella, x, 2.444, row, 1, 1, 1, x < 3 || row === 0.88 ? '#a11927' : '#c12734', 0);
      m.post(x, 2.733, row, 0.07, 0.085, iron);
    }
  }
  for (const x of [0.04, 12.127]) {
    m.post(x, 1.69, 8, 0.102, 3.38, iron);
    m.box(x, 3.34, 8, 0.1, 0.1, 0.39, iron);
  }
  for (let i = 0; i < 32; i++) {
    const u = i / 31,
      h = 3.34 - 0.442 * Math.sin(u * Math.PI);
    m.box(0.201 + u * 11.749, h, 8, 0.4, 0.02, 0.027, iron, 0, 0, -0.112 * Math.cos(u * Math.PI));
    if (i % 2) {
      m.post(0.201 + u * 11.749, h - 0.039, 8, 0.068, 0.081, iron);
      m.light(0.201 + u * 11.749, h - 0.135, 8, 0.084, 0.089, 0.084, '#ffdfa0');
    }
  }
  for (let i = 0; i < 5; i++) m.box(16.29 + i * 0.303, 0.083 + i * 0.17, -0.92, 0.326, 0.184, 2.35, timber);
  m.box(18.45, 0.78, -1.154, 1.87, 0.198, 2.794, timber);
  // Return from the fence to the head of the truss.
  m.deck(1.515, 1.734, 1.63, 3.487);
  // A short landing joins the stair to the return deck.
  m.box(18.799, 0.759, 0.152, 2.968, 0.215, 1.404, timber);
  m.finish();
}

function marinaOffice(scene: T.Scene) {
  const { x, y, z, yaw, width, depth } = officeSite;
  const office = new Front(scene, 'Salt Spring Marina office', x, y, z, yaw);
  const face = depth / 2;
  // Retain the existing roof footprint. The counter looks towards the truss
  // and the narrow side with the main sign faces the water.
  office.box(0, 1.1, 0, width, 2.34, depth, painted);
  office.box(0, 2.346, 0, 3.989, 0.12, 4.277, '#59646a', 0, 0, -0.045);
  for (const side of [-1, 1]) {
    office.box(0, 1.13, side * (face + 0.02), width, 2.26, 0.04, painted);
    office.box(side * 1.86, 1.13, 0, 0.055, 2.26, depth, painted);
    office.box(0, 2.33, side * 2.15, 4.02, 0.2, 0.06, trim, 0, 0, -0.045);
    office.box(side * 2.01, 2.33 - side * 0.09, 0, 0.06, 0.2, 4.3, trim);
    for (const end of [-1, 1]) office.box(side * 1.85, 1.12, end * 1.99, 0.17, 2.24, 0.17, trim);
  }
  // Warm strip lights sit in the gap above the awning.
  for (const x of [-0.9, 0.9]) office.light(x, 2.17, face + 0.05, 1.3, 0.05, 0.03, '#ffe6b8');
  office.glass(0.4, 1.46, face + 0.03, 2.1, 0.86, painted, 3);
  office.box(0.4, 0.99, face + 0.3, 2.34, 0.05, 0.56, '#c6c8c4');
  office.box(-1.9, 1.72, 1.05, 0.05, 1, 0.9, '#e6e5da');
  office.box(-1.922, 1.72, 1.05, 0.03, 0.86, 0.76, '#253844');
  office.box(-1.93, 1.72, 1.05, 0.04, 0.04, 0.8, '#e6e5da');
  office.box(1.9, 1.02, -0.9, 0.06, 2.02, 0.92, '#e6e5da');
  office.box(1.94, 1, -0.58, 0.07, 0.12, 0.05, silver);
  office.finish();

  const ice = new Front(scene, 'Marina ice machine', iceSite.x, y, iceSite.z, iceSite.yaw);
  ice.box(0, 0.637, 0, 1.27, 1.28, 1.024, white);
  ice.box(0, 0.15, 0, 1.285, 0.245, 1.031, silver);
  ice.finish();
}
export function waterfrontShops(scene: T.Scene) {
  pub(scene);
  lowerDeck(scene);
  marinaOffice(scene);
  roadside(scene);
}
