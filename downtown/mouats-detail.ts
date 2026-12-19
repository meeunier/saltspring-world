import { pane } from './mouats-glass';
import * as T from 'three';
import { Front, iron, silver, white } from '../waterfront/front';

// Shared Mouat's palette anchored on the existing heritage colours.
export const MOUATS_GREEN = '#154137',
  MOUATS_GREEN_LIT = '#22584b',
  MOUATS_GREEN_SHADE = '#0e3028',
  MOUATS_METAL = '#325e4b',
  MOUATS_METAL_LIT = '#3e6d58',
  MOUATS_METAL_SHADE = '#254b3c',
  MOUATS_YELLOW = '#ffcd37',
  MOUATS_YELLOW_RIB = '#eeb928',
  MOUATS_YELLOW_SHADE = '#c49523',
  MOUATS_BRASS = '#be965a',
  MOUATS_SOFFIT = '#d6cfb9';

const CREAM_BOARDS = ['#f8f4e2', '#f6f2df', '#f3efda', '#eee9d3', '#f5f1de'];
const CREAM_WEATHERED = ['#ece6cf', '#e8e2ca', '#e5dfc6'];
const WAREHOUSE_BOARDS = ['#e4e3da', '#e0dfd6', '#dcdad0', '#d7d5ca', '#e2e0d7'];
const WAREHOUSE_WEATHERED = ['#d6d4c9', '#d1cfc4', '#cdcbc0'];
const BATTEN_BOARDS = ['#e3e1d6', '#dedcd1', '#d8d6ca', '#e0ded3', '#d5d2c6'];
const BATTEN_STRIPS = ['#b7b5aa', '#afada2', '#a8a69b'];

