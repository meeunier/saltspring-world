import { pane } from './mouats-glass';
import { displayWindow } from './displays';
import * as T from 'three';
import { Front, iron, silver, white } from '../waterfront/front';
import type { Signs } from './signs';
import {
  CROWN_CORNICE_GEO,
  heritageStair,
  litTone,
  shadeTone,
  signBackingBoard,
  windowTrim,
} from './architecture';
import {
  AWNING_CHEEK_GEO,
  CORBEL_GEO,
  MOUATS_BRASS,
  MOUATS_GREEN_LIT,
  MOUATS_GREEN_SHADE,
  MOUATS_METAL_LIT,
  MOUATS_SOFFIT,
  boardAndBattenGable,
  boardAndBattenWall,
  clapboardGable,
  clapboardWall,
  doubleUtilityDoor,
  gableVent,
  mouatsAwning,
  mouatsCanopy,
  mouatsDisplayTrim,
  mouatsDoors,
  mouatsPost,
  mouatsStair,
  mouatsTrim,
  mouatsWindow,
  roofVent,
  shedRoofTrim,
  signBacking,
} from './mouats-detail';

const green = '#154137',
  metal = '#325e4b',
  siding = '#f6f2df',
  yellow = '#ffcd37',
  red = '#b62930';
const flagRed = '#c21b29',
  brass = '#be965a';
const face = new T.Shape();
face.moveTo(-0.5, 0);
face.lineTo(0.5, 0);
face.lineTo(0, 1);
face.closePath();
const wedge = new T.ExtrudeGeometry(face, { depth: 1, bevelEnabled: false });

// Draw each elevation in its own coordinates with +Z pointing out of the windows.
// Fold back into the village batches, including the sign atlas.
function elevation(parent: Front, x: number, z: number, angle: number, draw: (wall: Front) => void) {
  const wall = new Front(parent.root, 'elevation', x, 0, z, angle);
  wall.root.updateMatrix();
  const frame = wall.root.matrix.clone();
  wall.root.matrix.premultiply(parent.root.matrix);
  draw(wall);
  wall.appendTo(parent, frame);
  parent.root.remove(wall.root);
}
function canopy(b: Front, x: number, y: number, z: number, w: number, d: number, color: string) {
  b.box(x, y + 0.16 * d, z + d / 2, w, 0.097, d * 1.059, color, 0, 0.31);
  b.box(x, y - 0.066, z + d, w, 0.195, 0.095, color);
  b.box(x, y - 0.154, z + d, w, 0.033, 0.111, white);
  for (let a = x - w / 2 + 0.05; a < x + w / 2; a += 0.42)
    b.box(a, y + 0.16 * d + 0.055, z + d / 2, 0.026, 0.03, d * 1.05, color, 0, 0.31);
}
function flag(b: Front, signs: Signs, x: number, y: number, z: number, width: number) {
  const frame = b.root.matrix
    .clone()
    .multiply(new T.Matrix4().makeTranslation(x, y, z))
    .multiply(new T.Matrix4().makeRotationY(-0.41));
  signs.add(
    frame,
    width / 2,
    -width / 4,
    0,
    width,
    width / 2,
    (c) => {
      c.fillStyle = flagRed;
      c.fillRect(-256, -48, 512, 96);
      c.fillStyle = '#fff';
      c.fillRect(-128, -48, 256, 96);
      c.fillStyle = flagRed;
      c.scale(2.55, 0.94);
      c.beginPath();
      c.moveTo(0, -42);
      for (const s of [1, -1]) {
        const pts = [
          [8, -25],
          [17, -29],
          [12, -5],
          [26, -17],
          [27, -10],
          [42, -13],
          [38, 1],
          [43, 4],
          [22, 21],
          [25, 27],
          [2, 24],
          [2, 40],
        ];
        for (const [u, v] of s === 1 ? pts : pts.reverse()) c.lineTo(s * u, v);
      }
      c.fill();
    },
    flagRed,
    white,
    undefined,
    false,
    'canada',
  );
}
function doors(b: Front, x: number, z: number, frame: string) {
  b.glass(x, 1.39, z, 2.26, 2.63, frame, 2);
  for (const k of [-1, 1]) {
    b.box(x + k * 0.58, 0.22, z + 0.155, 1.07, 0.38, 0.073, frame);
    b.box(x + k * 0.122, 1.22, z + 0.205, 0.04, 0.45, 0.079, brass);
  }
  b.box(x, 0.045, z + 0.81, 2.61, 0.06, 1.2, green);
}
function stair(b: Front, x: number, z: number, rise: number, run: number) {
  for (let i = 0; i < 21; i++)
    b.box(x, (rise * (i + 1)) / 21, z - (run * i) / 21, 1.41, 0.092, run / 21 + 0.046, '#82634c');
  for (const side of [-1, 1]) {
    const a = x + side * 0.68;
    for (const h of [-0.035, 1.02])
      b.box(
        a,
        rise / 2 + h,
        z - run / 2,
        0.113,
        0.15,
        Math.hypot(rise, run) + 0.34,
        green,
        0,
        Math.atan2(rise, run),
      );
    for (let i = 0; i <= 21; i++)
      b.box(a, (rise * i) / 21 + 0.51, z - (run * i) / 21, 0.047, 1.04, 0.047, green);
  }
}
// Small cedar shakes and a row of pendant lamps above Dragonfly's display.
function dragonflyEntrance(w: Front) {
  const shakes = ['#8c705c', '#725c49', '#9c856f', '#796b5d', '#8d8274'];
  for (let row = 0; row < 4; row++) {
    const z = 0.57 - row * 0.154;
    const columns = 19 + (row % 2);
    for (let i = 0; i < columns; i++) {
      const step = 4.66 / columns;
      w.box(-3.11 + (i + 0.5) * step, 3.005 + row * 0.057, z, step - 0.008, 0.032,
        0.216, shakes[(i * 7 + row * 3 + Math.floor(i / 3)) % shakes.length], 0, 0.33);
    }
  }
  for (let i = 0; i <= 7; i++) {
    const x = -2.88 + 0.6 * i;
    w.post(x, 2.58, 0.55, 0.038, 0.43, iron);
    w.light(x, 2.34, 0.55, 0.062, 0.095, 0.062, '#ffe3a5');
  }
  for (let i = 0; i < 4; i++)
    w.box(-2.90 + i * 1.95, -0.033, 0.74, 1.94, 0.15, 1.44, i % 2 ? '#b9b2a1' : '#beb7a7');
}

