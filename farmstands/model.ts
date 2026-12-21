import type { Model } from '../model.ts';

import type { StandKind } from './data.ts';

type Silhouette = 'gableFront' | 'gableSide' | 'shed' | 'cupboard' | 'cart' | 'saltbox';

type Rng = {
  next: () => number;
  range: (min: number, max: number) => number;
  int: (max: number) => number;
  chance: (p: number) => boolean;
  pick: <T>(items: readonly T[]) => T;
};

type Palette = {
  frame: string;
  frameDark: string;
  panel: string;
  panelAlt: string;
  counter: string;
  trim: string;
  accent: string;
  signBg: string;
  signInk: string;
};

type RoofStyle = {
  main: string;
  shade: string;
  ridge: string;
  rib: string;
  corrugated: boolean;
  canvasStripe?: string;
};

type Layout = {
  counterX: number;
  counterY: number;
  counterZ: number;
  counterW: number;
  counterD: number;
  shelfY: number | null;
  shelfZ: number;
  shelfW: number;
  shelfD: number;
  lowShelfY: number | null;
  lowShelfZ: number;
  lowShelfW: number;
  lowShelfD: number;
  frontZ: number;
  eaveY: number;
  postX: number;
  honourX: number;
  honourY: number;
  honourZ: number;
  signY: number;
  signZ: number;
  signW: number;
  sideBench: { x: number; y: number; z: number; w: number; d: number } | null;
};

const LEG_BOTTOM = -0.65;
const IRON = '#2c3438';
const BRASS = '#c49b4e';
const CREAM = '#f2e8cf';
const CHALK = '#2d3538';
const TIN = '#8c9699';
const TIN_DARK = '#6a7478';
const TERRA = '#b56341';
const CRATE_WOOD = '#b48a5c';
const CRATE_DARK = '#8c6640';

const PALETTES: readonly Palette[] = [
  {
    // Warm Salt Spring raw cedar
    frame: '#875b3b',
    frameDark: '#634129',
    panel: '#a2744c',
    panelAlt: '#946842',
    counter: '#bd9062',
    trim: '#cfb082',
    accent: '#3e624b',
    signBg: '#2e4c3d',
    signInk: '#f4ebd4',
  },
  {
    // Heritage barn red & cream
    frame: '#6b3b2c',
    frameDark: '#4f2a20',
    panel: '#8e392f',
    panelAlt: '#7c3128',
    counter: '#b58758',
    trim: '#f0e6ce',
    accent: '#365845',
    signBg: '#f0e6ce',
    signInk: '#6e2822',
  },
  {
    // Spruce & sage orchard booth
    frame: '#495a4b',
    frameDark: '#334337',
    panel: '#687e67',
    panelAlt: '#5c725c',
    counter: '#b6895a',
    trim: '#efe6cf',
    accent: '#a24e35',
    signBg: '#2b473a',
    signInk: '#f3ebd5',
  },
  {
    // Weathered driftwood & coastal whitewash
    frame: '#807667',
    frameDark: '#5f564a',
    panel: '#e5dcc5',
    panelAlt: '#d7ccb4',
    counter: '#b88c5e',
    trim: '#4b6978',
    accent: '#4b6978',
    signBg: '#3f5b69',
    signInk: '#f5eedc',
  },
  {
    // Warm harvest ochre & walnut
    frame: '#664731',
    frameDark: '#4d3524',
    panel: '#c49648',
    panelAlt: '#b3863d',
    counter: '#a87c4f',
    trim: '#f2e8d0',
    accent: '#3e5e46',
    signBg: '#4c3525',
    signInk: '#f3e5c3',
  },
  {
    // Coastal slate blue & raw cedar
    frame: '#7c5538',
    frameDark: '#5c3e28',
    panel: '#506a78',
    panelAlt: '#455d6a',
    counter: '#be9163',
    trim: '#f1e7d0',
    accent: '#b56341',
    signBg: '#2d3f4a',
    signInk: '#f3e9d3',
  },
];

const ROOFS: readonly RoofStyle[] = [
  {
    // Weathered cedar shakes
    main: '#6c5645',
    shade: '#574437',
    ridge: '#4f3d31',
    rib: '#7d6552',
    corrugated: false,
  },
  {
    // Galvanized corrugated tin
    main: '#8a9496',
    shade: '#717b7e',
    ridge: '#626c70',
    rib: '#a6b0b0',
    corrugated: true,
  },
  {
    // Standing-seam forest metal
    main: '#315242',
    shade: '#253f33',
    ridge: '#21382d',
    rib: '#426855',
    corrugated: true,
  },
  {
    // Oxidized barn-red tin
    main: '#7e372d',
    shade: '#632a22',
    ridge: '#54231c',
    rib: '#96473b',
    corrugated: true,
  },
  {
    // Charcoal metal roof
    main: '#434d53',
    shade: '#333b40',
    ridge: '#2a3136',
    rib: '#58646b',
    corrugated: true,
  },
];

const CANVAS_AWNINGS: readonly RoofStyle[] = [
  { main: '#335a47', shade: '#274637', ridge: '#244032', rib: '#efe5cc', corrugated: false, canvasStripe: '#efe5cc' },
  { main: '#9a4032', shade: '#7a3126', ridge: '#6d2b21', rib: '#f2e8d0', corrugated: false, canvasStripe: '#f2e8d0' },
  { main: '#395770', shade: '#2b4357', ridge: '#24394a', rib: '#efe6cf', corrugated: false, canvasStripe: '#efe6cf' },
  { main: '#b88538', shade: '#946a2b', ridge: '#825c24', rib: '#f4ebd4', corrugated: false, canvasStripe: '#f4ebd4' },
];

const HONOUR_COLORS = ['#2f5642', '#8a342b', '#765035', '#425b69', '#6e797d'] as const;

const FLOWER_PALETTES: readonly (readonly string[])[] = [
  ['#e6b329', '#d66d29', '#f1d04e', '#c13f36'], // sunflowers & dahlias
  ['#7e63a8', '#9c7ec2', '#d78aa5', '#efe6f2'], // lavender & sweet peas
  ['#d85668', '#ea8ca2', '#f1d37a', '#f4ede0'], // cottage roses & zinnias
  ['#dc6a34', '#e5b835', '#6a87be', '#f1e9d5'], // coastal wildflowers
];

const GLAZE_PALETTE = ['#7da094', '#345578', '#b0643b', '#e5dbc6', '#3c4246', '#c59545'] as const;
const TEXTILE_PALETTE = ['#35516d', '#b8613d', '#c89b44', '#587158', '#e8dec7', '#83424c'] as const;
const EGG_TONES = ['#b67b4f', '#f2ead7', '#a8c4bc', '#d4b287', '#9c633f'] as const;

function makeRng(seed: number): Rng {
  const finite = Number.isFinite(seed) ? seed : 0;
  const hi = Math.round((finite - (finite | 0)) * 1e6);
  let state = (((finite | 0) ^ Math.imul(hi, 0x85ebca6b) ^ 0x9e3779b9) >>> 0) || 0x6d2b79f5;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (max) => Math.floor(next() * max),
    chance: (p) => next() < p,
    pick: (items) => items[Math.floor(next() * items.length)],
  };
}

function chooseSilhouette(kind: StandKind, rng: Rng): Silhouette {
  const table: Record<StandKind, readonly Silhouette[]> = {
    firewood: ['gableSide', 'shed', 'gableFront'],
    eggs: ['cupboard', 'gableFront', 'shed', 'gableSide', 'cupboard'],
    flowers: ['cart', 'shed', 'gableSide', 'saltbox', 'gableFront'],
    produce: ['gableSide', 'saltbox', 'shed', 'cart', 'gableFront'],
    baking: ['cupboard', 'gableFront', 'saltbox', 'shed', 'gableSide'],
    craft: ['gableFront', 'cupboard', 'saltbox', 'shed', 'gableSide'],
    mixed: ['gableSide', 'saltbox', 'gableFront', 'shed', 'cart', 'cupboard'],
  };
  return rng.pick(table[kind]);
}

// Grounded vertical post extending to y = -0.65 so slopes never expose floating legs.
function leg(m: Model, x: number, z: number, topY: number, thickness: number, color: string, round = false) {
  const h = topY - LEG_BOTTOM;
  const cy = (topY + LEG_BOTTOM) * 0.5;
  if (round) m.post(x, cy, z, thickness, h, color);
  else m.box(x, cy, z, thickness, h, thickness, color);
}

// Knee brace tucked cleanly between post and header beam.
function kneeBrace(
  m: Model,
  x: number,
  y: number,
  z: number,
  len: number,
  thick: number,
  color: string,
  axis: 'x' | 'z',
  dir: -1 | 1,
) {
  const angle = dir * 0.78;
  if (axis === 'x') m.box(x, y, z, thick, len, thick, color, 0, 0, angle);
  else m.box(x, y, z, thick, len, thick, color, 0, angle, 0);
}

