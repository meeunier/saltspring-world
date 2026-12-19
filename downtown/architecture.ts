import * as T from 'three';
import { pane } from './mouats-glass';
import { Front, iron, silver, white, cedar, timber } from '../waterfront/front';
import { CORBEL_GEO, AWNING_CHEEK_GEO } from './mouats-detail';
import { apronWidth, type Frontage } from './layout';

// Re-export shared Mouat's profiled geometries so downtown storefronts share their instanced batches.
export { CORBEL_GEO, AWNING_CHEEK_GEO };

const colorCache = new Map<string, string>();
const tmpColor = new T.Color();

// Deterministically derive highlight or shadow tints from an authored colour without drifting hues.
export function shadeColor(hex: string, factor: number): string {
  const key = `${hex}:${factor.toFixed(3)}`;
  const cached = colorCache.get(key);
  if (cached) return cached;
  tmpColor.set(hex);
  if (factor >= 1) {
    const t = Math.min(0.65, (factor - 1) * 0.85);
    tmpColor.r = tmpColor.r + (1 - tmpColor.r) * t * 0.65;
    tmpColor.g = tmpColor.g + (1 - tmpColor.g) * t * 0.65;
    tmpColor.b = tmpColor.b + (1 - tmpColor.b) * t * 0.55;
  } else {
    tmpColor.multiplyScalar(Math.max(0.18, factor));
  }
  const out = '#' + tmpColor.getHexString();
  colorCache.set(key, out);
  return out;
}

export const litTone = (hex: string, amount = 1.24) => shadeColor(hex, amount);
export const shadeTone = (hex: string, amount = 0.72) => shadeColor(hex, amount);