export function mouats(b: Front, signs: Signs) {
  // The Purvis block, narrow link, old warehouse and projecting shed have
  // different rooflines. Coordinates follow the public footprint and 2025 ortho.
  b.box(0, 2.98, -7.5, 33, 9.44, 13.2, siding);
  b.box(0, 7.65, -7.5, 33.4, 0.2, 13.7, '#686a66');
  b.box(0, 7.75, -7.5, 32.6, 0.09, 12.71, '#858480');
  // Low perimeter roof parapet coping along all four edges of the flat Purvis roof.
  for (const z of [-14.22, -0.78]) b.box(0, 7.81, z, 33.42, 0.13, 0.24, '#737773');
  for (const x of [-16.58, 16.58]) b.box(x, 7.81, -7.5, 0.24, 0.13, 13.68, '#737773');
  for (const x of [-13, -4.5, 7, 12]) roofVent(b, x, 7.98, -8);
  b.box(3, 7.97, -7, 1.44, 0.43, 1.2, silver);
  b.box(3, 8.2, -7, 1.23, 0.09, 1, '#435259');
  b.box(3, 8.25, -7, 1.54, 0.06, 1.3, '#8b9290');
  for (let j = 0; j < 3; j++) {
    b.box(3, 7.86 + j * 0.1, -6.38, 1.12, 0.04, 0.04, '#5e6668');
    b.box(3, 7.86 + j * 0.1, -7.62, 1.12, 0.04, 0.04, '#5e6668');
  }
  b.post(-14.3, 9.92, -1.81, 0.078, 4.74, silver);
  b.post(-14.3, 7.88, -1.81, 0.24, 0.26, '#6e7372');
  b.post(-14.3, 12.33, -1.81, 0.13, 0.13, MOUATS_BRASS);
  flag(b, signs, -14.3, 12.22, -1.81, 2.22);
  b.box(0, -0.4, 0.76, 39, 0.82, 4.33, '#776f60');
  // Concrete joints, with a darker strip sheltered beneath the canopy.
  for (let i = 0; i < 20; i++) {
    const x = (i - 9.5) * 1.95;
    b.box(x, 0.014, 0.12, 1.932, 0.021, 2.53, i % 3 ? '#a29b8c' : '#a8a092');
    b.box(x, 0.014, 2.16, 1.932, 0.021, 1.52, i % 3 ? '#c2baaa' : '#bbb3a1');
  }
  elevation(b, 0, -0.9, 0, (w) => {
    mouatsTrim(w, 33, 7.7, {
      seed: 11,
      canopyShadowRange: [2.65, 3.25],
      signZones: [[3.05, 10.68]],
      beltY: 3.45,
    });
    for (const x of [-13.42, -9.55, -7.1, -1.27, 1.3, 12.69]) {
      mouatsWindow(w, x, 5.51, 0, 1.29, 1.84, green, 2, { underAwning: true, crossBars: 1 });
      mouatsAwning(w, x, 6.01, 0, 1.85, 1.23, yellow);
    }
    for (let i = -4; i <= 4; i++) {
      displayWindow(w, signs, i * 3.47, 1.57, 3.17, 2.17, 3, 'hardware', green);
      if (i !== -2) mouatsDisplayTrim(w, i * 3.47, 1.57, 3.17, 2.17, green);
    }
    mouatsCanopy(w, 0, 3.05, 0, 33.5, 2.56, metal, { soffit: true });
    mouatsAwning(w, -6.81, 2.69, 2.32, 4.26, 1.62, yellow, { brackets: false, ledger: false });
    // Iron tie-back rods anchoring the projecting yellow entrance awning to the main canopy fascia.
    for (const s of [-1, 1]) {
      w.box(-6.81 + s * 1.92, 2.86, 2.82, 0.035, 0.035, 1.15, iron, 0, 0.34);
    }
    for (let i = -4; i <= 4; i++) mouatsPost(w, i * 3.99, 3, 2.33, green, { braceAlongX: true, braceBack: true });
    mouatsDoors(w, -6.81, 0.26, green);
    elevation(w, -0.62, 3.53, -Math.PI / 2, (side) => mouatsStair(side, 0, 0, 3.86, 6.45));
    // The exterior stair climbs along the shop wall to a balustraded landing.
    w.box(6.86, 3.93, 2.16, 2.42, 0.23, 4.32, green);
    w.box(6.86, 4.06, 2.16, 2.34, 0.04, 4.22, '#82644c');
    w.box(6.86, 3.81, 4.29, 2.48, 0.075, 0.1, MOUATS_GREEN_LIT);
    // Knee braces supporting the projecting upper landing back to the canopy fascia.
    for (const lx of [5.85, 7.87]) {
      w.box(lx, 3.44, 3.3, 0.1, 0.11, 1.52, green, 0, -0.52);
    }
    // Perimeter balustrade & newel posts around the landing (open on the -X stair entry).
    w.box(6.86, 5.02, 4.25, 2.4, 0.11, 0.12, green);
    w.box(6.86, 5.085, 4.25, 2.44, 0.036, 0.14, MOUATS_GREEN_LIT);
    w.box(6.86, 4.14, 4.25, 2.36, 0.06, 0.08, green);
    for (let x = 5.84; x <= 7.88; x += 0.29) w.box(x, 4.58, 4.25, 0.044, 0.86, 0.044, green);
    w.box(8.0, 5.02, 2.16, 0.12, 0.11, 4.26, green);
    w.box(8.0, 5.085, 2.16, 0.14, 0.036, 4.3, MOUATS_GREEN_LIT);
    w.box(8.0, 4.14, 2.16, 0.08, 0.06, 4.2, green);
    for (let z = 0.22; z <= 4.08; z += 0.3) w.box(8.0, 4.58, z, 0.044, 0.86, 0.044, green);
    w.box(5.72, 5.02, 1.44, 0.12, 0.11, 2.74, green);
    w.box(5.72, 5.085, 1.44, 0.14, 0.036, 2.78, MOUATS_GREEN_LIT);
    for (let z = 0.22; z <= 2.66; z += 0.3) w.box(5.72, 4.58, z, 0.044, 0.86, 0.044, green);
    for (const [nx, nz] of [
      [5.72, 4.25],
      [8.0, 4.25],
      [8.0, 0.1],
      [5.72, 2.78],
    ] as const) {
      w.box(nx, 4.6, nz, 0.15, 1.12, 0.15, green);
      w.box(nx, 5.19, nz, 0.19, 0.07, 0.19, MOUATS_GREEN_LIT);
    }
    mouatsWindow(w, 6.84, 5.32, 0, 1.85, 2.58, green, 2, { underAwning: true, crossBars: 2 });
    mouatsAwning(w, 6.82, 5.56, 0, 3.31, 2.07, yellow);
    signBacking(w, 6.87, 7.01, 0.21, 7.32, 1.39, green);
    signs.add(w.root.matrix, 6.87, 7.01, 0.21, 7.32, 1.39, 'MOUAT’S', green, white, 'bold 73px Georgia');
    for (const s of [-1, 1]) w.post(s * 16.22, 3.7, 0.14, 0.075, 7.2, '#6c7371');
    for (const x of [-12, -8.4, -5.25, 10, 14]) w.planter(x, 0, 2, 0.47);
  });
  // The high sign and flag balcony face the little forecourt at the west end.
  elevation(b, -16.5, -7.5, -Math.PI / 2, (w) => {
    mouatsTrim(w, 13.2, 7.7, { seed: 23, canopyShadowRange: [2.65, 3.35], beltY: 3.98 });
    w.box(0, 7.81, 1.28, 13.65, 0.2, 3.09, green);
    w.box(0, 7.35, 2.68, 13.48, 1.32, 0.17, green);
    // Projecting crown cornice above the balcony sign, lower architrave and end fascia returns.
    w.box(0, 8.0, 2.79, 13.78, 0.12, 0.34, green);
    w.box(0, 8.08, 2.82, 13.86, 0.06, 0.38, MOUATS_METAL_LIT);
    w.box(0, 6.69, 2.75, 13.62, 0.1, 0.24, MOUATS_GREEN_LIT);
    w.box(0, 6.62, 2.7, 13.52, 0.05, 0.18, MOUATS_GREEN_SHADE);
    for (const x of [-6.64, -4.42, 4.42, 6.64]) w.box(x, 7.35, 2.74, 0.16, 1.24, 0.14, MOUATS_GREEN_LIT);
    for (const s of [-1, 1]) w.box(s * 6.72, 7.35, 1.34, 0.14, 1.34, 2.76, green);
    w.box(0, 7.66, 1.3, 13.2, 0.05, 2.5, MOUATS_SOFFIT);
    signs.add(
      w.root.matrix,
      0,
      7.36,
      2.79,
      8.38,
      1.14,
      (c) => {
        c.fillStyle = white;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '76px Arial';
        c.fillText('M O U A T ’ S', 0, 3, 491);
      },
      green,
      white,
    );
    for (const u of [-4.86, -1.64, 1.64, 4.86]) mouatsWindow(w, u, 5.17, 0, 1.79, 1.66, green, 2, { crossBars: 1 });
    w.box(0, 3.98, 1.27, 13.46, 0.27, 2.71, green);
    w.box(0, 3.83, 1.27, 13.18, 0.05, 2.48, MOUATS_SOFFIT);
    w.box(0, 3.87, 2.66, 13.58, 0.09, 0.16, MOUATS_GREEN_LIT);
    w.box(0, 4.29, 2.58, 13.39, 0.64, 0.15, siding);
    // Framed recessed wainscot bays along the cream balcony parapet.
    for (const bx of [-4.93, -1.64, 1.64, 4.93]) {
      w.box(bx, 4.3, 2.66, 2.94, 0.54, 0.045, green);
      w.box(bx, 4.3, 2.676, 2.76, 0.4, 0.036, '#e6e0ca');
      w.box(bx, 4.3, 2.692, 2.62, 0.29, 0.028, siding);
    }
    w.box(0, 4.69, 2.58, 13.47, 0.15, 0.18, green);
    w.box(0, 4.775, 2.6, 13.56, 0.048, 0.22, MOUATS_GREEN_LIT);
    for (let i = -2; i <= 2; i++) {
      const px = i * 3.29;
      w.box(px, 5.83, 2.54, 0.15, 3.88, 0.18, green);
      w.box(px, 4.86, 2.55, 0.22, 0.14, 0.23, MOUATS_GREEN_LIT);
      w.box(px, 6.56, 2.55, 0.23, 0.16, 0.24, MOUATS_GREEN_LIT);
      w.add(CORBEL_GEO, px, 6.42, 2.71, 0.09, 0.26, 0.22, green);
      if (Math.abs(i) < 2) {
        w.box(px, 5.14, 2.66, 0.13, 0.15, 0.06, iron);
        w.box(px, 5.97, 2.93, 0.055, 1.93, 0.055, brass, 0, 0.4);
        w.post(px, 6.89, 3.31, 0.095, 0.095, brass);
        flag(w, signs, px, 6.71, 3.29, 1.27);
      }
    }
    mouatsCanopy(w, 0, 3.06, 2.32, 13.9, 2.14, metal, { soffit: true });
    w.box(0, -0.4, 2.08, 14, 0.87, 5.72, '#b7b1a5');
    for (const x of [-5.86, 4.54]) w.planter(x, 0.021, 4.19, 0.48);
    for (const u of [-4.94, -1.64, 4.95]) {
      displayWindow(w, signs, u, 1.52, 3.03, 2.35, 3, 'hardware', green);
      mouatsDisplayTrim(w, u, 1.52, 3.03, 2.35, green);
    }
    mouatsDoors(w, 1.59, 0, green);
    for (const u of [-6.6, -3.24, 0, 3.22, 6.57]) {
      const hasBasket = Math.abs(u) > 2 && Math.abs(u) < 6;
      mouatsPost(w, u, 3.18, 4.21, green, { braceAlongX: true, braceBack: !hasBasket });
      if (hasBasket) {
        w.post(u, 2.88, 3.95, 0.023, 0.66, iron);
        w.planter(u, 2.11, 3.95, 0.38);
      }
    }
  });
  // End wall facing the public wharf.
  elevation(b, 16.5, -7.5, Math.PI / 2, (w) => {
    mouatsTrim(w, 13.2, 7.7, { seed: 37, canopyShadowRange: [2.6, 3.2], beltY: 3.45 });
    mouatsCanopy(w, 0, 3.01, 0, 13.92, 2.43, metal, { soffit: true });
    for (const s of [-1, 1]) {
      mouatsWindow(w, s * 4.47, 5.27, 0, 1.02, 2.1, green, 1, { crossBars: 2 });
      displayWindow(w, signs, s * 3.8, 1.51, 4.8, 2.29, 4, 'hardware', green);
      mouatsDisplayTrim(w, s * 3.8, 1.51, 4.8, 2.29, green);
      mouatsPost(w, s * 5.8, 3, 2.27, green, { braceAlongX: true, braceBack: true, radius: 0.098 });
      w.box(s * 3.67, 5.56, 0.06, 0.13, 0.16, 0.06, iron);
      w.box(s * 3.67, 5.89, 0.55, 0.045, 0.058, 1.59, iron, 0, -0.52);
      flag(w, signs, s * 3.67, 6.22, 1.21, 1.31);
    }
    mouatsDoors(w, 0, 0, green);
    signBacking(w, 0, 5.53, 0.13, 6.15, 1.58, green);
    signs.add(w.root.matrix, 0, 5.53, 0.13, 6.15, 1.58, 'MOUAT’S', green, white, 'bold 75px Georgia');
  });
  // Upper rear wall of the Purvis block visible above the warehouse from the boardwalk.
  elevation(b, 0, -14.1, Math.PI, (w) => {
    clapboardWall(w, 0, 4.62, 7.26, 32.5, { tone: 'cream', seed: 41, eaveShadowY: 6.95 });
    for (const s of [-1, 1]) w.box(s * 16.41, 6.12, 0.06, 0.21, 3.2, 0.14, green);
    w.box(0, 7.42, 0.06, 33.24, 0.28, 0.15, green);
    w.box(0, 7.62, 0.13, 33.42, 0.14, 0.3, metal);
    w.box(0, 7.72, 0.15, 33.5, 0.07, 0.34, MOUATS_METAL_LIT);
    for (const x of [-10.5, -3.5, 3.5, 10.5]) {
      mouatsWindow(w, x, 5.95, 0, 1.65, 1.42, green, 2, { crossBars: 1 });
    }
  });
  b.box(-0.1, 1.51, -18.8, 33.2, 5.97, 9.4, '#dad6c8');
  b.box(0.02, 4.53, -18.8, 33.47, 0.22, 9.7, '#636760');
  for (const z of [-23.58, -14.02]) b.box(0.02, 4.66, z, 33.48, 0.09, 0.18, '#777b75');
  // Exposed east wall of the middle link facing the wharf road.
  elevation(b, 16.5, -18.8, Math.PI / 2, (w) => {
    clapboardWall(w, 0, 0.42, 4.35, 9.0, { tone: 'warehouse', seed: 43, eaveShadowY: 3.95 });
    for (const s of [-1, 1]) w.box(s * 4.6, 2.25, 0.055, 0.19, 4.5, 0.13, green);
    w.box(0, 0.2, 0.04, 9.24, 0.4, 0.09, green);
    w.box(0, 4.44, 0.08, 9.54, 0.2, 0.18, green);
    for (const x of [-2.2, 2.2]) mouatsWindow(w, x, 2.45, 0, 1.85, 1.52, green, 2, { crossBars: 1 });
  });
  b.box(-17.8, 2.27, -22, 2.7, 5.67, 16.05, siding);
  b.box(-17.8, 5.22, -22, 3.16, 0.22, 16.55, metal);
  b.box(-17.8, 5.34, -22, 3.22, 0.06, 16.62, MOUATS_METAL_LIT);
  elevation(b, -19.15, -22, -Math.PI / 2, (w) => {
    mouatsTrim(w, 16.05, 5.15, { seed: 47, canopyShadowRange: [2.75, 3.3], cornice: false });
    w.box(0, 5.05, 0.08, 16.3, 0.22, 0.18, green);
    for (const u of [-5, 0, 5]) {
      mouatsWindow(w, u, 1.76, 0, 3.3, 2.32, green, 3, { underAwning: true, crossBars: 1 });
    }
    mouatsCanopy(w, 0, 3.12, 0, 15.98, 1.36, metal, {
      soffit: true,
      cantileverBrackets: true,
      bracketXs: [-7.55, -2.5, 2.5, 7.55],
    });
  });
  function shed(x: number, z: number, width: number, depth: number, h: number, turn: number, ridgeVents = 0) {
    elevation(b, x, z, turn, (w) => {
      w.box(0, h / 2 - 1, 0, width, h + 2, depth, '#e0dfd6');
      w.add(wedge, 0, h, -depth / 2, width, 1.94, depth, siding);
      for (const side of [-1, 1]) {
        const span = Math.hypot(width / 2, 1.94) + 0.44;
        w.box(
          (side * width) / 4,
          h + 0.98,
          0,
          span,
          0.14,
          depth + 0.58,
          '#929797',
          0,
          0,
          -side * Math.atan2(1.94, width / 2),
        );
        let seam = 0;
        for (let i = 0; i <= depth; i += 0.56, seam++)
          w.box(
            (side * width) / 4,
            h + 1.063,
            i - depth / 2,
            span,
            0.041,
            0.043,
            seam % 3 === 0 ? '#a1a6a2' : '#aeb1ac',
            0,
            0,
            -side * Math.atan2(1.94, width / 2),
          );
      }
      shedRoofTrim(w, width, depth, h, 1.94, { ridgeVents });
    });
  }
  shed(-0.4, -29.7, 13.66, 33.8, 5.41, Math.PI / 2, 2);
  shed(11.17, -38.6, 11.04, 12, 3.74, 0, 0);
  // West gable end of the main warehouse (exposed north half + full upper gable).
  elevation(b, -17.3, -29.7, -Math.PI / 2, (w) => {
    clapboardWall(w, -3.58, 0.36, 5.32, 6.32, { tone: 'warehouse', seed: 59, eaveShadowY: 4.9 });
    clapboardGable(w, 0, 5.46, 13.24, 1.86, { tone: 'warehouse', seed: 61 });
    w.box(-6.73, 2.7, 0.06, 0.2, 5.42, 0.14, green);
    w.box(-3.58, 0.18, 0.045, 6.5, 0.36, 0.09, green);
    w.box(0, 5.41, 0.08, 13.86, 0.16, 0.18, green);
    w.box(0, 5.51, 0.1, 13.94, 0.05, 0.22, MOUATS_GREEN_LIT);
    gableVent(w, 0, 6.24, 0, 1.38, 0.84, green);
    mouatsWindow(w, -3.75, 2.55, 0, 1.8, 1.55, green, 2, { crossBars: 1 });
  });
  // East gable end of the main warehouse facing Fulford-Ganges Road.
  elevation(b, 16.5, -29.7, Math.PI / 2, (w) => {
    clapboardWall(w, 0, 0.36, 5.32, 13.24, { tone: 'warehouse', seed: 65, eaveShadowY: 4.9 });
    clapboardGable(w, 0, 5.46, 13.24, 1.86, { tone: 'warehouse', seed: 67 });
    for (const s of [-1, 1]) w.box(s * 6.73, 2.7, 0.06, 0.2, 5.42, 0.14, green);
    w.box(0, 0.18, 0.045, 13.48, 0.36, 0.09, green);
    w.box(0, 5.41, 0.08, 13.86, 0.16, 0.18, green);
    w.box(0, 5.51, 0.1, 13.94, 0.05, 0.22, MOUATS_GREEN_LIT);
    gableVent(w, 0, 6.24, 0, 1.38, 0.84, green);
    for (const x of [-3.2, 1.9]) mouatsWindow(w, x, 2.55, 0, 1.85, 1.58, green, 2, { crossBars: 1 });
  });
  elevation(b, -5.89, -36.56, Math.PI, (w) => {
    w.deck(0, 3.82, 23.61, 7.88);
    w.rail(0, 7.68, 23.45);
    for (let i = -11.5; i < 12; i += 2.28) {
      w.box(i, -0.23, 7.57, 0.49, 0.54, 0.58, '#463e31');
      w.post(i, -2.75, 7.61, 0.51, 5.68, '#524c3d');
    }
    // Boardwalk warehouse wall cladding, pilasters, water table, eave frieze & downspouts.
    clapboardWall(w, -0.06, 0.36, 5.08, 22.8, {
      tone: 'warehouse',
      zBase: -0.014,
      seed: 73,
      eaveShadowY: 4.65,
    });
    w.box(-0.06, 0.18, 0.02, 22.92, 0.36, 0.08, green);
    w.box(-0.06, 0.38, 0.04, 22.98, 0.048, 0.11, MOUATS_GREEN_LIT);
    w.box(-0.06, 5.22, 0.035, 23.02, 0.28, 0.12, green);
    w.box(-0.06, 5.06, 0.055, 23.06, 0.05, 0.14, MOUATS_GREEN_LIT);
    for (const px of [-11.46, 11.32]) {
      w.box(px, 2.68, 0.04, 0.2, 5.36, 0.13, green);
      w.box(px, 0.22, 0.06, 0.25, 0.44, 0.16, MOUATS_GREEN_LIT);
    }
    for (const px of [-6.44, -2.15, 2.15, 6.44]) {
      w.box(px, 2.7, 0.025, 0.14, 4.95, 0.09, green);
      w.lamp(px, 3.38, 0.05);
    }
    for (const dx of [-11.15, 11.02]) w.post(dx, 2.65, 0.11, 0.072, 5.2, '#6c7371');
    for (const x of [-8, -2, 5]) {
      w.planter(x, 0, 1.09, 0.47);
      for (let i = 0; i < 4; i++) {
        const z = 0.575 + 0.15 * i;
        w.box(x + 1.65, 0.59, z, 1.98, 0.063, 0.136, i % 2 ? '#a77c51' : '#98704a');
        for (const side of [-1, 1]) w.post(x + 1.65 + side * 0.84, 0.623, z, 0.024, 0.007, iron);
      }
      for (const side of [-1, 1]) w.box(x + 1.65 + 0.84 * side, 0.285, 0.8, 0.11, 0.56, 0.59, green);
    }
    for (let i = -2; i <= 2; i++) {
      mouatsWindow(w, i * 4.29, 2.36, 0, 2.1, 1.77, green, 3, { underAwning: true, crossBars: 1 });
      mouatsAwning(w, i * 4.29, 3.07, 0, 2.49, 1.01, yellow);
    }
    for (let i = -11.5; i < 12; i += 2.28) w.post(i, -2.81, 0, 0.49, 5.72, '#443d31');
  });
  // Harbour-facing north gable end of the Dragonfly shed.
  elevation(b, 11.17, -44.6, Math.PI, (w) => {
    boardAndBattenWall(w, 0, 0.34, 3.68, 10.72, { seed: 83 });
    boardAndBattenGable(w, 0, 3.78, 10.76, 1.88, { seed: 89 });
    for (const s of [-1, 1]) w.box(s * 5.44, 1.87, 0.055, 0.19, 3.74, 0.13, green);
    w.box(0, 0.17, 0.045, 11.04, 0.34, 0.09, green);
    w.box(0, 0.36, 0.06, 11.1, 0.045, 0.12, MOUATS_GREEN_LIT);
    w.box(0, 3.74, 0.08, 11.34, 0.15, 0.17, green);
    w.box(0, 3.83, 0.095, 11.4, 0.048, 0.2, MOUATS_GREEN_LIT);
    for (const x of [-2.55, 2.55]) mouatsWindow(w, x, 2.04, 0, 1.68, 1.54, green, 2, { crossBars: 1 });
    gableVent(w, 0, 4.46, 0, 1.18, 0.72, green);
  });
  // East wall of the projecting Dragonfly shed facing Fulford-Ganges Road.
  elevation(b, 16.69, -38.6, Math.PI / 2, (w) => {
    boardAndBattenWall(w, 1.96, 0.34, 3.54, 7.82, { seed: 97 });
    w.box(5.92, 1.87, 0.055, 0.19, 3.74, 0.13, green);
    w.box(1.96, 0.17, 0.045, 8.04, 0.34, 0.09, green);
    w.box(1.96, 3.62, 0.075, 8.12, 0.22, 0.15, green);
    for (const x of [0.35, 3.55]) mouatsWindow(w, x, 2.04, 0, 1.65, 1.5, green, 2, { crossBars: 1 });
  });
  elevation(b, 5.65, -40.41, -Math.PI / 2, (w) => {
    boardAndBattenWall(w, -0.15, 0.04, 3.54, 7.98, {
      zBase: 0.005,
      pitch: 0.254,
      seed: 103,
      skipBatten: (x) =>
        (x > -2.72 && x < -0.7) || (x > -0.66 && x < 0.84) || (x > 1.55 && x < 3.82),
    });
    w.box(-4.1, 1.87, 0.055, 0.18, 3.74, 0.12, green);
    w.box(3.8, 1.87, 0.055, 0.18, 3.74, 0.12, green);
    w.box(-0.15, 3.62, 0.065, 8.12, 0.22, 0.14, green);
    w.post(3.62, 1.8, 0.12, 0.065, 3.55, '#6c7371');
    displayWindow(w, signs, -1.71, 1.65, 1.85, 1.49, 2, 'gifts', white, 0.07);
    // Crisp white wood casing around the Dragonfly display window & brackets under flower box.
    for (const s of [-1, 1]) {
      w.box(-1.71 + s * 1.0, 1.65, 0.12, 0.1, 1.68, 0.08, white);
      w.add(CORBEL_GEO, -1.72 + s * 0.72, 0.62, 0.27, 0.075, 0.22, 0.34, green);
    }
    w.box(-1.71, 2.47, 0.13, 2.18, 0.11, 0.11, white);
    w.glass(0.09, 1.29, 0.07, 1.33, 2.46, green, 1);
    for (const s of [-1, 1]) w.box(0.09 + s * 0.75, 1.29, 0.135, 0.11, 2.66, 0.1, green);
    w.box(0.09, 2.6, 0.15, 1.66, 0.12, 0.12, green);
    w.box(0.09, 0.26, 0.22, 1.24, 0.34, 0.05, green);
    w.box(0.09, 0.18, 0.25, 1.14, 0.16, 0.018, MOUATS_BRASS);
    w.box(0.56, 1.15, 0.265, 0.04, 0.34, 0.065, MOUATS_BRASS);
    w.box(-1.72, 0.83, 0.44, 1.97, 0.24, 0.45, green);
    w.box(-1.72, 0.96, 0.45, 2.04, 0.045, 0.49, MOUATS_GREEN_LIT);
    for (let i = 0; i < 12; i++)
      w.flower(-2.54 + i * 0.15, 1.044, 0.5, 0.24, 0.2, 0.22, i % 3 ? '#b32b28' : white);
    doubleUtilityDoor(w, 2.68, 1.37, 0.04, 2.09, 2.75, green);
    mouatsCanopy(w, -0.78, 2.936, 0, 4.56, 0.55, '#866a51', {
      trimColor: '#6b523d',
      whiteTrim: false,
      soffit: true,
      cantileverBrackets: true,
      bracketXs: [-2.78, -0.74, 1.18],
      fasciaHeight: 0.2,
      slimFront: true,
    });
    signs.add(
      w.root.matrix,
      -0.78,
      2.71,
      0.64,
      4.54,
      0.45,
      'Dragonfly Art Supplies',
      white,
      iron,
      '55px Arial',
    );
    dragonflyEntrance(w);
    w.add(pane, -1.71, 1.65, 0.22, 1.8, 1.44, 1, white);
    w.add(pane, 0.09, 1.46, 0.22, 1.26, 2, 1, white);
    for (const u of [-3.13, 1.04]) w.planter(u, 0.04, 0.71, 0.42);
  });
}