// Add a sloped roof plane spanning Z (ridge along X) with optional standing seams / rafters.
function addZSlopeRoof(
  m: Model,
  width: number,
  zStart: number,
  yStart: number,
  zEnd: number,
  yEnd: number,
  roof: RoofStyle,
  rafterColor: string,
  ribCount: number,
) {
  const run = zEnd - zStart;
  const dy = yStart - yEnd; // positive when sloping down toward +Z
  const slopeLen = Math.hypot(run, dy);
  const pitch = Math.atan2(dy, run);
  const cz = (zStart + zEnd) * 0.5;
  const cy = (yStart + yEnd) * 0.5;
  const thick = roof.corrugated ? 0.042 : 0.068;
  const ny = Math.cos(pitch);
  const nz = Math.sin(pitch);

  if (roof.canvasStripe) {
    // Alternating woven canvas stripes along X.
    const stripes = Math.max(5, Math.min(9, Math.round(width / 0.32) | 1));
    const sw = width / stripes;
    for (let i = 0; i < stripes; i++) {
      const sx = -width * 0.5 + (i + 0.5) * sw;
      m.box(sx, cy, cz, sw + 0.004, thick, slopeLen, i % 2 === 0 ? roof.main : roof.canvasStripe, 0, pitch);
    }
  } else {
    m.box(0, cy, cz, width, thick, slopeLen, roof.main, 0, pitch);
    // Standing-seam ribs or subtle cedar shake course shadow lines.
    if (roof.corrugated) {
      const n = Math.max(4, ribCount);
      for (let i = 0; i <= n; i++) {
        const rx = -width * 0.47 + (i / n) * width * 0.94;
        m.box(rx, cy + ny * (thick * 0.5 + 0.012), cz + nz * (thick * 0.5 + 0.012), 0.022, 0.024, slopeLen - 0.02, roof.rib, 0, pitch);
      }
    } else {
      // Three subtle stepped shake shadow battens across the slope.
      for (const f of [-0.28, 0.06, 0.36]) {
        const bx = 0;
        const by = cy - f * dy + ny * (thick * 0.5 + 0.008);
        const bz = cz + f * run + nz * (thick * 0.5 + 0.008);
        m.box(bx, by, bz, width + 0.01, 0.018, 0.045, roof.shade, 0, pitch);
      }
    }
  }

  // Exposed underside rafters.
  const rafters = Math.max(3, Math.min(5, Math.round(width / 0.65) + 1));
  for (let i = 0; i < rafters; i++) {
    const rx = -width * 0.44 + (i / (rafters - 1)) * width * 0.88;
    m.box(rx, cy - ny * (thick * 0.5 + 0.032), cz - nz * (thick * 0.5 + 0.032), 0.052, 0.064, slopeLen - 0.06, rafterColor, 0, pitch);
  }
}

// Add a sloped roof plane spanning X (ridge along Z) for front-facing gables.
function addXSlopeRoof(
  m: Model,
  depth: number,
  zMid: number,
  xRidge: number,
  yRidge: number,
  xEave: number,
  yEave: number,
  roof: RoofStyle,
  rafterColor: string,
  ribCount: number,
) {
  const side = xEave > xRidge ? 1 : -1;
  const run = Math.abs(xEave - xRidge);
  const rise = yRidge - yEave;
  const slopeLen = Math.hypot(run, rise);
  const angle = Math.atan2(rise, run);
  const roll = -side * angle;
  const cx = (xRidge + xEave) * 0.5;
  const cy = (yRidge + yEave) * 0.5;
  const thick = roof.corrugated ? 0.042 : 0.068;
  const nx = side * Math.sin(angle);
  const ny = Math.cos(angle);

  m.box(cx, cy, zMid, slopeLen, thick, depth, roof.main, 0, 0, roll);

  if (roof.corrugated) {
    const n = Math.max(3, ribCount);
    for (let i = 0; i <= n; i++) {
      const rz = zMid - depth * 0.46 + (i / n) * depth * 0.92;
      m.box(cx + nx * (thick * 0.5 + 0.012), cy + ny * (thick * 0.5 + 0.012), rz, slopeLen - 0.02, 0.024, 0.022, roof.rib, 0, 0, roll);
    }
  } else {
    for (const f of [-0.25, 0.12, 0.42]) {
      const bx = cx + side * f * run + nx * (thick * 0.5 + 0.008);
      const by = cy - f * rise + ny * (thick * 0.5 + 0.008);
      m.box(bx, by, zMid, 0.045, 0.018, depth + 0.01, roof.shade, 0, 0, roll);
    }
  }

  // Front and back bargeboards / fascia trim.
  for (const end of [-1, 1]) {
    m.box(cx - nx * 0.015, cy - ny * 0.025, zMid + end * (depth * 0.5 - 0.03), slopeLen + 0.03, 0.088, 0.046, rafterColor, 0, 0, roll);
  }
}

// Vertical cedar board-and-batten apron under the counter.
function addBoardApron(
  m: Model,
  yTop: number,
  yBot: number,
  z: number,
  w: number,
  pal: Palette,
  battenStep = 0.28,
) {
  const h = yTop - yBot;
  const cy = (yTop + yBot) * 0.5;
  m.box(0, cy, z, w, h, 0.055, pal.panel);
  // Top & bottom trim rails.
  m.box(0, yTop - 0.03, z + 0.018, w + 0.02, 0.055, 0.032, pal.trim);
  m.box(0, yBot + 0.03, z + 0.018, w + 0.02, 0.055, 0.032, pal.frameDark);
  // Crisp vertical battens catching oblique daylight.
  const count = Math.max(3, Math.floor(w / battenStep));
  for (let i = 1; i < count; i++) {
    const bx = -w * 0.5 + (i / count) * w;
    m.box(bx, cy, z + 0.024, 0.032, h - 0.08, 0.022, i % 2 === 0 ? pal.panelAlt : pal.frameDark);
  }
}

// Slatted back wall or solid paneled back wall.
function addBackWall(
  m: Model,
  yTop: number,
  yBot: number,
  z: number,
  w: number,
  pal: Palette,
  slatted: boolean,
) {
  const h = yTop - yBot;
  const cy = (yTop + yBot) * 0.5;
  if (slatted) {
    // Horizontal rustic cedar slats with daylight gaps.
    const slats = Math.max(4, Math.min(7, Math.round(h / 0.21)));
    const step = h / slats;
    for (let i = 0; i < slats; i++) {
      const sy = yBot + (i + 0.5) * step;
      m.box(0, sy, z, w, step * 0.66, 0.036, i % 2 === 0 ? pal.panel : pal.panelAlt);
    }
  } else {
    m.box(0, cy, z, w, h, 0.052, pal.panel);
    m.box(0, cy, z + 0.022, w - 0.14, h - 0.14, 0.018, pal.panelAlt);
  }
}

// 1. Classic Front-Gable Roadside Kiosk (ridge along Z, triangular truss facing road).
function buildGableFront(m: Model, pal: Palette, roof: RoofStyle, rng: Rng): Layout {
  const w = rng.range(1.72, 2.26);
  const d = rng.range(1.04, 1.32);
  const eaveY = rng.range(1.94, 2.12);
  const rise = rng.range(0.56, 0.72);
  const counterY = rng.range(0.84, 0.92);
  const zBack = -d * 0.5 - 0.04;
  const zFront = d * 0.5 - 0.04;
  const zMid = (zBack + zFront) * 0.5;
  const postX = w * 0.5 - 0.06;
  const roundPosts = rng.chance(0.35);

  // Corner posts extending to -0.65 for roadside slopes.
  for (const sx of [-1, 1]) {
    leg(m, sx * postX, zBack, eaveY, 0.095, pal.frame, roundPosts);
    leg(m, sx * postX, zFront, eaveY, 0.095, pal.frame, roundPosts);
    // Side tie beams & half-height side wainscoting.
    m.box(sx * postX, eaveY - 0.04, zMid, 0.075, 0.085, d, pal.frame);
    m.box(sx * postX, counterY * 0.52, zMid, 0.048, counterY - 0.08, d - 0.08, pal.panel);
    m.box(sx * postX, 0.06, zMid, 0.07, 0.075, d, pal.frameDark);
    kneeBrace(m, sx * (postX - 0.14), eaveY - 0.18, zFront, 0.34, 0.055, pal.frameDark, 'x', sx === 1 ? -1 : 1);
  }

  // Front & rear header tie-beams.
  m.box(0, eaveY - 0.04, zFront, w + 0.06, 0.09, 0.085, pal.frame);
  m.box(0, eaveY - 0.04, zBack, w + 0.06, 0.09, 0.085, pal.frame);

  // Front apron, back wall & timber counter.
  addBoardApron(m, counterY - 0.03, 0.06, zFront - 0.02, w - 0.12, pal);
  addBackWall(m, eaveY - 0.06, 0.08, zBack + 0.02, w - 0.12, pal, rng.chance(0.35));

  // Counter top overhanging slightly toward the road (+Z) with front bullnose trim.
  const counterD = Math.min(0.68, d * 0.58);
  const counterZ = zFront - counterD * 0.38;
  m.box(0, counterY, counterZ, w + 0.08, 0.065, counterD, pal.counter);
  m.box(0, counterY - 0.01, counterZ + counterD * 0.5 + 0.01, w + 0.1, 0.042, 0.028, pal.trim);

  // Upper back display shelf.
  const shelfY = counterY + 0.54;
  const shelfD = 0.28;
  const shelfZ = zBack + shelfD * 0.5 + 0.06;
  m.box(0, shelfY, shelfZ, w - 0.16, 0.045, shelfD, pal.counter);
  for (const sx of [-1, 1]) m.box(sx * (w * 0.34), shelfY - 0.08, shelfZ - 0.04, 0.04, 0.14, 0.18, pal.frameDark);

  // Open timber king-post truss or stepped clapboard gable pediment.
  const enclosedGable = rng.chance(0.5);
  if (enclosedGable) {
    for (let i = 0; i < 3; i++) {
      const f = (i + 0.5) / 3.4;
      const gw = (w - 0.12) * (1 - f * 1.05);
      if (gw > 0.18) m.box(0, eaveY + f * rise, zFront - 0.01, gw, rise * 0.28, 0.042, i % 2 === 0 ? pal.panel : pal.panelAlt);
    }
  } else {
    // Classic exposed king post & collar tie in the front gable.
    m.box(0, eaveY + rise * 0.45, zFront, 0.07, rise * 0.88, 0.065, pal.frame);
    m.box(0, eaveY + rise * 0.38, zFront, w * 0.56, 0.058, 0.055, pal.frameDark);
  }
  // Rear gable infill (3 stepped cedar planks).
  for (let i = 0; i < 3; i++) {
    const f = (i + 0.5) / 3.4;
    const gw = (w - 0.12) * (1 - f * 1.05);
    if (gw > 0.18) m.box(0, eaveY + f * rise, zBack + 0.01, gw, rise * 0.28, 0.042, pal.panelAlt);
  }

  // Pitched front-gable roof with generous front overhang toward the road.
  const roofHalfW = Math.min(1.42, w * 0.5 + 0.24);
  const roofD = Math.min(1.78, d + 0.48);
  const roofZMid = zMid + 0.08; // overhang biased toward road (+Z)
  const yRidge = eaveY + rise;
  const yEave = eaveY - (roofHalfW - w * 0.5) * (rise / (w * 0.5));
  addXSlopeRoof(m, roofD, roofZMid, 0, yRidge, roofHalfW, yEave, roof, pal.frameDark, 5);
  addXSlopeRoof(m, roofD, roofZMid, 0, yRidge, -roofHalfW, yEave, roof, pal.frameDark, 5);
  m.box(0, yRidge + 0.045, roofZMid, 0.11, 0.075, roofD + 0.04, roof.ridge);

  const honourSide = rng.chance(0.5) ? 1 : -1;
  return {
    counterX: 0,
    counterY: counterY + 0.034,
    counterZ,
    counterW: w - 0.22,
    counterD: counterD - 0.06,
    shelfY: shelfY + 0.024,
    shelfZ,
    shelfW: w - 0.24,
    shelfD: shelfD - 0.04,
    lowShelfY: null,
    lowShelfZ: zMid,
    lowShelfW: w - 0.3,
    lowShelfD: 0.3,
    frontZ: zFront,
    eaveY,
    postX,
    honourX: honourSide * (postX - 0.04),
    honourY: counterY + 0.32,
    honourZ: zFront + 0.09,
    signY: eaveY - 0.03,
    signZ: zFront + 0.075,
    signW: Math.min(1.45, w * 0.68),
    sideBench: null,
  };
}

