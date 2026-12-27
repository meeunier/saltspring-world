import { sites } from '../places.ts';
import { circle, opening, type Joinery } from './joinery.ts';
import { bareTree, pickets, rectangle, type Landmark } from './site.ts';

// St Mary's, 1894: brown shingles, a mossy steeple and cream lancets, behind a
// weathered fence and a lychgate.
const white = '#eceae3', brown = '#594840', cream = '#e9dfc4', slate = '#6d7173', oak = '#7b7263';

function twin(j: Joinery, x: number, y: number, w: number, h: number) {
  for (const s of [-1, 1]) j.window(x + s * (w / 4 + 0.02), y, w / 2 - 0.12, h, { arch: w * 0.42, across: 1, down: 2, trim: cream, casing: 0.1, sill: false, glass: '#39444a' });
  j.box('plain', cream, x, y - 0.06, 0.1, w + 0.3, 0.1, 0.18);
}
function walls(j: Joinery, ring: [number, number][]) {
  j.panel('shingles', brown, ring, 0);
  const xs = ring.map((p) => p[0]), a = Math.min(...xs), b = Math.max(...xs);
  // Upright boards below the shingles, under a drip edge.
  j.panel('battens', '#4f403a', [[a, -0.5], [b, -0.5], [b, 0.95], [a, 0.95]], 0.045);
  j.box('plain', '#6b5a50', (a + b) / 2, 0.97, 0.05, b - a, 0.06, 0.12);
}