// The Harbour Building has an open upper verandah at each corner.
function salty(c: CanvasRenderingContext2D) {
  c.fillStyle = '#173d50';
  c.strokeStyle = '#98b3ab';
  c.lineWidth = 6;
  c.beginPath();
  c.ellipse(0, 0, 230, 44, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, side);
    for (let i = 0; i < 3; i++) {
      c.strokeStyle = ['#569cac', '#32678a', '#15354f'][i];
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(-129, -34 + i * 3);
      c.bezierCurveTo(-296, 37, -227, -67, -170, -30 + i * 5);
      c.stroke();
    }
    c.restore();
  }
  c.fillStyle = white;
  c.font = '900 54px Georgia';
  c.textAlign = 'center';
  c.fillText('OLD SALTY', 0, 10, 323);
  c.font = 'italic 18px Georgia';
  c.fillText('Unique gifts & apparel', 0, 31);
}
export function harbourBuilding(b: Front, signs: Signs) {
  const stucco = '#edd6bc',
    stuccoLit = litTone(stucco, 1.1),
    stuccoShade = shadeTone(stucco, 0.88),
    wood = '#7b4629',
    woodLit = litTone(wood, 1.24),
    woodShade = shadeTone(wood, 0.7),
    band = '#926c50',
    bandLit = litTone(band, 1.2),
    bandShade = shadeTone(band, 0.74),
    awning = '#45836b',
    awningLit = litTone(awning, 1.18),
    awningShade = shadeTone(awning, 0.76);

  // Core stucco block, grounded stone plinth & roof deck with perimeter parapet coping.
  b.box(0, 2.72, -15.5, 20, 9.06, 31, stucco);
  b.box(0, 0.22, -15.5, 20.12, 0.44, 31.12, '#73685a');
  b.box(0, 0.46, -15.5, 20.2, 0.045, 31.2, '#9a8e7c');
  b.box(0, 7.27, -15.5, 20.5, 0.24, 31.36, '#757775');
  b.box(0, 7.41, -15.5, 19.38, 0.06, 30.6, '#878581');
  // Perimeter roof parapet coping & rooftop ventilators.
  b.box(0, 7.48, -31.12, 20.52, 0.14, 0.24, '#6b706d');
  for (const s of [-1, 1]) {
    b.box(s * 10.16, 7.48, -15.5, 0.24, 0.14, 31.38, '#6b706d');
    b.box(s * 9.9, 3.62, 0.065, 0.24, 7.24, 0.14, stuccoLit);
    b.box(s * 9.9, 3.62, -30.98, 0.24, 7.24, 0.14, stuccoLit);
  }
  for (const vz of [-7, -16, -24]) roofVent(b, 0, 7.64, vz);

  // Stepped heritage centre parapet, crown cornice & framed HARBOUR BUILDING entablature.
  b.box(0, 7.36, -0.18, 12.12, 0.83, 0.63, stucco);
  b.box(0, 7.83, -0.18, 12.22, 0.13, 0.74, green);
  b.box(0, 7.91, -0.18, 12.3, 0.045, 0.79, MOUATS_GREEN_LIT);
  b.add(CROWN_CORNICE_GEO, 0, 7.72, 0.22, 12.26, 0.18, 0.18, MOUATS_GREEN_LIT);
  b.box(0, 7.27, -0.18, 6.54, 1.85, 0.72, stucco);
  b.box(0, 8.21, -0.18, 6.61, 0.1, 0.75, green);
  b.box(0, 8.28, -0.18, 6.72, 0.05, 0.82, MOUATS_GREEN_LIT);
  b.add(CROWN_CORNICE_GEO, 0, 8.1, 0.25, 6.68, 0.18, 0.18, MOUATS_GREEN_LIT);
  // Stepped stucco pilaster piers flanking the central parapet & cornice frieze band.
  for (const px of [-5.96, -3.22, 3.22, 5.96]) {
    const ph = Math.abs(px) < 4 ? 1.86 : 0.86;
    const py = Math.abs(px) < 4 ? 7.28 : 7.36;
    b.box(px, py, 0.17, 0.28, ph, 0.14, stuccoLit);
    b.box(px, py + ph * 0.5 + 0.04, 0.19, 0.34, 0.08, 0.18, green);
  }
  b.box(0, 6.9, 0.08, 12.16, 0.12, 0.16, stuccoShade);
  for (let x = -5.6; x <= 5.6; x += 0.93) {
    if (Math.abs(x) < 3.35) continue;
    b.add(CORBEL_GEO, x, 7.56, 0.22, 0.08, 0.2, 0.18, green);
  }
  signBackingBoard(b, 0, 7.31, 0.3, 6.12, 0.72, '#804836');
  signs.add(
    b.root.matrix,
    0,
    7.31,
    0.3,
    6.12,
    0.72,
    'HARBOUR BUILDING',
    '#853f2d',
    white,
    'bold 62px Georgia',
  );

  // Four centre second-storey windows with heritage casings, sills, corbels & rain-drip hoods.
  for (const x of [-3.96, -2.52, 2.52, 3.96]) {
    b.glass(x, 5.6, 0, 1.17, 1.92, band, 2);
    windowTrim(b, x, 5.6, 0, 1.17, 1.92, band, bandLit, bandShade, true);
    b.box(x, 5.93, 0.19, 1.22, 0.057, 0.08, white);
    b.lamp(x, 6.87, 0.1);
  }

  // Grounded sidewalk apron along Purvis Lane (top at y = 0.01 clear for paving overlay).
  b.box(0, -0.225, 1.31, 24, 0.47, 3.27, '#b4ab98');

  // Upgraded central standing-seam green canopy with soffit, exposed rafters, end returns & flashing.
  canopy(b, 0, 3.51, 0, 12.47, 2.44, awning);
  b.box(0, 3.51 + 2.44 * Math.tan(0.31) + 0.04, 0.05, 12.56, 0.1, 0.1, green);
  b.box(0, 3.49, 1.22, 12.3, 0.045, 2.28, MOUATS_SOFFIT);
  b.box(0, 3.38, 2.26, 12.34, 0.12, 0.12, awningShade);
  for (let i = 0; i <= 8; i++) {
    const rx = -6.0 + i * 1.5;
    b.box(rx, 3.44, 1.22, 0.068, 0.09, 2.32, awningShade);
  }
  for (const s of [-1, 1]) {
    b.box(s * 6.2, 3.51 + 0.16 * 2.44 - 0.02, 1.22, 0.075, 0.16, 2.44 * 1.05, awning, 0, 0.31);
    b.box(s * 6.2, 3.44, 1.22, 0.07, 0.21, 2.44, awning);
  }

  function stripe(x: number, z: number, width: number) {
    const n = Math.round(width * 4.7),
      step = width / n;
    for (let i = 0; i < n; i++) {
      const u = x - width / 2 + (i + 0.5) * step,
        color = i % 2 ? red : white;
      b.box(u, 3.27, z, step, 0.06, 1.09, color, 0, 0.34);
      b.box(u, 3.01, z + 0.51, step, 0.24, 0.065, color);
    }
    // Closed triangular awning end cheeks & underside trim lip.
    for (const side of [-1, 1]) {
      const sx = x + side * (width / 2 - 0.024);
      b.add(AWNING_CHEEK_GEO, sx, 3.24, z, 0.048, 0.35, 1.04, red);
      b.box(sx, 3.01, z, 0.05, 0.22, 1.04, red);
    }
    b.box(x, 2.885, z + 0.51, width + 0.02, 0.024, 0.07, '#8d1f25');
  }

  for (const s of [-1, 1]) {
    const x = s * 8.09;
    // Main Purvis display bay (preserving displayWindow at z + 0.142) + perimeter casing & bulkhead.
    const dx = s * 3.46;
    displayWindow(b, signs, dx, 1.57, 5.96, 2.51, 4, s === 1 ? 'gifts' : 'clothing', wood);
    for (const k of [-1, 1]) {
      b.box(dx + k * (5.96 / 2 + 0.095), 1.57, 0.075, 0.13, 2.74, 0.12, wood);
      b.box(dx + k * (5.96 / 2 + 0.145), 1.57, 0.055, 0.036, 2.66, 0.08, woodLit);
    }
    b.box(dx, 0.24, 0.058, 6.18, 0.44, 0.11, wood);
    for (let p = 0; p < 4; p++) {
      const px = dx - 2.16 + p * 1.44;
      b.box(px, 0.24, 0.112, 1.24, 0.28, 0.024, woodShade);
      b.box(px, 0.24, 0.124, 1.12, 0.2, 0.02, woodLit);
    }
    b.box(dx, 2.93, 0.095, 6.28, 0.12, 0.15, wood);
    b.box(dx, 3.0, 0.125, 6.36, 0.045, 0.2, woodLit);

    // Upper verandah window & corner double doors with moulded heritage surround.
    b.glass(x, 5.62, 0, 2.38, 2.29, wood, 2);
    windowTrim(b, x, 5.62, 0, 2.38, 2.29, wood, woodLit, woodShade, true);
    doors(b, x, 0, wood);
    for (const k of [-1, 1]) {
      b.box(x + k * 1.24, 1.39, 0.08, 0.15, 2.82, 0.14, wood);
      b.box(x + k * 0.58, 0.15, 0.195, 0.96, 0.17, 0.018, MOUATS_BRASS);
    }
    b.box(x, 2.8, 0.105, 2.66, 0.14, 0.17, wood);
    b.box(x, 2.88, 0.135, 2.74, 0.048, 0.21, woodLit);
    b.box(x, 0.05, 0.22, 2.42, 0.065, 0.24, '#8a8579');

    // Open upper corner verandah deck, soffit, balustrade & heavy timber posts.
    b.box(x, 3.5, 1.2, 4.29, 0.3, 2.52, band);
    b.box(x, 3.34, 1.2, 4.14, 0.045, 2.34, MOUATS_SOFFIT);
    b.box(x, 3.38, 2.44, 4.36, 0.075, 0.12, bandLit);
    b.box(x, 4.02, 2.35, 4.24, 1.02, 0.18, band);
    for (let i = -10; i <= 10; i++) b.box(x + i * 0.197, 4.09, 2.46, 0.173, 0.85, 0.07, '#ac896b');
    b.box(x, 4.65, 2.41, 4.28, 0.087, 0.15, green);
    b.box(x, 4.71, 2.41, 4.34, 0.036, 0.18, MOUATS_GREEN_LIT);
    for (let i = -10; i <= 10; i++) b.box(x + i * 0.196, 4.51, 2.41, 0.045, 0.39, 0.046, green);
    for (const j of [-1, 1]) {
      const u = x + j * 2.03;
      b.box(u, 3.52, 2.27, 0.19, 7.04, 0.19, band);
      b.box(u, 6.44, 2.98, 0.18, 2.16, 0.2, band, 0, 0.77);
      // Stepped stone footing, base collar, mid-verandah belt block & top capital.
      b.box(u, 0.18, 2.27, 0.29, 0.36, 0.29, '#c4ba9c');
      b.box(u, 0.38, 2.27, 0.33, 0.055, 0.33, '#d8ceb2');
      b.box(u, 3.45, 2.27, 0.26, 0.14, 0.26, bandLit);
      b.box(u, 6.92, 2.27, 0.26, 0.14, 0.26, bandLit);
      // High knee braces under the verandah floor beam (strictly above y = 2.8m).
      b.box(u, 3.12, 1.98, 0.085, 0.68, 0.085, band, 0, -0.78);
      b.box(u - j * 0.27, 3.12, 2.27, 0.085, 0.68, 0.085, band, 0, 0, j * 0.78);
      b.add(CORBEL_GEO, u, 6.82, 2.44, 0.1, 0.28, 0.24, band);
    }

    // Cantilevered upper verandah roof with standing-seam ribs, fascia trim & exposed rafters.
    b.box(x, 7.22, 1.64, 4.64, 0.26, 4.65, awning, 0, 0.086);
    for (let i = -3; i <= 3; i++) {
      b.box(x + i * 0.68, 7.37, 1.64, 0.032, 0.036, 4.6, i % 2 === 0 ? awningLit : awningShade, 0, 0.086);
    }
    b.box(x, 7.02, 3.99, 4.7, 0.3, 0.13, green);
    b.box(x, 7.19, 4.02, 4.78, 0.05, 0.17, MOUATS_GREEN_LIT);
    for (const j of [-1, 1]) {
      b.box(x + j * 2.31, 7.18, 1.64, 0.09, 0.26, 4.68, green, 0, 0.086);
    }
    for (let i = -2; i <= 2; i++) b.box(x + i * 0.93, 7, 1.82, 0.095, 0.17, 4.06, band, 0, 0.086);

    b.planter(s * 5.53, 0, 1.53, 0.45);
    stripe(x, 2.93, 4.22);
    stripe(s * 3.04, 2.93, 5.52);
    for (let j = 0; j < 4; j++) {
      const u = s * (1.32 + j * 1.41);
      b.box(u, 0.38, 0.21, 0.83, 0.11, 0.12, wood);
      b.box(u, 2.51, 0.18, 0.16, 0.15, 0.19, '#ffdb94');
    }

    // Long side boardwalk canopies with fascia, standing seams, plinth posts & high knee braces.
    b.box(s * 10.84, 3.55, -15.4, 2.43, 0.19, 31.44, awning, 0, 0, -s * 0.28);
    b.box(s * 11.98, 3.22, -15.4, 0.11, 0.22, 31.48, green);
    b.box(s * 12.02, 3.35, -15.4, 0.14, 0.045, 31.54, MOUATS_GREEN_LIT);
    for (let sz = -30.4; sz <= -0.4; sz += 1.5) {
      b.box(s * 10.84, 3.66, sz, 2.38, 0.032, 0.036, awningLit, 0, 0, -s * 0.28);
    }
    for (let j = 0; j < 10; j++) {
      const pz = -j * 3.33;
      b.post(s * 11.87, 1.62, pz, 0.13, 3.24, wood);
      b.box(s * 11.87, 0.12, pz, 0.24, 0.24, 0.24, '#8b8478');
      b.box(s * 11.87, 3.08, pz, 0.21, 0.12, 0.21, woodLit);
      b.box(s * 11.6, 2.92, pz, 0.075, 0.62, 0.075, wood, 0, 0, s * 0.78);
    }
  }

  signs.add(
    b.root.matrix,
    -8.09,
    4.04,
    2.53,
    3.68,
    1.18,
    'Mouat’s',
    '#edddba',
    green,
    'italic bold 68px Georgia',
    true,
  );
  signs.add(b.root.matrix, 8.09, 4.04, 2.53, 3.74, 1.26, salty, green, white);

  // Upper landing & heritage east exterior stair (closed risers, carriage stringers & newels).
  b.box(10.97, 3.52, 1.28, 1.77, 0.2, 2.45, band);
  b.box(10.97, 3.64, 1.28, 1.72, 0.04, 2.38, '#82634c');
  // Perimeter balustrade on the east & south edges of the upper stair landing.
  b.box(11.82, 4.56, 1.28, 0.11, 0.1, 2.42, green);
  b.box(10.97, 4.56, 2.46, 1.74, 0.1, 0.11, green);
  for (let i = 0; i < 6; i++) b.box(11.82, 4.08, 0.22 + i * 0.44, 0.045, 0.88, 0.045, green);
  for (let i = 0; i < 4; i++) b.box(10.22 + i * 0.5, 4.08, 2.46, 0.045, 0.88, 0.045, green);
  for (const [nx, nz] of [
    [11.82, 2.46],
    [11.82, 0.12],
    [10.14, 2.46],
  ] as const) {
    b.box(nx, 4.14, nz, 0.14, 1.08, 0.14, green);
    b.box(nx, 4.71, nz, 0.18, 0.065, 0.18, MOUATS_GREEN_LIT);
  }
  heritageStair(b, 10.97, -4.9, 3.55, -5.11, green, '#82634c', 18);

  // Old Salty's freestanding painted post, fluted foot, finial cap & wheeled display cart.
  for (let i = 0; i < 16; i++)
    b.post(10.29, 0.13 + i * 0.19, 2.62, 0.32, 0.19, ['#2d625d', '#458c92', '#224461', '#6b9191'][i % 4]);
  b.post(10.29, 0.21, 2.62, 0.43, 0.38, silver);
  b.post(10.29, 3.22, 2.62, 0.38, 0.08, '#224461');
  b.post(10.29, 3.34, 2.62, 0.2, 0.18, MOUATS_BRASS);
  b.box(10.85, 0.86, 1.63, 0.87, 0.78, 0.48, wood);
  b.box(10.85, 1.28, 1.63, 1.06, 0.07, 0.64, band);
  b.box(10.85, 0.44, 1.63, 0.94, 0.05, 0.54, woodShade);
  for (const s of [-1, 1]) {
    b.post(10.85 + s * 0.38, 0.26, 1.63, 0.05, 0.48, iron);
    b.box(10.85 + s * 0.56, 1.18, 1.63, 0.14, 0.055, 0.42, bandLit);
  }

  // West elevation along Purvis Lane with heritage window surrounds, cornice & striped awning.
  elevation(b, -10, -15.5, -Math.PI / 2, (w) => {
    w.box(0, 3.56, 0.065, 30.8, 0.14, 0.13, stuccoShade);
    w.box(0, 7.12, 0.08, 31.1, 0.2, 0.18, green);
    w.add(CROWN_CORNICE_GEO, 0, 7.22, 0.2, 31.2, 0.18, 0.18, MOUATS_GREEN_LIT);
    for (let x = -14.2; x <= 14.2; x += 2.36) {
      if (Math.abs(x) < 4.1) continue;
      w.add(CORBEL_GEO, x, 6.96, 0.19, 0.08, 0.18, 0.17, green);
    }
    for (let i = -3; i <= 3; i++) {
      const wx = i * 3.55;
      w.glass(wx, 1.55, 0, 3.31, 2.4, wood, 3);
      w.add(pane, wx, 1.55, .15, 3.26, 2.35, 1, wood);
      w.add(pane, wx, 5.48, .15, 1.4, 1.65, 1, band);
      for (const k of [-1, 1]) w.box(wx + k * 1.75, 1.55, 0.075, 0.12, 2.58, 0.11, wood);
      w.box(wx, 0.22, 0.058, 3.48, 0.4, 0.1, wood);
      w.box(wx, 0.22, 0.11, 3.16, 0.24, 0.024, woodShade);
      w.box(wx, 2.86, 0.09, 3.58, 0.12, 0.14, wood);
      w.glass(wx, 5.48, 0, 1.45, 1.7, band, 2);
      windowTrim(w, wx, 5.48, 0, 1.45, 1.7, band, bandLit, bandShade, true);
    }
    // Mount the west sign clear of the cornice and lintels.
    w.box(0, 6.77, 0.14, 7.42, 0.71, 0.28, green);
    signBackingBoard(w, 0, 6.77, 0.35, 7.4, 0.83, '#80392d');
    signs.add(w.root.matrix, 0, 6.77, 0.35, 7.4, 0.83, 'HARBOUR BUILDING', '#80392d', white);
    // Crisp 48-stripe red/white awning with closed end cheeks & lower trim lip.
    const stripes = 48;
    const sw = 30.25 / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = -15.125 + (i + 0.5) * sw;
      const col = i % 2 ? red : white;
      w.box(sx, 3.02, 2.25, sw, 0.095, 0.93, col, 0, 0.39);
      w.box(sx, 2.79, 2.68, sw, 0.21, 0.06, col);
    }
    for (const s of [-1, 1]) {
      w.add(AWNING_CHEEK_GEO, s * 15.1, 3.0, 2.25, 0.05, 0.34, 0.9, red);
    }
    w.box(0, 2.68, 2.68, 30.28, 0.025, 0.065, '#8d1f25');
  });
}