// 2. Side-Gable Roadside Shed (ridge along X, broad roof facing the road).
function buildGableSide(m: Model, pal: Palette, roof: RoofStyle, rng: Rng): Layout {
  const w = rng.range(1.92, 2.48);
  const d = rng.range(1.06, 1.34);
  const eaveY = rng.range(1.92, 2.08);
  const rise = rng.range(0.46, 0.62);
  const counterY = rng.range(0.84, 0.92);
  const zBack = -d * 0.5 - 0.04;
  const zFront = d * 0.5 - 0.04;
  const zMid = (zBack + zFront) * 0.5;
  const postX = w * 0.5 - 0.06;

  // Four corner posts + optional center back post extending to -0.65.
  for (const sx of [-1, 1]) {
    leg(m, sx * postX, zBack, eaveY, 0.095, pal.frame);
    leg(m, sx * postX, zFront, eaveY, 0.095, pal.frame);
    m.box(sx * postX, eaveY - 0.04, zMid, 0.075, 0.085, d, pal.frame);
    m.box(sx * postX, counterY * 0.52, zMid, 0.05, counterY - 0.06, d - 0.08, pal.panel);
    // Open side window framing above counter on each end wall.
    m.box(sx * postX, counterY + 0.45, zMid, 0.042, 0.05, d - 0.12, pal.trim);
    kneeBrace(m, sx * (postX - 0.14), eaveY - 0.18, zFront, 0.34, 0.055, pal.frameDark, 'x', sx === 1 ? -1 : 1);
    // Side gable infill planks under ridge.
    for (let i = 0; i < 2; i++) {
      const f = (i + 0.55) / 2.5;
      const gd = (d - 0.08) * (1 - f * 1.05);
      m.box(sx * postX, eaveY + f * rise, zMid, 0.045, rise * 0.34, gd, pal.panelAlt);
    }
  }
  leg(m, 0, zBack, eaveY, 0.08, pal.frameDark);

  m.box(0, eaveY - 0.04, zFront, w + 0.06, 0.09, 0.085, pal.frame);
  m.box(0, eaveY - 0.04, zBack, w + 0.06, 0.09, 0.085, pal.frame);

  addBoardApron(m, counterY - 0.03, 0.06, zFront - 0.02, w - 0.12, pal);
  addBackWall(m, eaveY - 0.06, 0.08, zBack + 0.02, w - 0.12, pal, rng.chance(0.4));

  // Main counter & recessed lower crate step in front of the apron.
  const counterD = Math.min(0.68, d * 0.56);
  const counterZ = zFront - counterD * 0.36;
  m.box(0, counterY, counterZ, w + 0.06, 0.065, counterD, pal.counter);
  m.box(0, counterY - 0.01, counterZ + counterD * 0.5 + 0.01, w + 0.08, 0.042, 0.028, pal.trim);

  // Low front crate deck tucked under the front eave (grounded legs to -0.65).
  const hasFrontStep = rng.chance(0.65);
  const stepZ = Math.min(0.74, zFront + 0.16);
  const stepW = w * 0.72;
  if (hasFrontStep) {
    m.box(0, 0.16, stepZ, stepW, 0.055, 0.32, pal.counter);
    for (const sx of [-1, 1]) leg(m, sx * (stepW * 0.42), stepZ, 0.15, 0.065, pal.frameDark);
  }

  const shelfY = counterY + 0.54;
  const shelfD = 0.26;
  const shelfZ = zBack + shelfD * 0.5 + 0.06;
  m.box(0, shelfY, shelfZ, w - 0.16, 0.042, shelfD, pal.counter);

  // Symmetric gable roof (ridge along X) with deeper front eave overhang.
  const roofW = Math.min(2.88, w + 0.4);
  const yRidge = eaveY + rise;
  const zRoofFront = Math.min(0.96, zFront + 0.32);
  const zRoofBack = Math.max(-0.96, zBack - 0.22);
  const slopeRatio = rise / (zRoofFront - zMid);
  const yFrontEave = yRidge - (zRoofFront - zMid) * slopeRatio;
  const yBackEave = yRidge - (zMid - zRoofBack) * slopeRatio;

  addZSlopeRoof(m, roofW, zMid, yRidge, zRoofFront, yFrontEave, roof, pal.frameDark, 6);
  addZSlopeRoof(m, roofW, zRoofBack, yBackEave, zMid, yRidge, roof, pal.frameDark, 6);
  m.box(0, yRidge + 0.04, zMid, roofW + 0.04, 0.075, 0.11, roof.ridge);

  const honourSide = rng.chance(0.5) ? 1 : -1;
  return {
    counterX: 0,
    counterY: counterY + 0.034,
    counterZ,
    counterW: w - 0.22,
    counterD: counterD - 0.06,
    shelfY: shelfY + 0.022,
    shelfZ,
    shelfW: w - 0.26,
    shelfD: shelfD - 0.04,
    lowShelfY: hasFrontStep ? 0.19 : null,
    lowShelfZ: stepZ,
    lowShelfW: stepW - 0.1,
    lowShelfD: 0.28,
    frontZ: zFront,
    eaveY,
    postX,
    honourX: honourSide * (postX - 0.04),
    honourY: counterY + 0.34,
    honourZ: zFront + 0.09,
    signY: eaveY - 0.14,
    signZ: zFront + 0.08,
    signW: Math.min(1.65, w * 0.68),
    sideBench: null,
  };
}

// 3. Skillion / Lean-To Roadside Booth (high inviting front eave sloping back).
function buildShed(m: Model, pal: Palette, roof: RoofStyle, rng: Rng): Layout {
  const w = rng.range(1.78, 2.42);
  const d = rng.range(0.98, 1.28);
  const frontY = rng.range(2.22, 2.42);
  const backY = frontY - rng.range(0.32, 0.44);
  const counterY = rng.range(0.84, 0.92);
  const zBack = -d * 0.5 - 0.04;
  const zFront = d * 0.5 - 0.04;
  const zMid = (zBack + zFront) * 0.5;
  const postX = w * 0.5 - 0.06;

  for (const sx of [-1, 1]) {
    leg(m, sx * postX, zFront, frontY, 0.095, pal.frame);
    leg(m, sx * postX, zBack, backY, 0.095, pal.frame);
    // Side walls (stepped top + side horizontal slats).
    m.box(sx * postX, counterY * 0.52, zMid, 0.05, counterY - 0.06, d - 0.08, pal.panel);
    // Slatted upper side wind-screen.
    for (let k = 0; k < 3; k++) {
      m.box(sx * postX, counterY + 0.24 + k * 0.26, zMid, 0.034, 0.14, d - 0.1, k % 2 === 0 ? pal.panelAlt : pal.panel);
    }
    kneeBrace(m, sx * (postX - 0.14), frontY - 0.22, zFront, 0.36, 0.055, pal.frameDark, 'x', sx === 1 ? -1 : 1);
  }

  // Tall front fascia board + rear header.
  m.box(0, frontY - 0.12, zFront + 0.02, w + 0.08, 0.22, 0.06, pal.frame);
  m.box(0, frontY - 0.24, zFront + 0.03, w + 0.12, 0.04, 0.075, pal.trim);
  m.box(0, backY - 0.04, zBack, w + 0.04, 0.085, 0.08, pal.frameDark);

  addBoardApron(m, counterY - 0.03, 0.06, zFront - 0.02, w - 0.12, pal);
  addBackWall(m, backY - 0.04, 0.08, zBack + 0.02, w - 0.12, pal, rng.chance(0.45));

  // Projecting plank counter with timber corbels underneath.
  const counterD = Math.min(0.68, d * 0.6);
  const counterZ = zFront - counterD * 0.32;
  m.box(0, counterY, counterZ, w + 0.1, 0.068, counterD, pal.counter);
  for (const cx of [-w * 0.32, w * 0.32]) {
    kneeBrace(m, cx, counterY - 0.14, zFront + 0.06, 0.24, 0.048, pal.frameDark, 'z', -1);
  }

  const shelfY = counterY + 0.56;
  const shelfD = 0.28;
  const shelfZ = zBack + shelfD * 0.5 + 0.06;
  m.box(0, shelfY, shelfZ, w - 0.16, 0.045, shelfD, pal.counter);

  // Single skillion roof sloping cleanly from front (+Z) down to back (-Z).
  const roofW = Math.min(2.88, w + 0.42);
  const zRoofFront = Math.min(0.95, zFront + 0.34);
  const zRoofBack = Math.max(-0.95, zBack - 0.22);
  const slope = (frontY - backY) / d;
  const yRoofFront = frontY + (zRoofFront - zFront) * slope + 0.04;
  const yRoofBack = backY - (zBack - zRoofBack) * slope + 0.04;

  addZSlopeRoof(m, roofW, zRoofBack, yRoofBack, zRoofFront, yRoofFront, roof, pal.frameDark, 6);
  // Crisp front drip flashing along high edge.
  m.box(0, yRoofFront + 0.01, zRoofFront + 0.01, roofW + 0.04, 0.06, 0.04, roof.ridge);

  const honourSide = rng.chance(0.5) ? 1 : -1;
  return {
    counterX: 0,
    counterY: counterY + 0.036,
    counterZ,
    counterW: w - 0.22,
    counterD: counterD - 0.06,
    shelfY: shelfY + 0.024,
    shelfZ,
    shelfW: w - 0.24,
    shelfD: shelfD - 0.04,
    lowShelfY: null,
    lowShelfZ: zMid,
    lowShelfW: w - 0.3,
    lowShelfD: 0.3,
    frontZ: zFront,
    eaveY: frontY - 0.22,
    postX,
    honourX: honourSide * (postX - 0.03),
    honourY: counterY + 0.34,
    honourZ: zFront + 0.1,
    signY: frontY - 0.12,
    signZ: zFront + 0.065,
    signW: Math.min(1.65, w * 0.72),
    sideBench: null,
  };
}