export const mary: Landmark = {
  ...sites.mary,
  yards: [rectangle(-13, -9, 8, 16)],
  build({ j, y, solid, shrub }) {
    const eave = 3.75, ridge = 7.3;
    // Nave, ridge running east and west.
    j.at(-0.6, 0, 7, 0, () => {
      walls(j, [[-5.4, 0], [5.4, 0], [5.4, eave], [-5.4, eave]]);
      twin(j, -3.6, 1.55, 1.15, 1.75);
      twin(j, -1.2, 1.55, 1.15, 1.75);
    });
    j.at(-0.6, 0, 0, Math.PI, () => {
      walls(j, [[-5.4, 0], [5.4, 0], [5.4, eave], [-5.4, eave]]);
      twin(j, -3.6, 1.55, 1.15, 1.75);
    });
    // West gable: three lights under one arch, and a round one in the peak.
    j.at(4.8, 0, 3.5, Math.PI / 2, () => {
      walls(j, [[-3.5, 0], [3.5, 0], [3.5, eave], [0, ridge], [-3.5, eave]]);
      j.panel('plain', cream, opening(0.55, 1.5, 2, 3.2, 1.5), 0.08, [opening(0.55, 1.62, 1.72, 2.94, 1.36)], 0.09);
      j.panel('glass', '#39444a', opening(0.55, 1.62, 1.72, 2.94, 1.36), 0.02);
      for (const [u, tall] of [[-0.58, 1.75], [0, 2.4], [0.58, 1.75]]) j.window(0.55 + u, 1.66, 0.42, tall, { arch: 0.42, across: 1, down: 3, trim: cream, casing: 0.06, sill: false, glass: '#465259' });
      j.box('plain', cream, 0.55, 1.46, 0.11, 2.35, 0.1, 0.2);
      j.panel('plain', cream, circle(0, 5.85, 0.42), 0.08, [circle(0, 5.85, 0.3)], 0.08);
      j.panel('glass', '#39444a', circle(0, 5.85, 0.3), 0.03);
      j.box('plain', cream, 3.42, 1.9, 0.05, 0.18, 3.7, 0.08);
    });
    j.at(-6, 0, 3.5, -Math.PI / 2, () => j.panel('shingles', brown, [[-3.5, 0], [3.5, 0], [3.5, eave], [0, ridge], [-3.5, eave]], 0));
    j.at(-0.6, 0, 3.5, Math.PI / 2, () => j.gable('slates', slate, 0, -5.4, 5.4, 3.5, eave, ridge, cream, 0.35, 0.35, 0.1));
    // Chancel.
    j.at(-8.15, 0, 5.1, 0, () => { walls(j, [[-2.15, 0], [2.15, 0], [2.15, 3.1], [-2.15, 3.1]]); twin(j, 0, 1.4, 1, 1.4); });
    j.at(-10.3, 0, 2.55, -Math.PI / 2, () => {
      walls(j, [[-2.55, 0], [2.55, 0], [2.55, 3.1], [0, 5.8], [-2.55, 3.1]]);
      j.window(0, 1.6, 1.3, 2.5, { arch: 1.1, across: 3, down: 2, trim: cream });
    });
    j.at(-8.15, 0, 0, Math.PI, () => walls(j, [[-2.15, 0], [2.15, 0], [2.15, 3.1], [-2.15, 3.1]]));
    j.at(-8.15, 0, 2.55, Math.PI / 2, () => j.gable('slates', slate, 0, -2.15, 2.1, 2.55, 3.1, 5.8, cream, 0.3, 0.3, 0.1));
    // Vestry behind.
    j.at(0, 0, -3.65, Math.PI / 2, () => { walls(j, [[-3.65, 0], [3.65, 0], [3.65, 2.75], [-3.65, 2.75]]); j.window(0, 1.35, 1.1, 1.1, { trim: cream, across: 2, down: 2 }); });
    j.at(-6.2, 0, -3.65, -Math.PI / 2, () => walls(j, [[-3.65, 0], [3.65, 0], [3.65, 2.75], [-3.65, 2.75]]));
    j.at(-3.1, 0, -7.3, Math.PI, () => { walls(j, [[-3.1, 0], [3.1, 0], [3.1, 2.75], [0, 5.2], [-3.1, 2.75]]); j.window(0, 1.35, 1.2, 1.2, { trim: cream, across: 2, down: 2 }); });
    j.gable('slates', slate, -3.1, -7.3, 1.2, 3.1, 2.75, 5.2, cream, 0.3, 0.3, 0.1);

    // Tower.
    const tx = 3.4, tz = 6.15, half = 1.5, top = 8.8;
    for (let k = 0; k < 4; k++) j.at(tx, 0, tz, (k * Math.PI) / 2, () => j.at(0, 0, half, 0, () => {
      walls(j, [[-half, 0], [half, 0], [half, top], [-half, top]]);
      for (const s of [-1, 1]) j.box('plain', cream, s * (half - 0.05), 4.2, 0.04, 0.2, 9.2, 0.1);
      j.box('plain', cream, 0, top - 0.12, 0.05, half * 2, 0.26, 0.08);
      // Louvres in a cream pointed frame.
      const y0 = 6.05, w = 0.8, h = 1.75;
      j.panel('plain', cream, opening(0, y0 - 0.1, w + 0.32, h + 0.32, 1.05), 0.09, [opening(0, y0 + 0.02, w, h, 0.85)], 0.1);
      j.panel('plain', '#171513', opening(0, y0 + 0.02, w, h, 0.85), 0.02);
      for (let i = 0; i < 11; i++) {
        const v = y0 + 0.06 + i * 0.145, wide = v < y0 + h - 0.85 ? w : w * Math.max(0.12, 1 - ((v - y0 - h + 0.9) / 0.9) ** 1.5);
        j.face('plain', '#cfc6af', [-wide / 2, v, 0.08], [wide / 2, v, 0.08], [wide / 2, v + 0.1, 0.03], [-wide / 2, v + 0.1, 0.03]);
      }
      j.box('plain', cream, 0, y0 - 0.12, 0.13, w + 0.5, 0.1, 0.2);
    }));
    j.box('plain', cream, tx, top + 0.02, tz, 3.55, 0.12, 3.55);
    // Moss has the best of the steeple.
    const kick = 0.42, corner = Math.SQRT2;
    j.spire('slates', '#5a5f3c', tx, top + 0.08, tz, 4, 1.95 * corner, 1.45 * corner, kick);
    j.spire('slates', '#525c33', tx, top + 0.08 + kick, tz, 4, 1.45 * corner, 0.62 * corner, 2.1);
    j.spire('slates', '#5c5f42', tx, top + 2.18 + kick, tz, 4, 0.62 * corner, 0, 1.5);

    // Porch tucked against the tower, up wooden steps.
    const px = 0.65, floor = 0.8;
    j.box('plain', '#5c5147', px, floor - 0.5, 8.1, 2.5, 1, 2.2);
    j.at(px, 0, 7.06, 0, () => {
      j.panel('plain', '#7c1f1d', opening(0, floor, 1.15, 2.15), 0.04);
      j.panel('plain', cream, opening(0, floor, 1.4, 2.28), 0.07, [opening(0, floor, 1.15, 2.15)], 0.06);
      for (const s of [-0.29, 0, 0.29]) j.box('plain', '#4e1211', s, floor + 1.07, 0.045, 0.02, 2.1, 0.02);
      j.box('plain', '#cda24a', 0.44, floor + 1, 0.08, 0.05, 0.1, 0.06);
    });
    for (const s of [-1, 1]) j.at(px + s * 1.2, 0, 8, (s * Math.PI) / 2, () => j.panel('shingles', brown, opening(0, floor - 0.6, 1.9, 2.9), 0));
    for (const s of [-1, 1]) j.box('plain', cream, px + s * 1.14, floor + 1.15, 9.12, 0.2, 2.3, 0.2);
    j.panel('shingles', brown, [[px - 1.2, 3.1], [px + 1.2, 3.1], [px, 4.3]], 9.02);
    j.gable('slates', '#5f665c', px, 7, 9.05, 1.25, 3.08, 4.35, cream, 0.22, 0.2, 0.09);
    j.cross('#9a5a2c', px, 4.35, 9.3, 1.15, 0.1);
    j.box('plain', '#2d6a36', px + 1.2, 2.3, 9.24, 0.42, 0.42, 0.03);
    for (let i = 0; i < 4; i++) j.box('plain', '#4b4038', px, floor - 0.12 - i * 0.2, 9.35 + i * 0.32, 2.1, 0.07, 0.36);
    for (const s of [-1, 1]) {
      j.beam('#4b4038', [px + s * 1, floor - 0.2, 9.2], [px + s * 1, -0.1, 10.5], 0.08, 0.3);
      j.box('plain', white, px + s * 1.1, 0.45, 10.55, 0.1, 1.3, 0.1);
      j.beam(white, [px + s * 1.12, floor + 0.95, 9.2], [px + s * 1.1, 1.08, 10.6], 0.09, 0.09);
    }

    // The lychgate and the fence, silvered with age.
    const gx = -5.2, gz = 14.2, g = y(gx, gz);
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      j.box('plain', '#5b5044', gx + s * 1.35, g + 1.15, gz + t * 0.8, 0.2, 2.5, 0.2);
      j.beam('#5b5044', [gx + s * 1.35, g + 1.65, gz + t * 0.8], [gx + s * 0.75, g + 2.3, gz + t * 0.8], 0.12);
    }
    for (const t of [-1, 1]) j.box('plain', '#5b5044', gx, g + 2.38, gz + t * 0.8, 3.3, 0.18, 0.18);
    j.at(gx, g, gz, Math.PI / 2, () => {
      j.gable('slates', '#4a4e50', 0, -1.55, 1.55, 1.05, 2.45, 3.6, '#5b5044', 0.4, 0.3, 0.09);
      for (const s of [-1, 1]) j.at(0, 0, s * 1.5, s < 0 ? Math.PI : 0, () => j.panel('battens', '#5b5044', [[-1.05, 2.45], [1.05, 2.45], [0, 3.55]], 0));
    });
    for (const s of [-1, 1]) {
      j.box('stone', '#9d9a92', gx + s * 1.35, g + 0.02, gz, 0.4, 0.5, 2.1);
      pickets(j, (u, v) => y(u, v) + 0.1, [gx + s * 1.25, gz - 0.7], [gx + s * 1.25, gz + 0.7], oak, { h: 0.95 });
    }
    pickets(j, y, [-22, gz], [gx - 1.4, gz], oak, { h: 1.3, gap: 0.17, wide: 0.1, lean: 0.035 });
    pickets(j, y, [gx + 1.4, gz], [15, gz + 0.4], oak, { h: 1.3, gap: 0.17, wide: 0.1, lean: 0.035 });
    pickets(j, y, [15, gz + 0.4], [15.5, -4], oak, { h: 1.25, gap: 0.2, wide: 0.1, lean: 0.04 });
    // Gravel path from the gate to the steps, and leaves blown against it.
    const from: [number, number] = [gx, gz + 1.2], to: [number, number] = [px, 10.9];
    for (let i = 0; i < 12; i++) {
      const t = i / 11, u = from[0] + (to[0] - from[0]) * t * t, v = from[1] + (to[1] - from[1]) * t;
      j.box('plain', '#8d8371', u, y(u, v) - 0.01, v, 1.7, 0.07, 1);
    }
    bareTree(j, 11.5, y(11.5, 10.5), 10.5, 5.6, 11);
    bareTree(j, -11, y(-11, 11.4), 11.4, 8.4, 47);
    bareTree(j, 11.6, y(11.6, 2), 2, 6.4, 90);
    for (const [u, v, s] of [[-7.4, 6.5, 0.9], [6.2, 0.6, 1], [-11.4, 2, 1.2]]) shrub(u, v, s * 1.4, s, '#4c6236');
    solid(-6, 0, 4.8, 7, 7);
    solid(-10.3, 0, -6, 5.1, 5.5);
    solid(-6.2, -7.3, 0, 0, 5);
    solid(1.9, 4.65, 4.9, 7.65, 12);
    solid(-0.6, 7, 1.9, 9.2, 4);
    solid(-22, gz - 0.1, gx - 1.4, gz + 0.1, 1.2);
    solid(gx + 1.4, gz - 0.1, 15, gz + 0.5, 1.2);
  },
};