// Deterministic local hash — never advances the shared model.ts random() sequence.
export function archHash(a: number, b: number, c = 0): number {
  let n = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Extrude a CCW 2D (z, y) polygon along X in [-0.5, 0.5] with flat-shaded outward normals.
function extrudeProfileX(pts: readonly (readonly [number, number])[]): T.BufferGeometry {
  const positions: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const [z0, y0] = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const [z1, y1] = pts[i];
    const [z2, y2] = pts[i + 1];
    pushTri([-0.5, y0, z0], [-0.5, y1, z1], [-0.5, y2, z2]);
    pushTri([0.5, y0, z0], [0.5, y2, z2], [0.5, y1, z1]);
  }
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

// Closed radial loft along Y in [-0.5, 0.5] with outward flat-shaded normals.
function radialLoft(rings: readonly { y: number; r: number }[], sides: number): T.BufferGeometry {
  const positions: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pt = (ring: { y: number; r: number }, k: number): [number, number, number] => {
    const a = (k / sides) * Math.PI * 2;
    return [Math.cos(a) * ring.r, ring.y, Math.sin(a) * ring.r];
  };
  for (let j = 0; j < rings.length - 1; j++) {
    const r0 = rings[j];
    const r1 = rings[j + 1];
    for (let k = 0; k < sides; k++) {
      const kNext = (k + 1) % sides;
      const a = pt(r0, k);
      const b = pt(r0, kNext);
      const c = pt(r1, kNext);
      const d = pt(r1, k);
      if (r0.r > 1e-6 && r1.r > 1e-6) {
        pushTri(a, d, c);
        pushTri(a, c, b);
      } else if (r1.r <= 1e-6) {
        pushTri(a, d, b);
      } else if (r0.r <= 1e-6) {
        pushTri(a, d, c);
      }
    }
  }
  // Close bottom and top caps if open.
  const bot = rings[0];
  if (bot.r > 1e-6) {
    const center: [number, number, number] = [0, bot.y, 0];
    for (let k = 0; k < sides; k++) {
      pushTri(center, pt(bot, k), pt(bot, (k + 1) % sides));
    }
  }
  const top = rings[rings.length - 1];
  if (top.r > 1e-6) {
    const center: [number, number, number] = [0, top.y, 0];
    for (let k = 0; k < sides; k++) {
      pushTri(center, pt(top, (k + 1) % sides), pt(top, k));
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

// Profiled cove/stepped crown cornice moulding (back at z = -0.5, top projecting lip at z = +0.5).
export const CROWN_CORNICE_GEO = extrudeProfileX([
  [-0.5, 0.5],
  [-0.5, -0.5],
  [-0.22, -0.5],
  [-0.14, -0.3],
  [0.06, -0.08],
  [0.28, 0.14],
  [0.5, 0.22],
  [0.5, 0.5],
]);

// Sculpted 12-panel peaked cafe patio umbrella canopy with valance skirt (exact unit [-0.5, 0.5] bounds).
export const UMBRELLA_GEO = radialLoft(
  [
    { y: -0.22, r: 0 },
    { y: -0.5, r: 0.5 },
    { y: -0.22, r: 0.5 },
    { y: 0.18, r: 0.27 },
    { y: 0.5, r: 0 },
  ],
  12,
);

// Tapered 8-sided natural timber trunk / branch segment (wider at base y = -0.5, tapered at tip y = +0.5).
export const BRANCH_GEO = radialLoft(
  [
    { y: -0.5, r: 0.5 },
    { y: 0.0, r: 0.43 },
    { y: 0.5, r: 0.34 },
  ],
  8,
);

const gableTriangle = new T.Shape();
gableTriangle.moveTo(-0.5, 0);
gableTriangle.lineTo(0.5, 0);
gableTriangle.lineTo(0, 1);
gableTriangle.closePath();
export const GABLE_GEO = new T.ExtrudeGeometry(gableTriangle, { depth: 1, bevelEnabled: false });

const BRASS = '#be965a';
const PEWTER = '#6c7371';
const SOFFIT = '#d8d0ba';

export type ShellOptions = {
  /** Skip roof-edge corbels/overhang inside horizontal intervals occupied by a flush gable or sign. */
  skipCorniceZones?: [number, number][];
  /** Add low rooftop vents on flat roofs. */
  roofDetails?: boolean;
  /** Skip sidewalk apron (e.g., when a building sits on a boardwalk deck). */
  noSidewalk?: boolean;
};

// Shared architectural building shell for Ganges storefronts.
// Intentionally leaves the front wall plane y = 0.48..h - 0.26, z = 0..0.021
// (and side planes |x| = w/2..w/2 + 0.021) clear for external siding layers.
export function shopShell(b: Front, f: Frontage, opts: ShellOptions = {}) {
  const { width: w, height: h, depth: d, trim, wall, roof, style } = f;
  const trimLit = litTone(trim, 1.24);
  const trimShade = shadeTone(trim, 0.72);
  const roofLit = litTone(roof, 1.18);
  const roofShade = shadeTone(roof, 0.78);
  const skipZones = opts.skipCorniceZones ?? [];
  const inSkip = (x: number) => skipZones.some(([a, c]) => x >= a && x <= c);

  if (d > 0) {
    // Core volume & grounded foundation plinth strictly below y = 0.48.
    b.box(0, (h - 1.6) / 2, -d / 2, w, h + 1.6, d, wall);
    b.box(0, 0.22, -d / 2, w + 0.09, 0.44, d + 0.07, '#62594e');
    // Water-table drip cap crowning the foundation plinth (top at y = 0.478 < 0.48).
    b.box(0, 0.459, -d / 2, w + 0.14, 0.038, d + 0.12, '#7d7365');

    // Roof deck, perimeter parapet coping and profiled front cornice (all at y >= h - 0.26).
    b.box(0, h, -d / 2, w + 0.7, 0.29, d + 0.73, roof);
    b.box(0, h + 0.155, -d / 2, w + 0.76, 0.045, d + 0.79, roofLit);
    // Low perimeter coping rails along rear and sides so aerial/street rooflines read crisply.
    b.box(0, h + 0.19, -d - 0.28, w + 0.66, 0.08, 0.16, roofShade);
    for (const s of [-1, 1]) {
      b.box(s * (w / 2 + 0.28), h + 0.19, -d / 2, 0.16, 0.08, d + 0.66, roofShade);
      b.box(s * (w / 2 + 0.31), h - 0.14, -d / 2, 0.14, 0.22, d + 0.64, trim);
    }

    // Profiled front crown cornice & shadowed frieze fascia (y = h - 0.26 .. h + 0.06).
    b.box(0, h - 0.14, 0.21, w + 0.64, 0.24, 0.21, trim);
    b.add(CROWN_CORNICE_GEO, 0, h - 0.08, 0.29, w + 0.7, 0.22, 0.22, trimLit);
    b.box(0, h - 0.24, 0.17, w + 0.56, 0.036, 0.16, trimShade);

    // Cornice corbels along front eave (strictly above h - 0.26, skipping gables/signs).
    const corbelStep = Math.max(1.35, Math.min(2.1, w / Math.max(4, Math.round(w / 1.7))));
    for (let x = -w / 2 + 0.55; x <= w / 2 - 0.55; x += corbelStep) {
      if (inSkip(x)) continue;
      b.add(CORBEL_GEO, x, h - 0.19, 0.24, 0.075, 0.14, 0.18, trim);
    }

    // Front & rear corner pilasters (projecting proud of wall/siding plane at z >= 0.025).
    for (const s of [-1, 1]) {
      const cx = s * (w / 2 - 0.11);
      b.box(cx, h * 0.5, 0.06, 0.21, h, 0.14, trim);
      b.box(cx - s * 0.095, h * 0.5, 0.045, 0.032, h - 0.62, 0.09, trimLit);
      // Plinth foot & cornice capital block on each front pilaster.
      b.box(cx, 0.24, 0.078, 0.26, 0.48, 0.17, trim);
      b.box(cx, 0.47, 0.088, 0.28, 0.042, 0.19, trimLit);
      b.box(cx, h - 0.22, 0.085, 0.26, 0.11, 0.18, trimLit);
      // Rear corner board & side rainwater downspout.
      b.box(s * (w / 2 - 0.09), h * 0.5, -d - 0.02, 0.18, h, 0.12, trim);
      b.post(s * (w / 2 + 0.065), h * 0.49, -0.35, 0.068, h - 0.2, PEWTER);

      // The south wall of TJ Beans is shared with Salt Spring Books.
      if (style === 'trading' && s === -1) continue;
      // Architectural side windows (all trim proudly outside |x| = w/2 + 0.021).
      const stories = h > 5.7 ? [2, 5.05] : [2];
      for (const wy of stories) {
        const winH = wy > 3.5 ? 1.48 : 1.68;
        const winW = wy > 3.5 ? 1.56 : 2.15;
        for (let j = 1; j < d / 4; j++) {
          const wz = -j * 4;
          const sx = s * (w / 2);
          // Outer architrave casing, recessed glazing, divided-light mullions, sill & header hood.
          b.box(sx + s * 0.052, wy, wz, 0.09, winH + 0.18, winW + 0.2, trim);
          b.box(sx + s * 0.092, wy, wz, 0.04, winH - 0.1, winW - 0.14, '#2a414c');
          b.box(sx + s * 0.106, wy + winH * 0.18, wz, 0.025, winH * 0.34, winW - 0.22, '#4a6570');
          b.add(pane, sx + s * 0.126, wy, wz, winW - 0.14, winH - 0.1, 1, trim, (s * Math.PI) / 2);
          b.box(sx + s * 0.124, wy, wz, 0.045, winH - 0.06, 0.058, white);
          b.box(sx + s * 0.124, wy + winH * 0.08, wz, 0.045, 0.05, winW - 0.08, white);
          b.box(sx + s * 0.095, wy - winH / 2 - 0.075, wz, 0.17, 0.075, winW + 0.34, trim);
          b.box(sx + s * 0.095, wy + winH / 2 + 0.11, wz, 0.16, 0.11, winW + 0.36, trimLit);
        }
      }
    }

    // Subtle rooftop mechanical/ventilator silhouettes on larger flat-roofed blocks.
    if (
      opts.roofDetails !== false &&
      w * d > 110 &&
      !['inn', 'nature', 'trading', 'clerestory'].includes(style)
    ) {
      const ventCount = w > 24 ? 3 : 2;
      for (let i = 0; i < ventCount; i++) {
        const vx = ((i + 0.5) / ventCount - 0.5) * (w * 0.64);
        const vz = -d * (0.45 + (i % 2) * 0.16);
        roofVentUnit(b, vx, h + 0.32, vz);
      }
    }
  } else {
    // Attached zero-depth elevation (boardwalk galleries, waterside decks, side wings).
    b.box(0, h / 2, -0.28, w, h, 0.54, wall);
    b.box(0, 0.22, 0.02, w + 0.06, 0.44, 0.08, '#62594e');
    b.box(0, 0.459, 0.035, w + 0.1, 0.038, 0.1, '#7d7365');
    b.box(0, h - 0.12, 0.08, w + 0.4, 0.24, 0.28, trim);
    b.add(CROWN_CORNICE_GEO, 0, h - 0.06, 0.2, w + 0.46, 0.2, 0.2, trimLit);
    b.box(0, h + 0.06, -0.1, w + 0.5, 0.14, 0.72, roof);
    for (const s of [-1, 1]) {
      const cx = s * (w / 2 - 0.1);
      b.box(cx, h * 0.5, 0.06, 0.19, h, 0.13, trim);
      b.box(cx, 0.24, 0.075, 0.24, 0.48, 0.16, trimLit);
      b.box(cx, h - 0.22, 0.08, 0.24, 0.1, 0.17, trimLit);
    }
  }
  // Attached storefronts also need a slab unless they stand on a timber deck.
  if (!opts.noSidewalk) {
    const span = apronWidth(f);
    b.box(0, -0.3, 1.1, span, 0.65, 2.4, '#b8b09d');
    b.box(0, 0, 2.27, span - 0.08, 0.15, 0.16, '#d8ceaf');
    b.box(0, 0.068, 2.27, span - 0.06, 0.024, 0.18, '#e3dac0');
  }
}

export function roofVentUnit(b: Front, x: number, y: number, z: number) {
  b.post(x, y, z, 0.26, 0.42, silver);
  b.post(x, y - 0.18, z, 0.38, 0.08, '#7a807e');
  b.post(x, y + 0.22, z, 0.42, 0.06, '#8f9694');
}

export type GableOptions = {
  /** Rake bargeboard colour (defaults to crisp cream/white). */
  bargeColor?: string;
  /** Add a louvered attic vent in the gable triangle (skip when sign/windows occupy the gable). */
  vent?: boolean;
  /** Add decorative apex collar tie & king-post finial block. */
  truss?: boolean;
  /** Trim colour for collar/vent/eave fascia. */
  trimColor?: string;
  /** Add subtle standing-seam ribs on the roof slopes. */
  seams?: boolean;
};

// Profiled architectural gable with ridge cap, layered bargeboards, eave fascia and optional vent/truss.
export function architecturalGable(
  b: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  rise: number,
  depth: number,
  wall: string,
  roofColor: string,
  opts: GableOptions = {},
) {
  const slope = Math.atan2(rise, width / 2);
  const slopeLen = Math.hypot(width / 2, rise);
  const barge = opts.bargeColor ?? white;
  const trim = opts.trimColor ?? shadeTone(roofColor, 0.72);
  const roofLit = litTone(roofColor, 1.18);
  const roofShade = shadeTone(roofColor, 0.78);

  b.add(GABLE_GEO, x, y, z - depth, width, rise, depth, wall);
  for (const side of [-1, 1]) {
    const a = x + (side * width) / 4;
    // Main roof plane & darker eave fascia return.
    b.box(
      a,
      y + rise * 0.5,
      z - depth * 0.5,
      slopeLen + 0.38,
      0.15,
      depth + 0.54,
      roofColor,
      0,
      0,
      -side * slope,
    );
    // Layered front rake bargeboard + outer crisp drip lip.
    b.box(a, y + rise * 0.5, z + 0.29, slopeLen + 0.42, 0.2, 0.13, barge, 0, 0, -side * slope);
    // Keep the overhang at the eave and stop the drip lip at the ridge.
    b.box(
      a + side * 0.115 * Math.cos(slope),
      y + rise * 0.5 + 0.095 - 0.115 * Math.sin(slope),
      z + 0.315,
      slopeLen + 0.23,
      0.048,
      0.15,
      roofLit,
      0,
      0,
      -side * slope,
    );
    // Rear rake trim so back/oblique views stay finished.
    b.box(a, y + rise * 0.5, z - depth - 0.26, slopeLen + 0.38, 0.16, 0.09, trim, 0, 0, -side * slope);
    // Side eave fascia & gutter edge.
    b.box(x + side * (width / 2 + 0.18), y - 0.04, z - depth * 0.5, 0.09, 0.16, depth + 0.5, trim);
    if (opts.seams && depth >= 4) {
      const seamStep = Math.max(1.25, depth / Math.min(8, Math.round(depth / 1.4)));
      for (let sz = z - depth + 0.5; sz <= z - 0.3; sz += seamStep) {
        b.box(a, y + rise * 0.5 + 0.085, sz, slopeLen + 0.26, 0.032, 0.036, roofShade, 0, 0, -side * slope);
      }
    }
  }
  // Continuous metal ridge cap crowning the peak.
  b.box(x, y + rise + 0.09, z - depth * 0.5, 0.28, 0.1, depth + 0.62, roofShade);
  b.box(x, y + rise + 0.145, z - depth * 0.5, 0.14, 0.042, depth + 0.66, roofLit);

  if (opts.truss && rise >= 1.2) {
    const collarY = y + rise * 0.72;
    const collarW = width * 0.28;
    b.box(x, collarY, z + 0.14, collarW, 0.095, 0.095, trim);
    b.box(x, y + rise * 0.85, z + 0.14, 0.1, rise * 0.26, 0.1, litTone(trim, 1.18));
  }
  if (opts.vent && rise >= 1.35) {
    const vw = Math.min(1.1, width * 0.18);
    const vh = Math.min(0.68, rise * 0.34);
    const vy = y + rise * 0.48;
    gableLouver(b, x, vy, z, vw, vh, trim);
  }
}

export function gableLouver(
  b: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  frame: string,
) {
  const frameLit = litTone(frame, 1.22);
  const frameShade = shadeTone(frame, 0.65);
  b.box(x, y, z + 0.045, width + 0.14, height + 0.14, 0.08, frame);
  b.box(x, y, z + 0.072, width, height, 0.045, frameShade);
  const slats = Math.max(3, Math.min(6, Math.round(height / 0.13)));
  for (let i = 0; i < slats; i++) {
    const sy = y - height / 2 + ((i + 0.5) * height) / slats;
    b.box(x, sy, z + 0.095, width - 0.06, 0.032, 0.038, frameLit, 0, 0.42);
  }
  b.box(x, y - height / 2 - 0.06, z + 0.095, width + 0.22, 0.055, 0.13, frame);
  b.box(x, y + height / 2 + 0.065, z + 0.095, width + 0.22, 0.065, 0.13, frameLit);
}

export type PorchOptions = {
  /** Accent pinstripe along lower fascia lip (defaults to white on darker canopies). */
  pinstripe?: string | false;
  /** Render standing seam ribs along the canopy slope. */
  seams?: boolean;
  /** Style of column plinth ('stone' | 'craftsman' | 'timber'). */
  postStyle?: 'stone' | 'craftsman' | 'timber';
  /** Skip diagonal knee braces along X (e.g., narrow bays). */
  noXBraces?: boolean;
};

// Mouat's-grade covered storefront porch/canopy with standing seams, end returns, soffit,
// exposed rafters, collared plinth posts, and high knee braces (keeping walkway clearance > 2.2m).
export function architecturalPorch(
  b: Front,
  x: number,
  z: number,
  width: number,
  y: number,
  depth: number,
  roofColor: string,
  trimColor: string,
  posts: number,
  opts: PorchOptions = {},
) {
  const pitch = 0.25;
  const rise = depth * Math.tan(pitch);
  const slopeLen = depth * 1.05 + 0.09;
  const midY = y + depth * 0.126;
  const roofLit = litTone(roofColor, 1.2);
  const roofShade = shadeTone(roofColor, 0.74);
  const trimLit = litTone(trimColor, 1.24);
  const trimShade = shadeTone(trimColor, 0.72);

  // Sloped canopy roof deck.
  b.box(x, midY, z + depth * 0.5, width, 0.14, slopeLen, roofColor, 0, pitch);

  // Raised standing-seam ribs along the canopy slope (spaced efficiently ~1.25–1.55m).
  if (opts.seams !== false) {
    const ribStep = Math.max(1.2, Math.min(1.6, width / Math.max(5, Math.round(width / 1.4))));
    let ribIdx = 0;
    for (let rx = x - width / 2 + 0.35; rx < x + width / 2 - 0.2; rx += ribStep, ribIdx++) {
      b.box(
        rx,
        midY + 0.082,
        z + depth * 0.5,
        0.034,
        0.032,
        slopeLen - 0.04,
        ribIdx % 2 === 0 ? roofLit : roofShade,
        0,
        pitch,
      );
    }
  }

  // Wall flashing ledger cleanly anchored above the canopy back edge.
  b.box(x, y + rise + 0.04, z + 0.045, width + 0.06, 0.09, 0.09, trimColor);

  // Profiled front fascia board, top drip cap, optional crisp pinstripe, and bottom shadow lip.
  b.box(x, y, z + depth, width + 0.04, 0.24, 0.15, roofColor);
  b.box(x, y + 0.125, z + depth + 0.014, width + 0.08, 0.042, 0.18, roofLit);
  if (opts.pinstripe !== false) {
    b.box(x, y - 0.085, z + depth + 0.01, width + 0.05, 0.032, 0.165, opts.pinstripe ?? trimLit);
  }
  b.box(x, y - 0.125, z + depth - 0.01, width, 0.028, 0.12, roofShade);

  // Closed end-return fascia cheeks on both canopy sides so side views look solid.
  for (const s of [-1, 1]) {
    const ex = x + s * (width / 2 - 0.035);
    b.box(ex, midY - 0.02, z + depth * 0.5, 0.075, 0.15, slopeLen, roofColor, 0, pitch);
    b.box(ex, y, z + depth * 0.5, 0.07, 0.22, depth, roofColor);
  }

  // Warm recessed soffit ceiling, outer carrier beam and exposed cross-rafters.
  b.box(x, y + 0.02, z + depth * 0.5, width - 0.14, 0.04, depth - 0.14, SOFFIT);
  b.box(x, y - 0.12, z + depth - 0.17, width - 0.14, 0.13, 0.13, trimColor);
  const rafterCount = Math.max(3, Math.min(18, Math.round(width / 1.9)));
  for (let i = 0; i <= rafterCount; i++) {
    const rx = x - width / 2 + 0.22 + ((width - 0.44) * i) / rafterCount;
    b.box(rx, y - 0.035, z + depth * 0.5, 0.068, 0.088, depth - 0.12, trimShade);
  }

  // Architectural posts with stepped plinth footings, neck collars, beam capitals & high knee braces.
  const pStyle = opts.postStyle ?? 'stone';
  const count = Math.max(2, posts);
  for (let i = 0; i < count; i++) {
    const u = x + (i / (count - 1) - 0.5) * (width - 0.3);
    const pz = z + depth - 0.17;
    if (pStyle === 'craftsman') {
      // Tapered stone-and-trim Craftsman pier (Grace Point Square).
      b.box(u, 0.34, pz, 0.38, 0.68, 0.38, '#7a7366');
      b.box(u, 0.7, pz, 0.44, 0.065, 0.44, '#a89f8d');
      b.box(u, (y + 0.68) * 0.5, pz, 0.2, y - 0.68, 0.2, trimColor);
      b.box(u, y - 0.22, pz, 0.26, 0.065, 0.26, trimLit);
      b.box(u, y - 0.09, pz, 0.3, 0.15, 0.3, trimColor);
    } else if (pStyle === 'timber') {
      b.box(u, 0.05, pz, 0.3, 0.1, 0.3, '#6d665c');
      b.box(u, 0.3, pz, 0.24, 0.44, 0.24, '#4c3627');
      b.box(u, 0.54, pz, 0.27, 0.048, 0.27, trimLit);
      b.box(u, y * 0.5, pz, 0.185, y, 0.185, trimColor);
      b.box(u, y - 0.2, pz, 0.23, 0.06, 0.23, trimLit);
      b.box(u, y - 0.08, pz, 0.26, 0.13, 0.26, trimColor);
    } else {
      b.box(u, 0.045, pz, 0.31, 0.09, 0.31, '#7c776b');
      b.box(u, 0.31, pz, 0.26, 0.48, 0.26, '#3b4851');
      b.box(u, 0.57, pz, 0.29, 0.048, 0.29, '#626f76');
      b.box(u, y * 0.5, pz, 0.175, y, 0.175, trimColor);
      b.box(u, y - 0.19, pz, 0.22, 0.055, 0.22, trimLit);
      b.box(u, y - 0.08, pz, 0.25, 0.13, 0.25, trimColor);
    }
    // High diagonal knee brace back toward the building (always above y - 0.55 > 2.2m).
    b.box(u, y - 0.34, pz - 0.3, 0.088, 0.78, 0.088, trimColor, 0, -0.82);
    // Paired X-axis knee braces under the outer carrier beam (skip outer side on end posts).
    if (!opts.noXBraces && width / (count - 1) > 2.4) {
      if (i > 0) b.box(u - 0.25, y - 0.31, pz, 0.072, 0.64, 0.072, trimColor, 0, 0, 0.78);
      if (i < count - 1) b.box(u + 0.25, y - 0.31, pz, 0.072, 0.64, 0.072, trimColor, 0, 0, -0.78);
    }
  }
}

export type BayOptions = {
  /** Use warm brass hardware instead of brushed silver. */
  brass?: boolean;
  floor?: number;
  /** Override bulkhead wainscot panel colour (defaults to trim). */
  bulkheadColor?: string;
};

// Upgraded storefront ground-floor bay: preserves all b.glass() calls, omits placeholder
// coloured boxes (replaced by external b.glass storefront art), and adds full architectural
// door surrounds, thresholds, window casings, sills, corbels and recessed bulkhead panels.
export function shopfrontBay(
  b: Front,
  x: number,
  z: number,
  width: number,
  frame: string,
  trim: string,
  door = 0,
  opts: BayOptions = {},
) {
  const doorWidth = width > 9 ? 2.1 : 1.33;
  const a = x + door;
  const frameLit = litTone(frame, 1.24);
  const frameShade = shadeTone(frame, 0.7);
  const bulk = opts.bulkheadColor ?? trim;
  const bulkShade = shadeTone(bulk, 0.68);
  const metal = opts.brass ? BRASS : silver;

  // Glazed shop entrance door via b.glass() (coordinator attaches reflective pane + interior art).
  b.glass(a, 1.29, z, doorWidth, 2.43, frame, 2);
  // Moulded door surround jambs, transom rail, projecting lintel & threshold.
  for (const s of [-1, 1]) {
    b.box(a + s * (doorWidth * 0.5 + 0.115), 1.32, z + 0.08, 0.13, 2.66, 0.13, frame);
    b.box(a + s * (doorWidth * 0.5 + 0.17), 1.32, z + 0.06, 0.032, 2.58, 0.08, frameLit);
    // Door pull handle & brushed kickplate at bottom rail.
    b.box(a + s * 0.115, 1.12, z + 0.225, 0.034, 0.54, 0.055, metal);
    b.box(a + s * (doorWidth * 0.25), 0.22, z + 0.155, doorWidth * 0.44, 0.34, 0.055, frame);
    b.box(a + s * (doorWidth * 0.25), 0.15, z + 0.186, doorWidth * 0.39, 0.16, 0.016, metal);
  }
  b.box(a, 1.29, z + 0.17, 0.065, 2.43, 0.075, frame);
  b.box(a, 2.18, z + 0.17, doorWidth + 0.02, 0.085, 0.082, frame);
  b.box(a, 2.62, z + 0.105, doorWidth + 0.42, 0.13, 0.16, frame);
  b.box(a, 2.7, z + 0.13, doorWidth + 0.48, 0.048, 0.2, frameLit);
  // Low walkable stone threshold & entry mat sitting cleanly above the paving plane.
  const floor = opts.floor ?? 0.032;
  b.box(a, floor + 0.018, z + 0.2, doorWidth + 0.22, 0.036, 0.22, '#8a8579');
  b.box(a, floor + 0.012, z + 0.64, Math.min(doorWidth + 0.18, 2.2), 0.024, 0.72, frameShade);

  // Flanking display windows via b.glass() with perimeter architectural trim & recessed bulkheads.
  for (const side of [-1, 1]) {
    const span = width * 0.5 - doorWidth * 0.5 - 0.51 - side * door;
    if (span < 0.48) continue;
    const u = a + side * (doorWidth * 0.5 + 0.26 + span / 2);
    const panes = Math.ceil(span / 1.32);
    b.glass(u, 1.57, z, span, 1.94, frame, panes);
    // Side architrave casings around the display bay.
    for (const k of [-1, 1]) {
      b.box(u + k * (span * 0.5 + 0.09), 1.57, z + 0.075, 0.11, 2.16, 0.11, frame);
    }
    // Deep projecting display sill & header cornice bar.
    b.box(u, 0.54, z + 0.135, span + 0.3, 0.082, 0.23, frame);
    b.box(u, 0.585, z + 0.145, span + 0.32, 0.024, 0.24, frameLit);
    b.box(u, 2.63, z + 0.095, span + 0.3, 0.12, 0.14, frame);
    b.box(u, 2.7, z + 0.12, span + 0.36, 0.045, 0.18, frameLit);

    // Grounded recessed-panel bulkhead wainscot beneath the display sill (y = 0.04..0.50).
    b.box(u, 0.28, z + 0.06, span + 0.16, 0.46, 0.11, bulk);
    const panels = Math.max(1, Math.min(4, Math.round(span / 1.3)));
    const pw = (span - 0.12) / panels;
    for (let p = 0; p < panels; p++) {
      const px = u - (span - 0.12) / 2 + (p + 0.5) * pw;
      b.box(px, 0.28, z + 0.114, Math.max(0.18, pw - 0.14), 0.28, 0.025, bulkShade);
    }
  }
}

export type UpperWindowOptions = {
  /** Height of each upper window (default 1.48). */
  height?: number;
  /** Casing/hood accent colour (defaults to trim/frame). */
  trimColor?: string;
  /** Omit sill corbels on minimalist modern elevations. */
  noCorbels?: boolean;
};

// Architectural upper-storey windows: preserves b.glass() calls and adds proud architrave
// casings, projecting sills, sill corbels and rain-drip header hoods.
export function upperWindows(
  b: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  count: number,
  frame = white,
  opts: UpperWindowOptions = {},
) {
  const wh = opts.height ?? 1.48;
  const trim = opts.trimColor ?? frame;
  const trimLit = litTone(trim, 1.2);
  const trimShade = shadeTone(trim, 0.72);
  for (let i = 0; i < count; i++) {
    const u = x + ((i + 0.5) / count - 0.5) * width;
    const ww = Math.min(1.65, (width / count) * 0.6);
    b.glass(u, y, z, ww, wh, frame, 2);
    windowTrim(b, u, y, z, ww, wh, trim, trimLit, trimShade, !opts.noCorbels);
  }
}

// Reusable perimeter trim around any b.glass() window (keeps glass face unobstructed).
export function windowTrim(
  b: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  trim: string,
  trimLit = litTone(trim, 1.2),
  trimShade = shadeTone(trim, 0.72),
  corbels = true,
) {
  const top = y + height / 2;
  const bot = y - height / 2;
  for (const s of [-1, 1]) {
    b.box(x + s * (width / 2 + 0.085), y, z + 0.068, 0.105, height + 0.22, 0.095, trim);
  }
  // Projecting sill, lit drip edge, apron board & optional sill corbels.
  b.box(x, bot - 0.075, z + 0.135, width + 0.34, 0.075, 0.22, trim);
  b.box(x, bot - 0.032, z + 0.145, width + 0.36, 0.024, 0.23, trimLit);
  b.box(x, bot - 0.145, z + 0.065, width + 0.18, 0.088, 0.08, trim);
  if (corbels) {
    for (const s of [-1, 1]) {
      b.add(CORBEL_GEO, x + s * (width / 2 + 0.03), bot - 0.16, z + 0.115, 0.065, 0.12, 0.12, trim);
    }
  }
  // Projecting header lintel & rain-drip hood.
  b.box(x, top + 0.105, z + 0.088, width + 0.32, 0.12, 0.125, trim);
  b.box(x, top + 0.185, z + 0.13, width + 0.42, 0.06, 0.2, trimLit);
  b.box(x, top + 0.145, z + 0.11, width + 0.36, 0.03, 0.16, trimShade);
}

// Recessed wooden signboard backing safely behind a Signs quad (never occludes text).
export function signBackingBoard(
  b: Front,
  x: number,
  y: number,
  zSign: number,
  width: number,
  height: number,
  frame: string,
) {
  const zFront = zSign - 0.022;
  const depth = 0.065;
  const zMid = zFront - depth * 0.5;
  const frameLit = litTone(frame, 1.22);
  b.box(x, y, zMid, width + 0.12, height + 0.12, depth, frame);
  b.box(x, y + height / 2 + 0.055, zMid + 0.015, width + 0.2, 0.072, depth + 0.032, frameLit);
  b.box(x, y - height / 2 - 0.055, zMid + 0.015, width + 0.2, 0.072, depth + 0.032, frame);
  for (const s of [-1, 1]) {
    b.box(x + s * (width / 2 + 0.055), y, zMid + 0.012, 0.072, height + 0.1, depth + 0.025, frame);
  }
}

// Believable outdoor café/patio table with cast-iron base, timber top, chairs and optional umbrella.
export function patioTableSet(
  b: Front,
  x: number,
  y: number,
  z: number,
  opts: {
    tableRadius?: number;
    tableHeight?: number;
    topColor?: string;
    chairColor?: string;
    chairs?: number;
    umbrellaColor?: string;
    yaw?: number;
  } = {},
) {
  const r = opts.tableRadius ?? 0.56;
  const th = opts.tableHeight ?? 0.78;
  const topColor = opts.topColor ?? timber;
  const chairColor = opts.chairColor ?? cedar;
  const yaw = opts.yaw ?? 0;

  // Cast-iron spider base (cleanly above deck boards at y + 0.006), pedestal column & bevelled tabletop.
  b.box(x, y + 0.026, z, r * 0.95, 0.052, 0.09, iron, yaw);
  b.box(x, y + 0.026, z, 0.09, 0.052, r * 0.95, iron, yaw);
  b.post(x, y + th * 0.5, z, 0.11, th - 0.06, iron);
  b.post(x, y + th, z, r * 2, 0.068, topColor);
  b.post(x, y + th - 0.042, z, r * 1.88, 0.035, shadeTone(topColor, 0.74));

  // Cafe chairs tucked naturally around the table.
  const chairCount = opts.chairs ?? 2;
  for (let i = 0; i < chairCount; i++) {
    const a = yaw + (i * Math.PI * 2) / chairCount;
    const dist = r + 0.36;
    const cx = x + Math.cos(a) * dist;
    const cz = z + Math.sin(a) * dist;
    const facing = Math.atan2(-Math.cos(a), -Math.sin(a));
    cafeChair(b, cx, y, cz, facing, chairColor);
  }

  // Optional peaked 12-panel patio umbrella canopy.
  if (opts.umbrellaColor) {
    const umbTop = y + 2.46;
    b.post(x, y + 1.44, z, 0.055, 2.26, iron);
    b.add(UMBRELLA_GEO, x, umbTop, z, 2.06, 0.68, 2.06, opts.umbrellaColor, yaw);
    b.post(x, umbTop + 0.36, z, 0.09, 0.1, BRASS);
  }
}

export function cafeChair(b: Front, x: number, y: number, z: number, yaw: number, woodColor = cedar) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const pt = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];

  // Four slim iron legs, wooden seat & slatted curved-feel wooden backrest.
  for (const sx of [-0.18, 0.18]) {
    for (const sz of [-0.18, 0.18]) {
      const [lx, lz] = pt(sx, sz);
      b.post(lx, y + 0.22, lz, 0.032, 0.44, iron);
    }
  }
  b.box(x, y + 0.45, z, 0.42, 0.045, 0.4, woodColor, yaw);
  const [bx, bz] = pt(0, -0.19);
  for (const sx of [-0.17, 0.17]) {
    const [px, pz] = pt(sx, -0.19);
    b.post(px, y + 0.66, pz, 0.032, 0.44, iron);
  }
  b.box(bx, y + 0.78, bz, 0.42, 0.14, 0.042, woodColor, yaw, -0.12);
  b.box(bx, y + 0.61, bz, 0.38, 0.08, 0.036, litTone(woodColor, 1.12), yaw, -0.12);
}

// Coastal Adirondack / Muskoka porch chair (used at Salt Spring Trading Co. & porches).
export function adirondackChair(b: Front, x: number, y: number, z: number, color: string) {
  const shade = shadeTone(color, 0.8);
  const lit = litTone(color, 1.12);
  // Sloped slatted seat & rear legs.
  b.box(x, y + 0.41, z + 0.04, 0.62, 0.065, 0.68, color, 0, -0.18);
  for (const s of [-1, 1]) {
    // Front legs + wide paddle armrests + angled rear support rails.
    b.box(x + s * 0.31, y + 0.32, z + 0.31, 0.08, 0.64, 0.08, shade);
    b.box(x + s * 0.34, y + 0.63, z + 0.04, 0.14, 0.055, 0.78, lit);
    b.box(x + s * 0.31, y + 0.25, z - 0.12, 0.075, 0.11, 0.76, shade, 0, -0.32);
  }
  // Fan-slatted angled backrest (5 vertical slats).
  for (let i = -2; i <= 2; i++) {
    const slatH = 0.88 - Math.abs(i) * 0.065;
    b.box(
      x + i * 0.115,
      y + 0.48 + slatH * 0.46,
      z - 0.33,
      0.095,
      slatH,
      0.045,
      i % 2 ? lit : color,
      0,
      -0.26,
      -i * 0.04,
    );
  }
}

// Upgraded heritage exterior stair with risers, profiled treads, stringers, pickets & capped newels.
export function heritageStair(
  b: Front,
  x: number,
  z: number,
  rise: number,
  run: number,
  frame: string,
  treadColor = '#82634c',
  steps = 16,
) {
  const frameLit = litTone(frame, 1.24);
  const frameShade = shadeTone(frame, 0.68);
  const treadAlt = shadeTone(treadColor, 0.92);
  const stepRise = rise / steps;
  const stepRun = run / steps;
  for (let i = 0; i < steps; i++) {
    const sy = stepRise * (i + 1);
    const sz = z - stepRun * i;
    b.box(x, sy, sz, 1.44, 0.068, Math.abs(stepRun) + 0.06, i % 2 === 0 ? treadColor : treadAlt);
    b.box(x, sy - stepRise * 0.52, sz + stepRun * 0.44, 1.38, stepRise, 0.042, frameShade);
  }
  const slopeLen = Math.hypot(rise, run) + 0.36;
  const slopeAng = Math.atan2(rise, run);
  for (const side of [-1, 1]) {
    const a = x + side * 0.7;
    b.box(a, rise / 2 - 0.07, z - run / 2, 0.115, 0.24, slopeLen, frame, 0, slopeAng);
    b.box(a, rise / 2 + 0.12, z - run / 2, 0.085, 0.065, slopeLen - 0.1, frameLit, 0, slopeAng);
    b.box(a, rise / 2 + 1.03, z - run / 2, 0.125, 0.11, slopeLen + 0.06, frame, 0, slopeAng);
    b.box(a, rise / 2 + 1.095, z - run / 2, 0.145, 0.036, slopeLen + 0.08, frameLit, 0, slopeAng);
    for (let i = 0; i <= steps; i++) {
      b.box(a, (rise * i) / steps + 0.54, z - (run * i) / steps, 0.044, 0.98, 0.044, frame);
    }
    for (const [ny, nz] of [
      [0.58, z + Math.sign(run) * 0.1],
      [rise + 0.58, z - run - Math.sign(run) * 0.06],
    ] as const) {
      b.box(a, ny, nz, 0.155, 1.24, 0.155, frame);
      b.box(a, ny + 0.65, nz, 0.195, 0.075, 0.195, frameLit);
    }
  }
}

// Helper to orient a tapered BRANCH_GEO segment cleanly from point A to point B in local coordinates.
export function timberLimb(
  b: Front,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  diameter: number,
  color: string,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const yaw = Math.atan2(dx, dz);
  const horiz = Math.hypot(dx, dz);
  const pitch = Math.atan2(horiz, dy);
  b.add(
    BRANCH_GEO,
    (ax + bx) * 0.5,
    (ay + by) * 0.5,
    (az + bz) * 0.5,
    diameter,
    len,
    diameter,
    color,
    yaw,
    pitch,
    0,
  );
}