// 4. Compact Farmgate Cupboard / Hutch (classic Salt Spring driveway egg/bread cabinet).
function buildCupboard(m: Model, pal: Palette, roof: RoofStyle, rng: Rng): Layout {
  const w = rng.range(1.22, 1.62);
  const d = rng.range(0.76, 0.96);
  const eaveY = rng.range(1.88, 2.04);
  const rise = rng.range(0.46, 0.6);
  const counterY = rng.range(0.86, 0.94);
  const zBack = -d * 0.5 - 0.12;
  const zFront = d * 0.5 - 0.12;
  const zMid = (zBack + zFront) * 0.5;
  const postX = w * 0.5 - 0.05;

  // Grounded legs under cabinet corners extending to -0.65.
  for (const sx of [-1, 1]) {
    leg(m, sx * postX, zBack, eaveY, 0.088, pal.frame);
    leg(m, sx * postX, zFront, eaveY, 0.088, pal.frame);
    // Enclosed cabinet side walls with recessed shadow panel.
    m.box(sx * postX, (eaveY + 0.14) * 0.5, zMid, 0.055, eaveY - 0.14, d - 0.04, pal.panel);
    m.box(sx * (postX + 0.015), counterY + 0.45, zMid, 0.035, 0.72, d - 0.22, pal.panelAlt);
    // Angled open wooden cabinet doors acting as welcoming side wings!
    const doorW = Math.min(0.36, w * 0.28);
    const doorYaw = sx * rng.range(0.42, 0.58);
    const doorCx = sx * (postX + Math.sin(Math.abs(doorYaw)) * doorW * 0.45);
    const doorCz = zFront + Math.cos(Math.abs(doorYaw)) * doorW * 0.45 + 0.03;
    const doorH = eaveY - counterY - 0.12;
    const doorCy = counterY + doorH * 0.5 + 0.04;
    m.box(doorCx, doorCy, doorCz, 0.042, doorH, doorW, pal.trim, doorYaw);
    m.box(doorCx, doorCy, doorCz, 0.052, doorH - 0.14, doorW - 0.12, sx === 1 ? CHALK : pal.panelAlt, doorYaw);
  }

  // Cabinet base apron, back wall & deep counter shelf.
  addBoardApron(m, counterY - 0.03, 0.14, zFront - 0.02, w - 0.1, pal, 0.24);
  m.box(0, 0.1, zMid, w - 0.06, 0.08, d - 0.04, pal.frameDark);
  addBackWall(m, eaveY - 0.04, 0.14, zBack + 0.02, w - 0.08, pal, false);
  m.box(0, eaveY - 0.04, zFront, w + 0.04, 0.085, 0.08, pal.frame);

  // Main counter projecting slightly forward + interior middle shelf.
  const counterD = d + 0.16;
  const counterZ = zMid + 0.08;
  m.box(0, counterY, counterZ, w + 0.06, 0.06, counterD, pal.counter);

  const shelfY = counterY + 0.48;
  const shelfD = Math.max(0.32, d * 0.56);
  const shelfZ = zBack + shelfD * 0.5 + 0.05;
  m.box(0, shelfY, shelfZ, w - 0.12, 0.042, shelfD, pal.counter);

  // Steep sheltering gable roof with deep customer rain hood (+Z).
  const roofHalfW = Math.min(1.18, w * 0.5 + 0.28);
  const roofD = Math.min(1.68, d + 0.68);
  const roofZMid = zMid + 0.18;
  const yRidge = eaveY + rise;
  const yEave = eaveY - (roofHalfW - w * 0.5) * (rise / (w * 0.5));
  addXSlopeRoof(m, roofD, roofZMid, 0, yRidge, roofHalfW, yEave, roof, pal.frameDark, 4);
  addXSlopeRoof(m, roofD, roofZMid, 0, yRidge, -roofHalfW, yEave, roof, pal.frameDark, 4);
  m.box(0, yRidge + 0.045, roofZMid, 0.1, 0.072, roofD + 0.04, roof.ridge);
  // Gable pediment planks.
  for (let i = 0; i < 2; i++) {
    const f = (i + 0.5) / 2.5;
    m.box(0, eaveY + f * rise, zFront, (w - 0.08) * (1 - f * 1.1), rise * 0.34, 0.045, pal.panel);
  }
  // Angled roof-hood brackets supporting the front rain overhang.
  for (const sx of [-1, 1]) {
    kneeBrace(m, sx * postX, eaveY - 0.16, zFront + 0.15, 0.38, 0.05, pal.frameDark, 'z', -1);
  }

  // Compact roadside signpost tucked cleanly beside the cupboard within 3m width.
  const signSide = rng.chance(0.5) ? 1 : -1;
  const honourSide = -signSide;
  const postSignX = signSide * Math.min(1.24, w * 0.5 + 0.42);
  addRoadsidePostSign(m, postSignX, zFront + 0.16, 1.38, pal.frame, pal.signBg, pal.accent, -signSide * 0.22);

  return {
    counterX: 0,
    counterY: counterY + 0.032,
    counterZ: zMid + 0.05,
    counterW: w - 0.18,
    counterD: d - 0.08,
    shelfY: shelfY + 0.022,
    shelfZ,
    shelfW: w - 0.18,
    shelfD: shelfD - 0.04,
    lowShelfY: null,
    lowShelfZ: zMid,
    lowShelfW: w - 0.2,
    lowShelfD: 0.3,
    frontZ: zFront,
    eaveY,
    postX,
    honourX: honourSide * (postX + 0.06),
    honourY: counterY - 0.16,
    honourZ: zFront + 0.08,
    signY: eaveY + 0.14,
    signZ: zFront + 0.065,
    signW: Math.min(1.2, w * 0.74),
    sideBench: null,
  };
}