// Deterministic local hash — never touches the shared model.ts random() sequence.
export function detailHash(a: number, b: number, c = 0): number {
  let n = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Extrude a 2D (z, y) polygon along X in [-0.5, 0.5] with flat-shaded outward normals.
// Polygon must be ordered CCW in (z, y) and star-shaped from pts[0].
function extrudeProfileX(pts: readonly (readonly [number, number])[]): T.BufferGeometry {
  const positions: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  // End caps at x = -0.5 (outward -X) and x = +0.5 (outward +X).
  const [z0, y0] = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const [z1, y1] = pts[i];
    const [z2, y2] = pts[i + 1];
    pushTri([-0.5, y0, z0], [-0.5, y1, z1], [-0.5, y2, z2]);
    pushTri([0.5, y0, z0], [0.5, y2, z2], [0.5, y1, z1]);
  }
  // Perimeter quads around the profile.
  for (let i = 0; i < pts.length; i++) {
    const [z1, y1] = pts[i];
    const [z2, y2] = pts[(i + 1) % pts.length];
    const q0: [number, number, number] = [-0.5, y1, z1];
    const q1: [number, number, number] = [0.5, y1, z1];
    const q2: [number, number, number] = [0.5, y2, z2];
    const q3: [number, number, number] = [-0.5, y2, z2];
    pushTri(q0, q1, q2);
    pushTri(q0, q2, q3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

// Beveled overlapping clapboard profile: canted face + steep shaded drip undercut.
export const CLAPBOARD_GEO = extrudeProfileX([
  [-0.5, 0.5],
  [-0.5, -0.5],
  [-0.32, -0.5],
  [0.5, -0.34],
  [-0.18, 0.5],
]);

// Stepped carpenter-gothic corbel silhouette (back wall at z = -0.5, top support at y = +0.5).
export const CORBEL_GEO = extrudeProfileX([
  [-0.5, 0.5],
  [-0.5, -0.5],
  [-0.22, -0.5],
  [-0.14, -0.22],
  [0.08, -0.02],
  [0.3, 0.16],
  [0.5, 0.24],
  [0.5, 0.5],
]);

// Closed triangular side cheek for sloped awnings (back wall at z = -0.5, horizontal base at y = -0.5).
export const AWNING_CHEEK_GEO = extrudeProfileX([
  [-0.5, 0.5],
  [-0.5, -0.5],
  [0.5, -0.5],
]);

export type ClapboardOptions = {
  tone?: 'cream' | 'warehouse';
  zBase?: number;
  seed?: number;
  eaveShadowY?: number;
  canopyShadowRange?: [number, number];
};

// Segmented overlapping clapboard courses with deterministic tonal variation and weathering.
export function clapboardWall(
  w: Front,
  xCenter: number,
  yBottom: number,
  yTop: number,
  width: number,
  opts: ClapboardOptions = {},
) {
  const tone = opts.tone ?? 'cream';
  const basePalette = tone === 'cream' ? CREAM_BOARDS : WAREHOUSE_BOARDS;
  const weatheredPalette = tone === 'cream' ? CREAM_WEATHERED : WAREHOUSE_WEATHERED;
  const courseH = 0.177;
  const depth = 0.032;
  const zCenter = (opts.zBase ?? 0.01) + depth * 0.5;
  const seed = opts.seed ?? 17;
  const left = xCenter - width / 2;
  const right = xCenter + width / 2;
  const seamGap = 0.009;
  const eaveY = opts.eaveShadowY ?? yTop - 0.65;

  let row = 0;
  for (let y = yBottom + courseH * 0.5; y < yTop - 0.03; y += courseH, row++) {
    // Stagger plank butt-joints deterministically across rows.
    const rowOffset = detailHash(seed, row, 1) * 2.4;
    let cursor = left;
    let seg = 0;
    while (cursor < right - 0.08) {
      const targetLen = seg === 0 ? 1.8 + rowOffset : 2.6 + detailHash(seed, row, seg + 5) * 2.8;
      const next = Math.min(right, cursor + targetLen);
      const segW = next - cursor;
      if (segW > 0.12) {
        const cx = (cursor + next) * 0.5;
        const underEave = y >= eaveY;
        const underCanopy =
          opts.canopyShadowRange !== undefined &&
          y >= opts.canopyShadowRange[0] &&
          y <= opts.canopyShadowRange[1];
        const nearBase = y < yBottom + 0.55;
        const h = detailHash(seed, row * 31 + seg, 11);
        const color =
          underEave || underCanopy || (nearBase && h < 0.65)
            ? weatheredPalette[Math.floor(h * weatheredPalette.length)]
            : basePalette[Math.floor(h * basePalette.length)];
        w.add(CLAPBOARD_GEO, cx, y, zCenter, Math.max(0.08, segW - seamGap), courseH * 1.03, depth, color);
      }
      cursor = next;
      seg++;
    }
  }
}

// Clapboard courses stepping cleanly inside a triangular gable end.
export function clapboardGable(
  w: Front,
  xCenter: number,
  yBase: number,
  width: number,
  rise: number,
  opts: ClapboardOptions = {},
) {
  const tone = opts.tone ?? 'warehouse';
  const basePalette = tone === 'cream' ? CREAM_BOARDS : WAREHOUSE_BOARDS;
  const weatheredPalette = tone === 'cream' ? CREAM_WEATHERED : WAREHOUSE_WEATHERED;
  const courseH = 0.185;
  const depth = 0.032;
  const zCenter = (opts.zBase ?? 0.01) + depth * 0.5;
  const seed = opts.seed ?? 53;

  let row = 0;
  for (let dy = courseH * 0.5; dy < rise - 0.12; dy += courseH, row++) {
    const span = width * (1 - (dy + courseH * 0.45) / rise);
    if (span < 0.36) break;
    const y = yBase + dy;
    const h = detailHash(seed, row, 7);
    const color =
      dy > rise * 0.62
        ? weatheredPalette[Math.floor(h * weatheredPalette.length)]
        : basePalette[Math.floor(h * basePalette.length)];
    w.add(CLAPBOARD_GEO, xCenter, y, zCenter, span, courseH * 1.03, depth, color);
  }
}

// Vertical board-and-batten siding with plank tonal variation and projecting battens.
export function boardAndBattenWall(
  w: Front,
  xCenter: number,
  yBottom: number,
  yTop: number,
  width: number,
  opts: { zBase?: number; pitch?: number; seed?: number; skipBatten?: (x: number) => boolean } = {},
) {
  const pitch = opts.pitch ?? 0.254;
  const zBase = opts.zBase ?? 0.01;
  const seed = opts.seed ?? 91;
  const h = yTop - yBottom;
  const cy = (yBottom + yTop) * 0.5;
  const count = Math.max(2, Math.round(width / pitch));
  const step = width / count;
  const left = xCenter - width / 2;

  for (let i = 0; i < count; i++) {
    const px = left + (i + 0.5) * step;
    const hv = detailHash(seed, i, 3);
    const boardColor = BATTEN_BOARDS[Math.floor(hv * BATTEN_BOARDS.length)];
    w.box(px, cy, zBase + 0.008, step - 0.006, h, 0.018, boardColor);
  }
  for (let i = 0; i <= count; i++) {
    const bx = left + i * step;
    if (opts.skipBatten?.(bx)) continue;
    const hv = detailHash(seed, i, 19);
    const stripColor = BATTEN_STRIPS[Math.floor(hv * BATTEN_STRIPS.length)];
    w.box(bx, cy, zBase + 0.025, 0.036, h, 0.038, stripColor);
  }
}

// Vertical board-and-batten siding trimmed to a triangular gable peak.
export function boardAndBattenGable(
  w: Front,
  xCenter: number,
  yBase: number,
  width: number,
  rise: number,
  opts: { zBase?: number; pitch?: number; seed?: number } = {},
) {
  const pitch = opts.pitch ?? 0.26;
  const zBase = opts.zBase ?? 0.01;
  const seed = opts.seed ?? 127;
  const half = width / 2;
  const count = Math.max(4, Math.round(width / pitch));
  const step = width / count;

  for (let i = 0; i < count; i++) {
    const dx = -half + (i + 0.5) * step;
    const edgeH = rise * Math.max(0, 1 - (Math.abs(dx) + step * 0.45) / half);
    if (edgeH < 0.09) continue;
    const hv = detailHash(seed, i, 5);
    const color = BATTEN_BOARDS[Math.floor(hv * BATTEN_BOARDS.length)];
    w.box(xCenter + dx, yBase + edgeH * 0.5, zBase + 0.008, step - 0.006, edgeH, 0.018, color);
  }
  for (let i = 1; i < count; i++) {
    const dx = -half + i * step;
    const battenH = rise * Math.max(0, 1 - Math.abs(dx) / half) - 0.06;
    if (battenH < 0.12) continue;
    const hv = detailHash(seed, i, 23);
    const color = BATTEN_STRIPS[Math.floor(hv * BATTEN_STRIPS.length)];
    w.box(xCenter + dx, yBase + battenH * 0.5, zBase + 0.025, 0.036, battenH, 0.038, color);
  }
}

export type TrimOptions = {
  tone?: 'cream' | 'warehouse';
  seed?: number;
  zBase?: number;
  yBottom?: number;
  canopyShadowRange?: [number, number];
  /** Horizontal intervals where cornice corbels / deep projections should step back for signage. */
  signZones?: [number, number][];
  waterTable?: boolean;
  cornice?: boolean;
  beltY?: number;
};

// Full heritage elevation cladding, corner pilasters, water table and bracketed cornice.
export function mouatsTrim(w: Front, width: number, h: number, opts: TrimOptions = {}) {
  const zBase = opts.zBase ?? 0.01;
  const yBottom = opts.yBottom ?? 0.42;
  const signZones = opts.signZones ?? [];
  const inSignZone = (x: number) => signZones.some(([a, b]) => x >= a && x <= b);

  clapboardWall(w, 0, yBottom, opts.cornice === false ? h - 0.18 : h - 0.48, width - 0.38, {
    tone: opts.tone ?? 'cream',
    zBase,
    seed: opts.seed ?? 17,
    eaveShadowY: h - 0.92,
    canopyShadowRange: opts.canopyShadowRange,
  });

  // Layered corner pilasters with plinth base, belt block and cornice capital.
  for (const s of [-1, 1]) {
    const cx = s * (width / 2 - 0.09);
    w.box(cx, h * 0.5, zBase + 0.045, 0.21, h, 0.14, MOUATS_GREEN);
    w.box(cx - s * 0.095, h * 0.5, zBase + 0.03, 0.034, h - 0.6, 0.09, MOUATS_GREEN_LIT);
    if (opts.waterTable !== false) {
      w.box(cx, 0.24, zBase + 0.068, 0.26, 0.48, 0.18, MOUATS_GREEN);
      w.box(cx, 0.49, zBase + 0.08, 0.29, 0.055, 0.2, MOUATS_GREEN_LIT);
    }
    if (opts.beltY !== undefined) {
      w.box(cx, opts.beltY, zBase + 0.072, 0.26, 0.14, 0.18, MOUATS_GREEN_LIT);
    }
    if (opts.cornice !== false) {
      w.box(cx, h - 0.52, zBase + 0.075, 0.27, 0.14, 0.19, MOUATS_GREEN_LIT);
    }
  }

  // Painted water-table baseboard & sloped drip cap along the wall foot.
  if (opts.waterTable !== false) {
    w.box(0, 0.2, zBase + 0.032, width - 0.16, 0.4, 0.085, MOUATS_GREEN);
    w.box(0, 0.415, zBase + 0.052, width - 0.12, 0.052, 0.12, MOUATS_GREEN_LIT);
  }

  if (opts.cornice === false) return;

  // Deep frieze board, lower bed moulding, projecting crown fascia and metal coping.
  w.box(0, h - 0.34, zBase + 0.045, width + 0.24, 0.32, 0.14, MOUATS_GREEN);
  w.box(0, h - 0.51, zBase + 0.072, width + 0.28, 0.068, 0.16, MOUATS_GREEN_LIT);
  w.box(0, h - 0.555, zBase + 0.04, width + 0.22, 0.04, 0.1, MOUATS_GREEN_SHADE);

  // Split projecting cornice overhang cleanly around any flush upper wall sign.
  const segments: [number, number][] = [];
  const sorted = [...signZones].sort((a, b) => a[0] - b[0]);
  let cursor = -width / 2 - 0.18;
  const end = width / 2 + 0.18;
  for (const [sa, sb] of sorted) {
    if (sa > cursor + 0.08) segments.push([cursor, Math.min(end, sa)]);
    cursor = Math.max(cursor, sb);
  }
  if (cursor < end - 0.08) segments.push([cursor, end]);

  for (const [a, b] of segments) {
    const cx = (a + b) * 0.5;
    const sw = b - a;
    // Deep soffit overhang + shadow recess + profiled metal/green crown.
    w.box(cx, h - 0.16, zBase + 0.14, sw, 0.12, 0.34, MOUATS_METAL);
    w.box(cx, h - 0.04, zBase + 0.21, sw, 0.15, 0.44, MOUATS_GREEN);
    w.box(cx, h + 0.05, zBase + 0.23, sw + 0.04, 0.06, 0.48, MOUATS_METAL_LIT);
  }
  // Keep a slim crowning cap above any sign zone so the roofline stays continuous.
  for (const [sa, sb] of sorted) {
    const cx = (sa + sb) * 0.5;
    const sw = sb - sa;
    w.box(cx, h + 0.03, zBase + 0.13, sw + 0.08, 0.1, 0.28, MOUATS_GREEN);
    w.box(cx, h + 0.09, zBase + 0.15, sw + 0.12, 0.05, 0.32, MOUATS_METAL_LIT);
  }

  // Stepped wooden cornice corbels casting raking shadows across the frieze.
  for (let x = 0.35 - width / 2; x < width / 2 - 0.25; x += 0.58) {
    if (inSignZone(x)) continue;
    w.add(CORBEL_GEO, x, h - 0.33, zBase + 0.19, 0.084, 0.28, 0.24, MOUATS_GREEN);
  }
}

export type WindowOptions = {
  /** Skip tall pediment hood when an awning directly covers the window head. */
  underAwning?: boolean;
  /** Render crisp white inner sash rails and muntins. */
  whiteSash?: boolean;
  /** Number of horizontal sash bars (1 = double-hung meeting rail). */
  crossBars?: number;
};

// Heritage wood-trimmed window with layered casing, projecting sill, corbels, and muntins.
export function mouatsWindow(
  w: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  frame: string,
  panes = 2,
  opts: WindowOptions = {},
) {
  w.glass(x, y, z, width, height, frame, panes);
  w.add(pane, x, y, z + 0.145, width - 0.06, height - 0.06, 1, white);
  const top = y + height / 2;
  const bot = y - height / 2;

  // Layered side architrave casings proud of clapboards.
  for (const s of [-1, 1]) {
    w.box(x + s * (width / 2 + 0.085), y, z + 0.068, 0.11, height + 0.24, 0.095, frame);
    w.box(x + s * (width / 2 + 0.135), y, z + 0.052, 0.036, height + 0.2, 0.075, MOUATS_GREEN_LIT);
  }

  // Deep projecting sill, drip edge, apron board, and paired sill corbels.
  w.box(x, bot - 0.075, z + 0.135, width + 0.36, 0.075, 0.23, frame);
  w.box(x, bot - 0.032, z + 0.145, width + 0.38, 0.024, 0.24, MOUATS_GREEN_LIT);
  w.box(x, bot - 0.15, z + 0.065, width + 0.2, 0.095, 0.085, frame);
  for (const s of [-1, 1]) {
    w.add(CORBEL_GEO, x + s * (width / 2 + 0.04), bot - 0.165, z + 0.12, 0.068, 0.13, 0.13, frame);
  }

  // Projecting lintel header & rain-drip hood (slimmed when tucked under an awning).
  if (opts.underAwning) {
    w.box(x, top + 0.095, z + 0.082, width + 0.28, 0.11, 0.11, frame);
  } else {
    w.box(x, top + 0.11, z + 0.09, width + 0.34, 0.13, 0.13, frame);
    w.box(x, top + 0.195, z + 0.135, width + 0.44, 0.068, 0.21, MOUATS_GREEN_LIT);
    w.box(x, top + 0.152, z + 0.115, width + 0.38, 0.032, 0.17, MOUATS_GREEN_SHADE);
  }

  // Crisp inner white wood sash surround & divided-light meeting rails.
  if (opts.whiteSash !== false) {
    const zSash = z + 0.168;
    const innerW = width - 0.04;
    const innerH = height - 0.04;
    w.box(x, top - 0.035, zSash, innerW, 0.045, 0.038, white);
    w.box(x, bot + 0.035, zSash, innerW, 0.045, 0.038, white);
    for (const s of [-1, 1]) w.box(x + s * (width / 2 - 0.03), y, zSash, 0.042, innerH, 0.038, white);
    const bars = opts.crossBars ?? 1;
    for (let b = 0; b < bars; b++) {
      const by = bars === 1 ? y + height * 0.04 : bot + ((b + 1) / (bars + 1)) * height;
      w.box(x, by, zSash + 0.008, innerW, 0.036, 0.04, white);
    }
    for (let i = 1; i < panes; i++) {
      const mx = x - width / 2 + (width * i) / panes;
      w.box(mx, y, zSash + 0.008, 0.036, innerH, 0.04, white);
    }
  }
}

// Perimeter architectural casing, bulkhead wainscot panel and header trim around displayWindow.
// Keeps the recessed display atlas plane at z + 0.142 completely unobstructed.
export function mouatsDisplayTrim(
  w: Front,
  x: number,
  y: number,
  width: number,
  height: number,
  frame: string,
  z = 0,
) {
  const top = y + height / 2;
  const bot = y - height / 2;

  w.add(pane, x, y, z + 0.15, width - 0.05, height - 0.04, 1, white);
  // Stepped outer jamb pilasters flanking the display bay.
  for (const s of [-1, 1]) {
    w.box(x + s * (width / 2 + 0.095), y, z + 0.075, 0.13, height + 0.24, 0.12, frame);
    w.box(x + s * (width / 2 + 0.145), y, z + 0.055, 0.035, height + 0.18, 0.08, MOUATS_GREEN_LIT);
  }

  // Deep projecting storefront window sill.
  w.box(x, bot - 0.078, z + 0.14, width + 0.34, 0.085, 0.24, frame);
  w.box(x, bot - 0.03, z + 0.15, width + 0.36, 0.025, 0.25, MOUATS_GREEN_LIT);

  // Upper lintel / transom cornice bar.
  w.box(x, top + 0.105, z + 0.095, width + 0.34, 0.13, 0.15, frame);
  w.box(x, top + 0.175, z + 0.125, width + 0.4, 0.048, 0.2, MOUATS_GREEN_LIT);

  // Grounded bulkhead wainscot panel beneath the sill.
  if (bot > 0.28) {
    const bh = bot - 0.12;
    const by = bh * 0.5 + 0.02;
    w.box(x, by, z + 0.055, width + 0.24, bh, 0.1, frame);
    const panels = Math.max(2, Math.round(width / 1.15));
    const pw = (width - 0.18) / panels;
    for (let i = 0; i < panels; i++) {
      const px = x - (width - 0.18) / 2 + (i + 0.5) * pw;
      w.box(px, by, z + 0.105, pw - 0.12, Math.max(0.12, bh - 0.13), 0.028, MOUATS_GREEN_SHADE);
      w.box(px, by, z + 0.118, pw - 0.2, Math.max(0.08, bh - 0.21), 0.024, MOUATS_GREEN_LIT);
    }
  }
}

// Mouat's heritage double storefront entrance doors with surround, transom & brass hardware.
export function mouatsDoors(w: Front, x: number, z: number, frame: string) {
  w.glass(x, 1.39, z, 2.26, 2.63, frame, 2);
  // Moulded outer surround, header lintel and transom rail.
  for (const k of [-1, 1]) {
    w.box(x + k * 1.24, 1.39, z + 0.08, 0.16, 2.82, 0.14, frame);
    w.box(x + k * 1.31, 1.39, z + 0.06, 0.04, 2.74, 0.09, MOUATS_GREEN_LIT);
    // Raised painted lower door panels & brass kickplates.
    w.box(x + k * 0.58, 0.26, z + 0.158, 1.04, 0.44, 0.072, frame);
    w.box(x + k * 0.58, 0.16, z + 0.194, 0.96, 0.19, 0.018, MOUATS_BRASS);
    // Brass push bars & vertical pulls.
    w.box(x + k * 0.122, 1.22, z + 0.212, 0.042, 0.48, 0.075, MOUATS_BRASS);
    w.box(x + k * 0.58, 1.06, z + 0.198, 0.88, 0.036, 0.036, MOUATS_BRASS);
  }
  w.add(pane, x, 1.57, z + 0.15, 2.16, 2.09, 1, white);
  // Centre astragal stile + crisp transom bar.
  w.box(x, 1.39, z + 0.175, 0.075, 2.63, 0.08, frame);
  w.box(x, 2.24, z + 0.175, 2.28, 0.095, 0.09, frame);
  w.box(x, 2.8, z + 0.105, 2.68, 0.15, 0.17, frame);
  w.box(x, 2.885, z + 0.135, 2.78, 0.055, 0.22, MOUATS_GREEN_LIT);
  // Threshold sill + entry mat.
  w.box(x, 0.05, z + 0.22, 2.42, 0.07, 0.24, '#8a8579');
  w.box(x, 0.045, z + 0.81, 2.61, 0.06, 1.2, MOUATS_GREEN);
  w.box(x, 0.055, z + 0.81, 2.41, 0.05, 1.02, MOUATS_GREEN_SHADE);
}

// Thickened yellow fabric/metal awning with closed triangular cheeks, trim piping & wall brackets.
export function mouatsAwning(
  w: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  d: number,
  color = MOUATS_YELLOW,
  opts: { brackets?: boolean; ledger?: boolean } = {},
) {
  const pitch = 0.31;
  const rise = d * Math.tan(pitch);
  const slopeLen = d * 1.059;
  const midY = y + rise * 0.5;

  // Main sloped awning canopy + slightly darker shaded underside liner.
  w.box(x, midY, z + d * 0.5, width, 0.088, slopeLen, color, 0, pitch);
  w.box(x, midY - 0.055, z + d * 0.5, width - 0.06, 0.032, slopeLen - 0.04, MOUATS_YELLOW_SHADE, 0, pitch);

  // Raised standing seams / fabric panel ribs along the slope.
  for (let a = x - width / 2 + 0.06; a <= x + width / 2 - 0.04; a += 0.42) {
    w.box(a, midY + 0.052, z + d * 0.5, 0.03, 0.032, slopeLen, MOUATS_YELLOW_RIB, 0, pitch);
  }

  // Closed triangular side cheeks + side valance returns.
  for (const s of [-1, 1]) {
    const sx = x + s * (width / 2 - 0.026);
    w.add(AWNING_CHEEK_GEO, sx, midY - 0.02, z + d * 0.5, 0.052, rise, d, color);
    w.box(sx, y - 0.095, z + d * 0.5, 0.054, 0.19, d + 0.04, color);
    w.box(sx, y - 0.175, z + d * 0.5, 0.064, 0.032, d + 0.06, white);
  }

  // Thickened front valance with green bead trim, white pinstripe and shadow hem.
  w.box(x, y - 0.085, z + d, width + 0.02, 0.21, 0.095, color);
  w.box(x, y + 0.022, z + d + 0.008, width + 0.04, 0.036, 0.11, MOUATS_GREEN);
  w.box(x, y - 0.17, z + d + 0.006, width + 0.04, 0.036, 0.115, white);
  w.box(x, y - 0.196, z + d + 0.002, width + 0.02, 0.022, 0.092, MOUATS_YELLOW_SHADE);

  // Wall ledger bar where the awning mounts cleanly to the siding or fascia.
  if (opts.ledger !== false) {
    w.box(x, y + rise + 0.03, z + 0.035, width + 0.08, 0.085, 0.075, MOUATS_GREEN);
  }

  // Exposed underside iron support arms & diagonal wall brackets on outer jambs
  // (avoiding centre glass on window and door awnings).
  if (opts.brackets !== false) {
    for (const s of [-1, 1]) {
      const bx = x + s * (width / 2 - 0.1);
      // Horizontal front bar arm underneath.
      w.box(bx, y - 0.04, z + d * 0.5, 0.036, 0.04, d - 0.06, iron);
      // Diagonal wall strut angled down from front frame to wall mounting plate.
      const drop = Math.min(0.58, d * 0.44);
      const strutLen = Math.hypot(d * 0.72, drop);
      const strutAngle = Math.atan2(drop, d * 0.72);
      w.box(bx, y - 0.05 - drop * 0.5, z + d * 0.36, 0.032, 0.036, strutLen, iron, 0, -strutAngle);
      w.box(bx, y - 0.05 - drop, z + 0.03, 0.072, 0.11, 0.055, MOUATS_GREEN);
    }
  }
}

export type CanopyOptions = {
  /** Override fascia/edge trim colour (defaults to Mouat's green). */
  trimColor?: string;
  /** Keep the white pinstripe along the fascia lip (false for Dragonfly wood hood). */
  whiteTrim?: boolean;
  /** Add warm beadboard soffit & exposed rafters underneath. */
  soffit?: boolean;
  /** Add diagonal cantilevered wall brackets (for post-free canopies). */
  cantileverBrackets?: boolean;
  /** Explicit X positions for cantilevered brackets so they land on solid piers. */
  bracketXs?: number[];
  /** Extra fascia height for main storefront canopies. */
  fasciaHeight?: number;
  /** Keep front projection capped behind a mounted signboard (e.g. Dragonfly). */
  slimFront?: boolean;
};

// Architectural standing-seam metal or warm timber canopy with soffit, rafters & profiled fascia.
export function mouatsCanopy(
  w: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  d: number,
  color: string,
  opts: CanopyOptions = {},
) {
  const pitch = 0.31;
  const rise = d * Math.tan(pitch);
  const slopeLen = d * 1.059;
  const midY = y + rise * 0.5;
  const trim = opts.trimColor ?? MOUATS_GREEN;
  const isMetal = color === MOUATS_METAL;
  const fasciaH = opts.fasciaHeight ?? 0.23;
  const frontD = opts.slimFront ? 0.068 : 0.11;

  // Sloped roof deck.
  w.box(x, midY, z + d * 0.5, width, 0.1, slopeLen, color, 0, pitch);

  // Standing seam ribs with alternating tonal highlight for raking light.
  const ribStep = isMetal ? 0.42 : 0.48;
  let ribIdx = 0;
  for (let a = x - width / 2 + 0.08; a < x + width / 2 - 0.04; a += ribStep, ribIdx++) {
    const ribColor = isMetal
      ? ribIdx % 2 === 0
        ? MOUATS_METAL_LIT
        : MOUATS_METAL_SHADE
      : '#6e5640';
    w.box(a, midY + 0.058, z + d * 0.5, 0.028, 0.034, slopeLen - 0.02, ribColor, 0, pitch);
  }

  // Upper wall flashing ledger.
  w.box(x, y + rise + 0.045, z + 0.045, width + 0.08, 0.095, 0.09, trim);

  // Profiled front fascia board, top drip cap, crisp white pinstripe & bottom shadow lip.
  w.box(x, y - fasciaH * 0.32, z + d, width + 0.04, fasciaH, frontD, trim);
  w.box(
    x,
    y + fasciaH * 0.18,
    z + d + (opts.slimFront ? 0.005 : 0.018),
    width + 0.08,
    0.045,
    frontD + 0.028,
    isMetal ? MOUATS_METAL_LIT : '#9b7d60',
  );
  if (opts.whiteTrim !== false) {
    w.box(x, y - fasciaH * 0.72, z + d + 0.01, width + 0.06, 0.038, frontD + 0.02, white);
  }
  w.box(x, y - fasciaH * 0.85, z + d - 0.01, width, 0.026, frontD * 0.85, MOUATS_GREEN_SHADE);

  // End-return fascia cheeks closing both left and right canopy sides.
  for (const s of [-1, 1]) {
    const ex = x + s * (width / 2 - 0.03);
    w.box(ex, midY - 0.03, z + d * 0.5, 0.075, 0.16, slopeLen, trim, 0, pitch);
    w.box(ex, y - fasciaH * 0.32, z + d * 0.5, 0.07, fasciaH, d, trim);
  }

  // Painted soffit ceiling + exposed cross-rafters + outer longitudinal carrier beam.
  if (opts.soffit !== false) {
    w.box(x, y - 0.02, z + d * 0.5, width - 0.14, 0.04, d - 0.14, isMetal ? MOUATS_SOFFIT : '#9b7e62');
    w.box(x, y - 0.13, z + d - 0.19, width - 0.12, 0.13, 0.12, trim);
    const rafterCount = Math.max(3, Math.round(width / 1.35));
    for (let i = 0; i <= rafterCount; i++) {
      const rx = x - width / 2 + 0.18 + ((width - 0.36) * i) / rafterCount;
      w.box(rx, y - 0.065, z + d * 0.5, 0.065, 0.085, d - 0.08, trim);
    }
  }

  // Diagonal cantilevered brackets for post-free canopies (West Link & Dragonfly).
  if (opts.cantileverBrackets) {
    const count = Math.max(3, Math.round(width / 2.6) + 1);
    const xs =
      opts.bracketXs ??
      Array.from({ length: count }, (_, i) => x - width / 2 + 0.32 + ((width - 0.64) * i) / (count - 1));
    const reach = Math.min(d * 0.82, 1.05);
    const drop = Math.min(0.72, reach * 0.78);
    const len = Math.hypot(reach, drop);
    const ang = Math.atan2(drop, reach);
    for (const bx of xs) {
      w.box(bx, y - 0.1 - drop * 0.5, z + reach * 0.5, 0.078, 0.095, len, trim, 0, -ang);
      w.box(bx, y - 0.1 - drop * 0.52, z + 0.045, 0.095, drop + 0.16, 0.08, trim);
      w.add(CORBEL_GEO, bx, y - 0.18, z + 0.14, 0.075, 0.24, 0.22, trim);
    }
  }
}

// Architectural porch/canopy post with plinth base, collar, capital and diagonal knee braces.
// Braces stay above y = 2.4m so pedestrian clearance underneath is fully preserved.
export function mouatsPost(
  w: Front,
  x: number,
  height: number,
  z: number,
  frame = MOUATS_GREEN,
  opts: { braceAlongX?: boolean; braceBack?: boolean; radius?: number } = {},
) {
  const r = opts.radius ?? 0.105;
  w.post(x, height * 0.5, z, r, height, frame);
  // Chamfered plinth footing & collar.
  w.box(x, 0.04, z, 0.27, 0.08, 0.27, '#8f897d');
  w.box(x, 0.22, z, 0.21, 0.32, 0.21, frame);
  w.box(x, 0.39, z, 0.24, 0.045, 0.24, MOUATS_GREEN_LIT);
  // Upper neck collar & beam capital.
  w.box(x, height - 0.18, z, 0.19, 0.055, 0.19, MOUATS_GREEN_LIT);
  w.box(x, height - 0.07, z, 0.23, 0.13, 0.23, frame);

  // Diagonal timber knee braces high under the canopy beam.
  if (opts.braceAlongX !== false) {
    for (const s of [-1, 1]) {
      w.box(x + s * 0.27, height - 0.32, z, 0.072, 0.68, 0.072, frame, 0, 0, -s * 0.78);
    }
  }
  if (opts.braceBack) {
    w.box(x, height - 0.32, z - 0.27, 0.072, 0.68, 0.072, frame, 0, -0.78, 0);
  }
}

// Upgraded heritage exterior stair with risers, profiled treads, stringers and capped newel posts.
export function mouatsStair(w: Front, x: number, z: number, rise: number, run: number) {
  const steps = 21;
  const stepRise = rise / steps;
  const stepRun = run / steps;
  for (let i = 0; i < steps; i++) {
    const sy = stepRise * (i + 1);
    const sz = z - stepRun * i;
    // Wooden tread with subtle nosing overhang & closed painted riser underneath.
    w.box(x, sy, sz, 1.44, 0.068, stepRun + 0.062, i % 2 === 0 ? '#87674e' : '#7d5f48');
    w.box(x, sy - stepRise * 0.52, sz + stepRun * 0.44, 1.38, stepRise, 0.042, MOUATS_GREEN_SHADE);
  }
  const slopeLen = Math.hypot(rise, run) + 0.36;
  const slopeAng = Math.atan2(rise, run);
  for (const side of [-1, 1]) {
    const a = x + side * 0.7;
    // Deep carriage stringer + bottom shoe rail + profiled top handrail.
    w.box(a, rise / 2 - 0.07, z - run / 2, 0.115, 0.24, slopeLen, MOUATS_GREEN, 0, slopeAng);
    w.box(a, rise / 2 + 0.12, z - run / 2, 0.085, 0.065, slopeLen - 0.1, MOUATS_GREEN_LIT, 0, slopeAng);
    w.box(a, rise / 2 + 1.03, z - run / 2, 0.125, 0.11, slopeLen + 0.06, MOUATS_GREEN, 0, slopeAng);
    w.box(a, rise / 2 + 1.095, z - run / 2, 0.145, 0.036, slopeLen + 0.08, MOUATS_GREEN_LIT, 0, slopeAng);
    // Square pickets along the flight.
    for (let i = 0; i <= steps; i++) {
      w.box(a, (rise * i) / steps + 0.54, z - (run * i) / steps, 0.044, 0.98, 0.044, MOUATS_GREEN);
    }
    // Bottom & top capped newel posts.
    for (const [ny, nz] of [
      [0.58, z + 0.12],
      [rise + 0.58, z - run - 0.06],
    ] as const) {
      w.box(a, ny, nz, 0.155, 1.24, 0.155, MOUATS_GREEN);
      w.box(a, ny + 0.65, nz, 0.195, 0.075, 0.195, MOUATS_GREEN_LIT);
    }
  }
}

// Raised metal ridge cap, profiled gable bargeboards, eave gutters, rafter tails and optional roof monitor.
export function shedRoofTrim(
  w: Front,
  width: number,
  depth: number,
  h: number,
  rise: number,
  opts: { ridgeVents?: number; gutterColor?: string } = {},
) {
  const slope = Math.atan2(rise, width / 2);
  const span = Math.hypot(width / 2, rise) + 0.48;
  const overhangZ = depth / 2 + 0.32;
  const gutter = opts.gutterColor ?? '#6c7371';

  // Continuous profiled metal ridge cap along the peak.
  w.box(0, h + rise + 0.085, 0, 0.34, 0.11, depth + 0.66, '#7b8281');
  w.box(0, h + rise + 0.15, 0, 0.16, 0.045, depth + 0.7, '#bcc0bb');

  // Painted green rake bargeboards + white inner trim along both gable ends.
  for (const end of [-1, 1]) {
    const ez = end * overhangZ;
    for (const side of [-1, 1]) {
      w.box(
        (side * width) / 4,
        h + rise * 0.5 + 0.01,
        ez,
        span + 0.06,
        0.22,
        0.1,
        MOUATS_GREEN,
        0,
        0,
        -side * slope,
      );
      w.box(
        (side * width) / 4,
        h + rise * 0.5 + 0.11,
        ez + end * 0.025,
        span + 0.1,
        0.055,
        0.13,
        '#aeb2ad',
        0,
        0,
        -side * slope,
      );
    }
    // Gable apex collar beam & decorative king-post finial block tucked under the peak.
    w.box(0, h + rise - 0.42, ez - end * 0.09, 1.85, 0.1, 0.09, MOUATS_GREEN);
    w.box(0, h + rise - 0.18, ez - end * 0.09, 0.11, 0.42, 0.1, MOUATS_GREEN_LIT);
  }

  // Eave fascia boards, box metal gutters and exposed painted rafter tails along both long eaves.
  for (const side of [-1, 1]) {
    const ex = side * (width / 2 + 0.34);
    w.box(ex, h - 0.08, 0, 0.08, 0.21, depth + 0.62, MOUATS_GREEN);
    w.box(ex + side * 0.075, h - 0.04, 0, 0.11, 0.12, depth + 0.66, gutter);
    for (let z = -depth / 2 + 0.35; z <= depth / 2 - 0.35; z += 0.72) {
      w.box(side * (width / 2 + 0.16), h - 0.12, z, 0.34, 0.095, 0.072, MOUATS_GREEN_SHADE);
    }
  }

  // Optional period metal ridge ventilators / warehouse clerestory vents.
  if (opts.ridgeVents && opts.ridgeVents > 0) {
    const n = opts.ridgeVents;
    for (let i = 0; i < n; i++) {
      const vz = n === 1 ? 0 : -depth * 0.26 + (depth * 0.52 * i) / (n - 1);
      w.box(0, h + rise + 0.24, vz, 0.92, 0.36, 1.32, '#7d8483');
      w.box(0, h + rise + 0.25, vz, 0.98, 0.16, 1.18, '#465252');
      w.box(0, h + rise + 0.46, vz, 1.12, 0.08, 1.52, '#a7aba7');
    }
  }
}

// Framed louvered attic vent for gable ends.
export function gableVent(
  w: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  frame = MOUATS_GREEN,
) {
  w.box(x, y, z + 0.05, width + 0.16, height + 0.16, 0.09, frame);
  w.box(x, y, z + 0.08, width, height, 0.05, MOUATS_GREEN_SHADE);
  const slats = Math.max(4, Math.round(height / 0.11));
  for (let i = 0; i < slats; i++) {
    const sy = y - height / 2 + ((i + 0.5) * height) / slats;
    w.box(x, sy, z + 0.105, width - 0.08, 0.036, 0.04, MOUATS_GREEN_LIT, 0, 0.42);
  }
  w.box(x, y - height / 2 - 0.07, z + 0.1, width + 0.24, 0.065, 0.14, frame);
  w.box(x, y + height / 2 + 0.075, z + 0.1, width + 0.24, 0.075, 0.14, MOUATS_GREEN_LIT);
}

// Detailed recessed-panel double warehouse door (for Dragonfly's utility bay).
export function doubleUtilityDoor(
  w: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  frame = MOUATS_GREEN,
) {
  w.box(x, y, z, width, height, 0.09, frame);
  // Perimeter casing, projecting drip lintel & sill.
  for (const s of [-1, 1]) {
    w.box(x + s * (width / 2 + 0.055), y, z + 0.04, 0.11, height + 0.12, 0.11, frame);
  }
  w.box(x, y + height / 2 + 0.075, z + 0.065, width + 0.28, 0.12, 0.15, frame);
  w.box(x, y + height / 2 + 0.145, z + 0.09, width + 0.34, 0.045, 0.19, MOUATS_GREEN_LIT);
  // Center meeting astragal.
  w.box(x, y, z + 0.055, 0.065, height - 0.08, 0.045, MOUATS_GREEN_LIT);
  // Recessed panels, iron strap hinges and pulls on each leaf.
  const leafW = width * 0.5 - 0.14;
  for (const s of [-1, 1]) {
    const lx = x + s * (width * 0.25);
    for (const [py, ph] of [
      [y + height * 0.22, height * 0.34],
      [y - height * 0.22, height * 0.34],
    ] as const) {
      w.box(lx, py, z + 0.042, leafW, ph, 0.032, MOUATS_GREEN_SHADE);
      w.box(lx, py, z + 0.052, leafW - 0.1, ph - 0.1, 0.024, MOUATS_GREEN_LIT);
    }
    for (const hy of [y + height * 0.32, y - height * 0.28]) {
      w.box(x + s * (width * 0.5 - 0.22), hy, z + 0.066, 0.34, 0.055, 0.022, iron);
    }
    w.box(x + s * 0.09, y - 0.12, z + 0.075, 0.035, 0.26, 0.048, MOUATS_BRASS);
  }
}

// Moulded wooden signboard backing & perimeter frame safely recessed behind a Signs atlas plane.
export function signBacking(
  w: Front,
  x: number,
  y: number,
  zSign: number,
  width: number,
  height: number,
  frame = MOUATS_GREEN,
) {
  const zFront = zSign - 0.024;
  const zRear = Math.min(0.03, zFront - 0.05);
  const depth = zFront - zRear;
  const zMid = (zFront + zRear) * 0.5;
  w.box(x, y, zMid, width + 0.14, height + 0.14, depth, frame);
  // Perimeter outer moulding frame sits outside the sign text quad.
  w.box(x, y + height / 2 + 0.065, zMid + 0.018, width + 0.24, 0.085, depth + 0.04, MOUATS_GREEN_LIT);
  w.box(x, y - height / 2 - 0.065, zMid + 0.018, width + 0.24, 0.085, depth + 0.04, frame);
  for (const s of [-1, 1]) {
    w.box(x + s * (width / 2 + 0.065), y, zMid + 0.015, 0.085, height + 0.12, depth + 0.032, frame);
  }
}

// Exposed metal roof vent with rain cap (for flat Purvis roof).
export function roofVent(w: Front, x: number, y: number, z: number) {
  w.post(x, y, z, 0.26, 0.46, silver);
  w.post(x, y - 0.2, z, 0.38, 0.09, '#7a807e');
  w.post(x, y + 0.25, z, 0.42, 0.065, '#8c9492');
}