// 5. Covered Market Cart / Trestle Table with Striped Canvas Canopy.
function buildCart(m: Model, pal: Palette, _roof: RoofStyle, rng: Rng): Layout {
  const awning = rng.pick(CANVAS_AWNINGS);
  const w = rng.range(1.82, 2.34);
  const d = rng.range(0.92, 1.18);
  const eaveY = rng.range(1.98, 2.14);
  const rise = rng.range(0.36, 0.48);
  const counterY = rng.range(0.82, 0.9);
  const zBack = -d * 0.5;
  const zFront = d * 0.5;
  const zMid = 0;
  const postX = w * 0.5 - 0.07;

  // Four sturdy timber corner posts extending down to -0.65 (slope-safe).
  for (const sx of [-1, 1]) {
    leg(m, sx * postX, zBack, eaveY, 0.08, pal.frame);
    leg(m, sx * postX, zFront, eaveY, 0.08, pal.frame);
    // Side crossbars & push-cart handle rails on one end.
    m.box(sx * postX, counterY - 0.08, zMid, 0.065, 0.07, d, pal.frameDark);
    m.box(sx * postX, 0.24, zMid, 0.065, 0.065, d, pal.frameDark);
    m.box(sx * postX, eaveY - 0.03, zMid, 0.06, 0.065, d, pal.frame);
  }
  // Longitudinal rails & lower slatted deck for extra buckets/crates.
  m.box(0, counterY - 0.08, zFront, w, 0.09, 0.065, pal.frame);
  m.box(0, counterY - 0.08, zBack, w, 0.09, 0.065, pal.frame);
  m.box(0, 0.24, zMid, w - 0.14, 0.045, d - 0.14, pal.counter);

  // Wooden cart wheels mounted symmetrically on left & right sides (staying inside 3m).
  const wheelR = 0.34;
  for (const sx of [-1, 1]) {
    const wx = sx * (w * 0.5 + 0.04);
    const wy = wheelR;
    // Crossed wooden spokes + iron hub.
    for (let k = 0; k < 3; k++) {
      m.box(wx, wy, zMid, 0.04, wheelR * 1.9, 0.044, pal.frameDark, 0, (k * Math.PI) / 3);
    }
    m.box(wx, wy, zMid, 0.075, 0.13, 0.13, IRON);
    // Octagonal wooden rim tangent segments.
    const rimR = wheelR - 0.025;
    const segLen = rimR * 0.85;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      m.box(wx, wy + Math.sin(a) * rimR, zMid + Math.cos(a) * rimR, 0.05, 0.048, segLen, pal.frame, 0, Math.PI / 2 - a);
    }
  }

  // Planked display table with raised wooden rim lip around the edge.
  m.box(0, counterY, zMid, w + 0.06, 0.06, d + 0.08, pal.counter);
  m.box(0, counterY + 0.045, zFront + 0.03, w + 0.08, 0.048, 0.032, pal.trim);
  m.box(0, counterY + 0.045, zBack - 0.03, w + 0.08, 0.048, 0.032, pal.trim);

  // Pitched striped canvas awning (ridge along X) + festive scalloped front valance.
  const roofW = Math.min(2.82, w + 0.38);
  const zRoofFront = Math.min(0.92, zFront + 0.28);
  const zRoofBack = Math.max(-0.92, zBack - 0.24);
  const yRidge = eaveY + rise;
  addZSlopeRoof(m, roofW, zMid, yRidge, zRoofFront, eaveY, awning, pal.frameDark, 5);
  addZSlopeRoof(m, roofW, zRoofBack, eaveY, zMid, yRidge, awning, pal.frameDark, 5);
  m.box(0, yRidge + 0.032, zMid, roofW + 0.04, 0.06, 0.085, awning.ridge);

  // Striped front valance skirt hanging cleanly along the front awning edge.
  const stripes = Math.max(5, Math.min(9, Math.round(roofW / 0.32) | 1));
  const sw = roofW / stripes;
  for (let i = 0; i < stripes; i++) {
    const sx = -roofW * 0.5 + (i + 0.5) * sw;
    m.box(sx, eaveY - 0.09, zRoofFront - 0.01, sw - 0.012, 0.16, 0.028, i % 2 === 0 ? awning.main : awning.canvasStripe!);
  }

  const honourSide = rng.chance(0.5) ? 1 : -1;
  return {
    counterX: 0,
    counterY: counterY + 0.032,
    counterZ: zMid,
    counterW: w - 0.18,
    counterD: d - 0.1,
    shelfY: null,
    shelfZ: zBack + 0.18,
    shelfW: w - 0.24,
    shelfD: 0.24,
    lowShelfY: 0.27,
    lowShelfZ: zMid + 0.08,
    lowShelfW: w - 0.28,
    lowShelfD: d - 0.22,
    frontZ: zFront,
    eaveY: eaveY - 0.18,
    postX,
    honourX: honourSide * (postX - 0.03),
    honourY: counterY + 0.28,
    honourZ: zFront + 0.08,
    signY: counterY - 0.32,
    signZ: zFront + 0.045,
    signW: Math.min(1.4, w * 0.62),
    sideBench: null,
  };
}

// 6. Asymmetric Saltbox Country Stand (sheltered porch + side flower/crate bench).
function buildSaltbox(m: Model, pal: Palette, roof: RoofStyle, rng: Rng): Layout {
  const mainW = rng.range(1.68, 1.98);
  const benchW = rng.range(0.54, 0.66);
  const benchSide = rng.chance(0.5) ? 1 : -1;
  const totalW = mainW + benchW;
  const mainOffset = -benchSide * (benchW * 0.5);
  const benchX = benchSide * (mainW * 0.5);
  const d = rng.range(1.12, 1.36);
  const frontY = rng.range(1.98, 2.12);
  const backY = rng.range(1.68, 1.82);
  const yRidge = frontY + rng.range(0.44, 0.56);
  const counterY = rng.range(0.86, 0.92);
  const zBack = -d * 0.5 - 0.04;
  const zFront = d * 0.5 - 0.04;
  const zMid = (zBack + zFront) * 0.5;
  const zRidge = zMid + 0.18;

  const leftX = -totalW * 0.5 + 0.06;
  const rightX = totalW * 0.5 - 0.06;
  const splitX = mainOffset + benchSide * (mainW * 0.5 - 0.06);

  // Grounded vertical posts to -0.65.
  for (const px of [leftX, rightX]) {
    leg(m, px, zFront, frontY, 0.095, pal.frame);
    leg(m, px, zBack, backY, 0.095, pal.frame);
    m.box(px, counterY * 0.5, zMid, 0.048, counterY - 0.08, d - 0.08, pal.panel);
  }
  leg(m, splitX, zFront, counterY, 0.08, pal.frameDark);
  leg(m, splitX, zBack, backY, 0.08, pal.frameDark);

  // Header beams & knee braces.
  m.box(0, frontY - 0.04, zFront, totalW + 0.06, 0.09, 0.085, pal.frame);
  m.box(0, backY - 0.04, zBack, totalW + 0.06, 0.085, 0.08, pal.frameDark);
  kneeBrace(m, leftX + 0.14, frontY - 0.18, zFront, 0.34, 0.052, pal.frameDark, 'x', 1);
  kneeBrace(m, rightX - 0.14, frontY - 0.18, zFront, 0.34, 0.052, pal.frameDark, 'x', -1);

  // Main bay apron & solid back wall.
  m.box(mainOffset, (counterY + 0.06) * 0.5, zFront - 0.02, mainW - 0.1, counterY - 0.08, 0.052, pal.panel);
  m.box(mainOffset, counterY - 0.04, zFront + 0.005, mainW - 0.06, 0.05, 0.032, pal.trim);
  for (let i = -2; i <= 2; i++) {
    m.box(mainOffset + i * (mainW * 0.19), (counterY + 0.06) * 0.5, zFront + 0.015, 0.03, counterY - 0.14, 0.02, pal.frameDark);
  }
  addBackWall(m, backY - 0.04, 0.08, zBack + 0.02, totalW - 0.12, pal, false);

  // Main counter in the primary bay + stepped lower side bench in the side bay.
  const counterD = Math.min(0.68, d * 0.56);
  const counterZ = zFront - counterD * 0.36;
  m.box(mainOffset, counterY, counterZ, mainW + 0.04, 0.065, counterD, pal.counter);

  const benchY = 0.44;
  m.box(benchX, benchY, zMid + 0.08, benchW - 0.06, 0.055, d * 0.66, pal.counter);
  m.box(benchX, 0.16, zMid + 0.08, benchW - 0.1, 0.045, d * 0.6, pal.frameDark);

  // Upper shelf across the full back wall.
  const shelfY = counterY + 0.48;
  const shelfD = 0.28;
  const shelfZ = zBack + shelfD * 0.5 + 0.06;
  m.box(0, shelfY, shelfZ, totalW - 0.16, 0.042, shelfD, pal.counter);

  // Asymmetric saltbox roof (shorter front porch slope, long sweeping back slope).
  const roofW = Math.min(2.92, totalW + 0.34);
  const zRoofFront = Math.min(0.96, zFront + 0.3);
  const zRoofBack = Math.max(-0.96, zBack - 0.22);
  const yFrontEave = frontY - 0.08;
  const yBackEave = backY - 0.1;

  addZSlopeRoof(m, roofW, zRidge, yRidge, zRoofFront, yFrontEave, roof, pal.frameDark, 7);
  addZSlopeRoof(m, roofW, zRoofBack, yBackEave, zRidge, yRidge, roof, pal.frameDark, 7);
  m.box(0, yRidge + 0.04, zRidge, roofW + 0.04, 0.075, 0.11, roof.ridge);

  // Cozy little warm lantern under the porch beam.
  m.post(mainOffset, frontY - 0.14, zFront + 0.06, 0.14, 0.045, IRON);
  m.light(mainOffset, frontY - 0.21, zFront + 0.06, 0.085, 0.1, 0.085, '#ffe29f');

  return {
    counterX: mainOffset,
    counterY: counterY + 0.034,
    counterZ,
    counterW: mainW - 0.18,
    counterD: counterD - 0.06,
    shelfY: shelfY + 0.022,
    shelfZ,
    shelfW: totalW - 0.24,
    shelfD: shelfD - 0.04,
    lowShelfY: null,
    lowShelfZ: zMid,
    lowShelfW: mainW - 0.2,
    lowShelfD: 0.3,
    frontZ: zFront,
    eaveY: frontY,
    postX: totalW * 0.5 - 0.06,
    honourX: splitX,
    honourY: counterY + 0.32,
    honourZ: zFront + 0.08,
    signY: frontY - 0.17,
    signZ: zFront + 0.075,
    signW: Math.min(1.65, totalW * 0.62),
    sideBench: { x: benchX, y: benchY + 0.03, z: zMid + 0.08, w: benchW - 0.12, d: d * 0.56 },
  };
}

// Honour cash box (iconic Salt Spring self-serve lockbox with rain hood, slot, padlock & card).
function addHonourBox(m: Model, x: number, y: number, z: number, color: string) {
  m.box(x, y, z, 0.17, 0.23, 0.13, color);
  // Sloped rain hood overhanging slightly toward +Z.
  m.box(x, y + 0.125, z + 0.012, 0.2, 0.026, 0.165, IRON, 0, 0.22);
  // Dark coin/bill deposit slot near top front.
  m.box(x, y + 0.075, z + 0.068, 0.095, 0.018, 0.012, '#171c1f');
  // Brass hasp & miniature padlock.
  m.box(x, y - 0.055, z + 0.072, 0.036, 0.05, 0.022, BRASS);
  // Crisp white/cream hand-lettered "HONOUR BOX" note card above/beside.
  m.box(x, y + 0.015, z + 0.068, 0.12, 0.058, 0.008, CREAM);
}

// Framed header signboard with painted accent stripe (pure batched primitives).
function addHeaderSign(
  m: Model,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  frameColor: string,
  bgColor: string,
  inkColor: string,
  accentColor: string,
) {
  m.box(x, y, z, w + 0.08, h + 0.07, 0.048, frameColor);
  m.box(x, y, z + 0.018, w, h, 0.026, bgColor);
  // Stylized painted title bar & subtitle accent so it reads as lettering from the road.
  m.box(x, y + h * 0.1, z + 0.034, w * 0.72, h * 0.22, 0.01, inkColor);
  m.box(x, y - h * 0.2, z + 0.034, w * 0.44, h * 0.13, 0.01, accentColor);
}

// Compact roadside wooden T-post sign with mounted farmgate plaque (leg extends down to -0.65).
function addRoadsidePostSign(
  m: Model,
  x: number,
  z: number,
  topY: number,
  wood: string,
  boardColor: string,
  accentColor: string,
  yaw: number,
) {
  leg(m, x, z, topY, 0.072, wood);
  m.box(x, topY - 0.03, z, 0.38, 0.052, 0.058, wood, yaw);
  // Centered painted plaque mounted under the timber cross-cap.
  m.box(x, topY - 0.22, z, 0.34, 0.24, 0.034, boardColor, yaw);
  m.box(x, topY - 0.2, z, 0.24, 0.058, 0.042, CREAM, yaw);
  m.box(x, topY - 0.28, z, 0.16, 0.034, 0.042, accentColor, yaw);
}

// Festive little fabric bunting flags under the front beam.
function addBunting(m: Model, y: number, z: number, span: number, colors: readonly string[]) {
  const count = 5;
  m.box(0, y, z, span, 0.014, 0.014, IRON);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count - 0.5;
    const fx = t * span * 0.92;
    const sag = (0.25 - t * t) * 0.18;
    m.box(fx, y - 0.055 - sag, z + 0.008, 0.095, 0.095, 0.012, colors[i % colors.length], 0, 0, Math.PI * 0.25);
  }
}

// Slatted wooden produce/display crate (optional forward tilt so road viewers see inside).
function addCrate(
  m: Model,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  pitch: number,
  wood = CRATE_WOOD,
) {
  const cy = y + h * 0.5;
  m.box(x, cy, z, w, h, d, wood, 0, pitch);
  m.box(x, cy + h * 0.18, z + d * 0.02, w - 0.05, h * 0.72, d - 0.05, CRATE_DARK, 0, pitch);
}

// Flower bucket overflowing with leafy shrub greenery and vivid blooms.
function addFlowerBucket(
  m: Model,
  x: number,
  y: number,
  z: number,
  bucketH: number,
  bucketR: number,
  pailColor: string,
  bloomColors: readonly string[],
  rng: Rng,
) {
  m.post(x, y + bucketH * 0.5, z, bucketR * 2, bucketH, pailColor);
  m.post(x, y + bucketH - 0.018, z, bucketR * 2.12, 0.028, TIN_DARK);
  const topY = y + bucketH;
  m.shrub(x, topY + 0.09, z, bucketR * 2.7, 0.24, bucketR * 2.7, rng.chance(0.5) ? '#3f6a36' : '#507a3d', rng.range(0, 6.28));
  const blooms = 3;
  for (let i = 0; i < blooms; i++) {
    const a = i * 2.1 + rng.range(0, 1.2);
    const r = bucketR * 0.65;
    m.flower(
      x + Math.cos(a) * r,
      topY + 0.18 + (i % 2) * 0.06,
      z + Math.sin(a) * r,
      0.16,
      0.15,
      0.16,
      bloomColors[i % bloomColors.length],
      a,
    );
  }
}

// Glass preserve / honey jar with golden lid.
function addJar(m: Model, x: number, y: number, z: number, h: number, r: number, fillColor: string) {
  m.post(x, y + h * 0.45, z, r * 2, h * 0.86, fillColor);
  m.post(x, y + h * 0.94, z, r * 1.72, h * 0.14, BRASS);
}

// --- KIND-SPECIFIC GOODS DISPLAYS ---

function stockEggs(m: Model, L: Layout, rng: Rng) {
  const y = L.counterY;
  const ox = L.counterX;
  const cx = ox - L.counterW * 0.27;
  const coolerColor = rng.pick(['#dce4e8', '#89adc2', '#d7caa8', '#7fa18c']);

  // Insulated roadside egg cooler chest on one side of counter.
  const cw = Math.min(0.44, L.counterW * 0.34);
  const cd = Math.min(0.32, L.counterD * 0.76);
  const ch = 0.28;
  m.box(cx, y + ch * 0.5, L.counterZ - 0.02, cw, ch, cd, coolerColor);
  m.box(cx, y + ch + 0.018, L.counterZ - 0.02, cw + 0.03, 0.042, cd + 0.03, CREAM);
  m.box(cx, y + ch * 0.65, L.counterZ - 0.02 + cd * 0.51, 0.08, 0.04, 0.018, IRON);

  // Neat stacks of farm egg cartons (pulp, sage, cream) + one open carton revealing speckled eggs!
  const cartonColors = ['#c9bfae', '#b9a9be', '#9fb19b', '#e2d7b6'];
  const zoneLeft = cx + cw * 0.5 + 0.14;
  const zoneRight = ox + L.counterW * 0.44;
  const avail = Math.max(0.24, zoneRight - zoneLeft);
  const count = Math.max(2, Math.min(4, Math.floor(avail / 0.24) + 1));
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const ex = zoneLeft + t * avail;
    const ez = L.counterZ + (i % 2 === 0 ? 0.03 : -0.04);
    const col = cartonColors[(i + rng.int(4)) % cartonColors.length];
    if (i === 0) {
      // Open egg carton tilted slightly toward road showing 6 heritage eggs!
      m.box(ex, y + 0.025, ez, 0.22, 0.042, 0.14, '#c7bda9', 0, 0.16);
      m.box(ex, y + 0.085, ez - 0.068, 0.22, 0.11, 0.02, '#d4cab6', 0, -0.25);
      for (let e = 0; e < 6; e++) {
        const colIdx = e % 3;
        const rowIdx = Math.floor(e / 3);
        m.rock(
          ex + (colIdx - 1) * 0.058,
          y + 0.056,
          ez - 0.024 + rowIdx * 0.052,
          0.048,
          0.062,
          0.046,
          EGG_TONES[(e + rng.int(5)) % EGG_TONES.length],
        );
      }
    } else {
      // Stacked closed cartons.
      const stack = rng.chance(0.55) ? 2 : 1;
      for (let s = 0; s < stack; s++) {
        m.box(ex, y + 0.032 + s * 0.064, ez, 0.21, 0.058, 0.12, col, rng.range(-0.08, 0.08));
      }
    }
  }

  // Woven gathering basket of eggs + honey jars on the upper shelf (if present).
  if (L.shelfY !== null) {
    const sy = L.shelfY;
    const bx = -L.shelfW * 0.24;
    m.post(bx, sy + 0.065, L.shelfZ, 0.24, 0.13, '#b58852');
    for (let e = 0; e < 5; e++) {
      const a = e * 1.26;
      m.rock(bx + Math.cos(a) * 0.055, sy + 0.13, L.shelfZ + Math.sin(a) * 0.05, 0.05, 0.062, 0.048, EGG_TONES[e % EGG_TONES.length]);
    }
    for (let j = 0; j < 3; j++) {
      addJar(m, L.shelfW * 0.08 + j * 0.13, sy, L.shelfZ, 0.14, 0.042, j === 1 ? '#d49a34' : '#c07a2c');
    }
  }

  if (L.sideBench) {
    const b = L.sideBench;
    addCrate(m, b.x, b.y, b.z, b.w * 0.85, 0.18, b.d * 0.82, 0.15);
    m.box(b.x, b.y + 0.21, b.z, 0.22, 0.06, 0.12, '#c9bfae');
  }
}

function stockFlowers(m: Model, L: Layout, rng: Rng) {
  const blooms = rng.pick(FLOWER_PALETTES);
  const pails = [TIN, '#345344', TERRA, TIN_DARK, '#597482'];

  // Main counter row of overflowing flower buckets!
  const cols = Math.max(3, Math.min(5, Math.floor(L.counterW / 0.36)));
  for (let i = 0; i < cols; i++) {
    const t = cols === 1 ? 0 : i / (cols - 1) - 0.5;
    const fx = L.counterX + t * (L.counterW - 0.26);
    const fz = L.counterZ + (i % 2 === 0 ? 0.04 : -0.05);
    const bh = rng.range(0.2, 0.27);
    const br = rng.range(0.082, 0.105);
    addFlowerBucket(m, fx, L.counterY, fz, bh, br, pails[i % pails.length], blooms, rng);
  }

  // Lower step or bench gets tall showpiece galvanized pails.
  if (L.lowShelfY !== null) {
    const n = Math.max(2, Math.min(3, Math.floor(L.lowShelfW / 0.48)));
    for (let i = 0; i < n; i++) {
      const fx = ((i + 0.5) / n - 0.5) * L.lowShelfW;
      addFlowerBucket(m, fx, L.lowShelfY, L.lowShelfZ, 0.26, 0.095, TIN, blooms, rng);
    }
  }
  if (L.sideBench) {
    const b = L.sideBench;
    addFlowerBucket(m, b.x, b.y, b.z, 0.28, 0.11, TIN, blooms, rng);
  }

  // Upper shelf gets terracotta herb pots & bud jars.
  if (L.shelfY !== null) {
    const pots = Math.max(3, Math.min(5, Math.floor(L.shelfW / 0.34)));
    for (let i = 0; i < pots; i++) {
      const px = ((i + 0.5) / pots - 0.5) * (L.shelfW - 0.14);
      m.post(px, L.shelfY + 0.065, L.shelfZ, 0.12, 0.13, i % 2 === 0 ? TERRA : '#d4c8b2');
      m.shrub(px, L.shelfY + 0.17, L.shelfZ, 0.2, 0.15, 0.2, '#477239', i * 1.4);
      if (i % 2 === 0) {
        m.flower(px, L.shelfY + 0.24, L.shelfZ, 0.14, 0.13, 0.14, blooms[i % blooms.length], i);
      }
    }
  }
}

function stockProduce(m: Model, L: Layout, rng: Rng) {
  const crates = Math.max(2, Math.min(4, Math.floor(L.counterW / 0.48)));
  const crateW = Math.min(0.46, (L.counterW - 0.1) / crates - 0.05);
  const crateD = Math.min(0.36, L.counterD * 0.85);
  const y = L.counterY;
  const cropOrder = [0, 1, 2, 3];
  const offset = rng.int(4);

  for (let i = 0; i < crates; i++) {
    const cx = L.counterX + ((i + 0.5) / crates - 0.5) * (L.counterW - 0.04);
    const cz = L.counterZ + 0.02;
    const tilt = 0.26;
    addCrate(m, cx, y, cz, crateW, 0.15, crateD, tilt);

    const crop = cropOrder[(i + offset) % 4];
    if (crop === 0) {
      // Crisp orchard apples / heirloom tomatoes.
      const tones = rng.chance(0.5) ? ['#b8372c', '#9e2f26', '#d1a838'] : ['#c9402e', '#b23225', '#d9762f'];
      for (let k = 0; k < 6; k++) {
        const rx = cx + ((k % 3) - 1) * (crateW * 0.26);
        const rz = cz - 0.05 + Math.floor(k / 3) * 0.1;
        m.rock(rx, y + 0.155 - Math.floor(k / 3) * 0.02, rz, 0.095, 0.088, 0.095, tones[k % tones.length]);
      }
    } else if (crop === 1) {
      // Leafy kale, chard & garden greens.
      for (let k = 0; k < 3; k++) {
        m.shrub(
          cx + (k - 1) * (crateW * 0.24),
          y + 0.17,
          cz + (k === 1 ? 0.03 : -0.02),
          0.22,
          0.18,
          0.22,
          k % 2 === 0 ? '#457335' : '#5d8b3e',
          k * 1.9,
        );
      }
    } else if (crop === 2) {
      // Plump Salt Spring squash & pumpkins.
      const squashColors = ['#d47429', '#6d8369', '#d8a53a'];
      for (let k = 0; k < 3; k++) {
        const sx = cx + (k - 1) * (crateW * 0.26);
        m.rock(sx, y + 0.16, cz + (k === 1 ? 0.03 : -0.03), 0.13, 0.11, 0.13, squashColors[k % squashColors.length]);
        m.post(sx, y + 0.22, cz + (k === 1 ? 0.03 : -0.03), 0.024, 0.04, '#4e6338');
      }
    } else {
      // Garlic bulbs, golden pears & purple plums.
      const tones = ['#e6dcc4', '#cfb344', '#7a3450'];
      for (let k = 0; k < 5; k++) {
        const rx = cx + ((k % 3) - 1) * (crateW * 0.25);
        const rz = cz - 0.04 + Math.floor(k / 3) * 0.09;
        m.rock(rx, y + 0.15, rz, 0.09, 0.085, 0.09, tones[(k + i) % tones.length]);
      }
    }
  }

  // Lower step or side bench gets big harvest pumpkins.
  if (L.lowShelfY !== null) {
    for (const sx of [-0.28, 0.02, 0.3]) {
      const px = sx * L.lowShelfW;
      const py = L.lowShelfY;
      m.rock(px, py + 0.12, L.lowShelfZ, 0.24, 0.2, 0.24, sx === 0.02 ? '#6c8266' : '#d27328');
      m.post(px, py + 0.23, L.lowShelfZ, 0.03, 0.05, '#4b5f35');
    }
  }
  if (L.sideBench) {
    const b = L.sideBench;
    m.rock(b.x, b.y + 0.13, b.z, 0.26, 0.22, 0.26, '#d4742a');
    m.post(b.x, b.y + 0.25, b.z, 0.035, 0.055, '#4b5f35');
  }

  // Upper shelf gets orchard preserves, cider & honey jars.
  if (L.shelfY !== null) {
    const jars = Math.max(4, Math.min(6, Math.floor(L.shelfW / 0.24)));
    const fills = ['#c9872e', '#992f35', '#7e3b5c', '#d5a33a', '#4f6e3a'];
    for (let j = 0; j < jars; j++) {
      const jx = ((j + 0.5) / jars - 0.5) * (L.shelfW - 0.18);
      addJar(m, jx, L.shelfY, L.shelfZ, 0.15, 0.044, fills[j % fills.length]);
    }
  }
}

function stockBaking(m: Model, L: Layout, rng: Rng) {
  const y = L.counterY;
  const ox = L.counterX;
  const cloth = rng.pick(['#efe5ce', '#e6d8be', '#dce3df']);

  // Neatly draped linen counter cloth with slight front overhang.
  m.box(ox, y + 0.008, L.counterZ + 0.02, L.counterW * 0.96, 0.016, L.counterD + 0.04, cloth);
  m.box(ox, y - 0.045, L.counterZ + L.counterD * 0.5 + 0.045, L.counterW * 0.96, 0.095, 0.018, cloth);

  // Wood-framed glass bakery display case on the left/center of counter.
  const caseW = Math.min(0.68, L.counterW * 0.48);
  const caseH = 0.34;
  const caseD = Math.min(0.34, L.counterD * 0.78);
  const caseX = ox - L.counterW * 0.22;
  const caseZ = L.counterZ - 0.01;
  m.box(caseX, y + 0.025, caseZ, caseW, 0.03, caseD, '#a67b4f');
  m.box(caseX, y + caseH, caseZ, caseW, 0.028, caseD, '#a67b4f');
  // Four slim timber corner posts of the pastry case.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      m.box(caseX + sx * (caseW * 0.47), y + caseH * 0.5, caseZ + sz * (caseD * 0.46), 0.026, caseH, 0.026, '#7a5436');
    }
  }
  // Subtle angled glass-sheen highlight strip along the upper front of the case.
  m.box(caseX, y + caseH * 0.78, caseZ + caseD * 0.46, caseW - 0.06, 0.035, 0.008, '#b6ced6');
  // Golden flour-dusted sourdough boules inside the pastry case!
  for (const bx of [-caseW * 0.23, caseW * 0.23]) {
    m.rock(caseX + bx, y + 0.1, caseZ, 0.2, 0.13, 0.18, '#b7793d');
    m.rock(caseX + bx, y + 0.145, caseZ, 0.13, 0.04, 0.12, '#eadec4');
  }

  // Pedestal cake/pie stand on the right side of the counter!
  const pieX = ox + L.counterW * 0.28;
  const pieZ = L.counterZ + 0.03;
  m.post(pieX, y + 0.06, pieZ, 0.075, 0.1, CREAM);
  m.post(pieX, y + 0.115, pieZ, 0.28, 0.022, CREAM);
  // Fruit pie with golden crust & berry/apple filling.
  const filling = rng.pick(['#6e2a45', '#9c2f34', '#ad6d33']);
  m.post(pieX, y + 0.148, pieZ, 0.23, 0.048, '#ca934c');
  m.post(pieX, y + 0.168, pieZ, 0.18, 0.018, filling);

  // Small kraft bakery bags tucked beside the stand.
  const bagX = ox + L.counterW * 0.04;
  for (let b = 0; b < 2; b++) {
    m.box(bagX + b * 0.11, y + 0.11, L.counterZ + 0.04, 0.09, 0.2, 0.065, '#cfa875', b === 0 ? 0.08 : -0.1);
    m.box(bagX + b * 0.11, y + 0.215, L.counterZ + 0.04, 0.092, 0.022, 0.068, '#b48a58', b === 0 ? 0.08 : -0.1);
  }

  // Upper shelf: iced loaf cakes, muffins & jam jars.
  if (L.shelfY !== null) {
    const sy = L.shelfY;
    m.box(-L.shelfW * 0.22, sy + 0.055, L.shelfZ, 0.24, 0.1, 0.12, '#a36a36');
    m.box(-L.shelfW * 0.22, sy + 0.105, L.shelfZ, 0.22, 0.024, 0.11, CREAM);
    for (let k = 0; k < 3; k++) {
      m.rock(L.shelfW * 0.06 + k * 0.11, sy + 0.048, L.shelfZ, 0.085, 0.08, 0.085, k % 2 === 0 ? '#c38847' : '#65402b');
    }
    addJar(m, L.shelfW * 0.38, sy, L.shelfZ, 0.13, 0.04, '#9a2f36');
  }
}

function stockCraft(m: Model, L: Layout, rng: Rng) {
  const y = L.counterY;
  const ox = L.counterX;
  const g0 = rng.int(GLAZE_PALETTE.length);

  // Left zone: hand-thrown stoneware pottery cluster (tall vase, pitcher, stacked bowls).
  const potX = ox - L.counterW * 0.28;
  m.post(potX - 0.08, y + 0.12, L.counterZ - 0.03, 0.1, 0.24, GLAZE_PALETTE[g0 % GLAZE_PALETTE.length]);
  m.rock(potX - 0.08, y + 0.09, L.counterZ - 0.03, 0.14, 0.15, 0.14, GLAZE_PALETTE[g0 % GLAZE_PALETTE.length]);
  m.post(potX + 0.11, y + 0.065, L.counterZ + 0.05, 0.11, 0.13, GLAZE_PALETTE[(g0 + 1) % GLAZE_PALETTE.length]);
  m.post(potX + 0.24, y + 0.045, L.counterZ + 0.03, 0.13, 0.07, GLAZE_PALETTE[(g0 + 2) % GLAZE_PALETTE.length]);
  m.post(potX + 0.24, y + 0.095, L.counterZ + 0.03, 0.11, 0.05, GLAZE_PALETTE[(g0 + 3) % GLAZE_PALETTE.length]);

  // Center zone: folded woven Salt Spring wool textiles / dyed yarn stack.
  const texX = ox + L.counterW * 0.05;
  const t0 = rng.int(TEXTILE_PALETTE.length);
  for (let s = 0; s < 3; s++) {
    m.box(
      texX,
      y + 0.03 + s * 0.052,
      L.counterZ + 0.02,
      0.32 - s * 0.03,
      0.046,
      0.22 - s * 0.02,
      TEXTILE_PALETTE[(t0 + s) % TEXTILE_PALETTE.length],
      (s - 1) * 0.06,
    );
  }

  // Right zone: handmade beeswax candles & pastel artisan soap bars on a cedar tray.
  const rightX = ox + L.counterW * 0.34;
  m.box(rightX, y + 0.016, L.counterZ + 0.02, 0.28, 0.026, 0.2, CRATE_WOOD);
  const soaps = ['#d8c0a8', '#8ea689', '#c494a4', '#dfba5c'];
  for (let s = 0; s < 3; s++) {
    m.box(rightX - 0.08 + s * 0.08, y + 0.055, L.counterZ + 0.06, 0.062, 0.052, 0.045, soaps[s % soaps.length]);
  }
  // Golden beeswax tapers behind the soaps.
  for (let c = 0; c < 3; c++) {
    const ch = 0.14 + c * 0.04;
    m.post(rightX - 0.07 + c * 0.07, y + 0.028 + ch * 0.5, L.counterZ - 0.03, 0.032, ch, '#daa437');
  }

  // Upper shelf: leaning walnut/maple cutting boards + mini framed coastal painting + mugs.
  if (L.shelfY !== null) {
    const sy = L.shelfY;
    m.box(-L.shelfW * 0.28, sy + 0.13, L.shelfZ - 0.04, 0.2, 0.26, 0.026, '#623d26', 0.05, -0.14);
    m.box(-L.shelfW * 0.12, sy + 0.11, L.shelfZ - 0.03, 0.16, 0.21, 0.024, '#cfa472', -0.04, -0.14);
    // Tiny framed island landscape print.
    const fx = L.shelfW * 0.12;
    m.box(fx, sy + 0.13, L.shelfZ - 0.04, 0.26, 0.22, 0.028, '#5f432c', 0, -0.16);
    m.box(fx, sy + 0.16, L.shelfZ - 0.024, 0.21, 0.08, 0.01, '#8fb2c4', 0, -0.16);
    m.box(fx, sy + 0.09, L.shelfZ - 0.024, 0.21, 0.075, 0.01, '#4c7048', 0, -0.16);
    // Two glazed ceramic mugs.
    for (let k = 0; k < 2; k++) {
      m.post(L.shelfW * 0.34 + k * 0.11, sy + 0.055, L.shelfZ + 0.02, 0.085, 0.11, GLAZE_PALETTE[(g0 + k + 2) % GLAZE_PALETTE.length]);
    }
  }

  if (L.sideBench) {
    const b = L.sideBench;
    m.post(b.x, b.y + 0.16, b.z, 0.22, 0.32, GLAZE_PALETTE[(g0 + 1) % GLAZE_PALETTE.length]);
    m.rock(b.x, b.y + 0.12, b.z, 0.28, 0.24, 0.28, GLAZE_PALETTE[(g0 + 1) % GLAZE_PALETTE.length]);
  }
}

function stockMixed(m: Model, L: Layout, rng: Rng) {
  const y = L.counterY;
  const ox = L.counterX;
  const blooms = rng.pick(FLOWER_PALETTES);

  // Left: tilted slatted produce crate with orchard apples/squash.
  const leftX = ox - L.counterW * 0.3;
  const cw = Math.min(0.46, L.counterW * 0.34);
  const cd = Math.min(0.34, L.counterD * 0.8);
  addCrate(m, leftX, y, L.counterZ + 0.02, cw, 0.15, cd, 0.26);
  const produceTones = rng.chance(0.5) ? ['#b8372c', '#d2a839', '#c94c2e'] : ['#d4742a', '#6d8369', '#d8a53a'];
  for (let k = 0; k < 4; k++) {
    m.rock(
      leftX + ((k % 2) - 0.5) * (cw * 0.44),
      y + 0.155,
      L.counterZ - 0.02 + Math.floor(k / 2) * 0.1,
      0.11,
      0.1,
      0.11,
      produceTones[k % produceTones.length],
    );
  }

  // Center: stacked egg cartons + fresh sourdough boule OR preserves.
  const midX = ox + L.counterW * 0.02;
  m.box(midX - 0.06, y + 0.032, L.counterZ + 0.04, 0.21, 0.058, 0.12, '#c8beac', 0.05);
  m.box(midX - 0.06, y + 0.092, L.counterZ + 0.04, 0.21, 0.058, 0.12, '#9fb09a', -0.04);
  if (rng.chance(0.5)) {
    m.rock(midX + 0.14, y + 0.075, L.counterZ - 0.02, 0.19, 0.12, 0.17, '#b7793d');
    m.rock(midX + 0.14, y + 0.115, L.counterZ - 0.02, 0.12, 0.036, 0.11, '#eadec4');
  } else {
    addJar(m, midX + 0.11, y, L.counterZ - 0.02, 0.15, 0.044, '#d1932e');
    addJar(m, midX + 0.21, y, L.counterZ + 0.02, 0.14, 0.042, '#992e36');
  }

  // Right: bright galvanized bucket of roadside flowers!
  const rightX = ox + L.counterW * 0.34;
  addFlowerBucket(m, rightX, y, L.counterZ, 0.22, 0.09, TIN, blooms, rng);

  // Upper shelf: honey jars & handmade stoneware mugs.
  if (L.shelfY !== null) {
    const sy = L.shelfY;
    for (let j = 0; j < 3; j++) {
      addJar(m, -L.shelfW * 0.28 + j * 0.13, sy, L.shelfZ, 0.14, 0.042, j % 2 === 0 ? '#cf902e' : '#962f37');
    }
    for (let k = 0; k < 2; k++) {
      m.post(L.shelfW * 0.2 + k * 0.13, sy + 0.06, L.shelfZ, 0.09, 0.12, GLAZE_PALETTE[(k + rng.int(6)) % GLAZE_PALETTE.length]);
    }
  }

  if (L.lowShelfY !== null) {
    addFlowerBucket(m, -L.lowShelfW * 0.28, L.lowShelfY, L.lowShelfZ, 0.24, 0.09, TERRA, blooms, rng);
    m.rock(L.lowShelfW * 0.22, L.lowShelfY + 0.11, L.lowShelfZ, 0.23, 0.19, 0.23, '#d4742a');
  }
  if (L.sideBench) {
    const b = L.sideBench;
    addFlowerBucket(m, b.x, b.y, b.z, 0.26, 0.1, TIN, blooms, rng);
  }
}

/**
 * Build an illustrative Salt Spring Island roadside farmstand in local coordinates.
 * Local +Z faces the road, ground datum is y = 0 with legs extending down to y = -0.65
 * for sloping shoulders, and every stand fits strictly within 3m wide (X) x 2m deep (Z).
 */
export function farmStand(m: Model, standKind: StandKind, seed: number): void {
  const rng = makeRng(seed);
  const pal = rng.pick(PALETTES);
  const roof = rng.pick(ROOFS);
  const silhouette = chooseSilhouette(standKind, rng);

  let layout: Layout;
  switch (silhouette) {
    case 'gableFront':
      layout = buildGableFront(m, pal, roof, rng);
      break;
    case 'gableSide':
      layout = buildGableSide(m, pal, roof, rng);
      break;
    case 'shed':
      layout = buildShed(m, pal, roof, rng);
      break;
    case 'cupboard':
      layout = buildCupboard(m, pal, roof, rng);
      break;
    case 'cart':
      layout = buildCart(m, pal, roof, rng);
      break;
    case 'saltbox':
      layout = buildSaltbox(m, pal, roof, rng);
      break;
  }

  // Self-serve honour cash box (present on every stand).
  addHonourBox(m, layout.honourX, layout.honourY, layout.honourZ, rng.pick(HONOUR_COLORS));

  // Hand-painted wooden signboard with kind-colored accent.
  const kindAccent: Record<StandKind, string> = {
    firewood: '#a36837',
    eggs: '#e3bd64',
    flowers: '#df7894',
    produce: '#c74c34',
    baking: '#d49a52',
    craft: '#7ea196',
    mixed: pal.accent,
  };
  addHeaderSign(
    m,
    0,
    layout.signY,
    layout.signZ,
    layout.signW,
    0.26,
    pal.frameDark,
    pal.signBg,
    pal.signInk,
    kindAccent[standKind],
  );

  // Subtle festive bunting on ~35% of non-cart stands.
  if (silhouette !== 'cart' && rng.chance(0.35)) {
    const flagColors = [pal.accent, CREAM, kindAccent[standKind], '#b8613d'];
    addBunting(m, layout.eaveY - 0.22, layout.frontZ + 0.05, Math.min(2.1, layout.postX * 1.85), flagColors);
  }

  // Stock recognizable goods for the requested stand kind.
  switch (standKind) {
    case 'firewood': {
      const { counterX, counterY, counterZ, counterW } = layout;
      for (const side of [-1, 1]) {
        const x = counterX + side * counterW * 0.22;
        for (let row = 0; row < 3; row++) {
          for (let i = 0; i < 5 - row; i++) {
            const u = x + (i - 2 + row / 2) * 0.102;
            const y = counterY + 0.05 + row * 0.095;
            const depth = rng.range(0.29, 0.37);
            m.box(u, y, counterZ, 0.098, 0.094, depth, rng.pick(['#94603a', '#77452a', '#b78654']));
            m.box(u, y, counterZ + depth / 2, 0.09, 0.085, 0.01, '#e5bd84');
          }
        }
      }
      break;
    }
    case 'eggs':
      stockEggs(m, layout, rng);
      break;
    case 'flowers':
      stockFlowers(m, layout, rng);
      break;
    case 'produce':
      stockProduce(m, layout, rng);
      break;
    case 'baking':
      stockBaking(m, layout, rng);
      break;
    case 'craft':
      stockCraft(m, layout, rng);
      break;
    case 'mixed':
      stockMixed(m, layout, rng);
      break;
  }
}
