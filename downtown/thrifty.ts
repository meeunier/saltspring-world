import * as T from 'three';
import { Front, iron, silver, timber, white } from '../waterfront/front';
import { CORBEL_GEO, litTone, shadeTone } from './architecture';
import type { Signs } from './signs';

// The September 2012 view looks northwest from Purvis. The negative X
// side here faces Purvis and the gable end faces the parking court.
export function entrance(b: Front, signs: Signs) {
  const stain = '#623927',
    stainLit = litTone(stain, 1.24),
    stainShade = shadeTone(stain, 0.72),
    bracket = '#287352',
    bracketLit = litTone(bracket, 1.2),
    board = '#133d32',
    boardLit = litTone(board, 1.24),
    cream = '#ffe9b8';
  const corner = -11;
  b.box(-12.94, 2.5, -9, 3, 5.48, 18, '#e9c679');
  b.box(-11.05, 1.56, 0.04, 6.72, 3.23, 0.1, '#c69855');
  // Framed timber vestibule surround around the main sliding doors (b.glass stays unobstructed).
  b.glass(-10.77, 1.47, 0.13, 3.65, 2.84, board, 4);
  for (const s of [-1, 1]) {
    b.box(-10.77 + s * 1.94, 1.5, 0.18, 0.16, 3.04, 0.16, stain);
    b.box(-10.77 + s * 2.02, 1.5, 0.16, 0.04, 2.96, 0.1, stainLit);
    b.box(-10.77 + s * 0.45, 0.22, 0.28, 0.84, 0.3, 0.05, board);
    b.box(-10.77 + s * 0.45, 0.15, 0.31, 0.76, 0.14, 0.016, silver);
  }
  b.box(-10.77, 3.01, 0.22, 4.16, 0.16, 0.2, stain);
  b.box(-10.77, 3.11, 0.25, 4.26, 0.05, 0.24, stainLit);
  b.box(-10.77, 0.086, 0.36, 3.85, 0.032, 0.26, '#8a8579');
  b.box(-10.77, 0.082, 0.92, 3.4, 0.024, 0.86, '#273a34');
  for (const x of [-10.93, -10.61]) b.box(x, 1.19, 0.38, 0.038, 0.58, 0.062, silver);

  // Portico concrete apron, side walk & curb edge.
  b.box(corner, 0.01, 2.35, 7.55, 0.12, 5.4, '#c1b5a0');
  b.box(-14.99, -0.012, -7.6, 2.03, 0.13, 23.2, '#c6bda9');
  b.box(corner, 0, 5.07, 7.56, 0.15, 0.13, cream);
  b.box(corner, 0.072, 5.07, 7.58, 0.022, 0.15, '#fff3cf');
  // Four heavy stained timber columns with concrete plinths, steel shoes, collars & high knee braces.
  for (const x of [-13.76, -8.24])
    for (const z of [0.58, 4.62]) {
      b.post(x, 3.57, z, 0.39, 7.14, stain);
      for (const y of [4.33, 6.8]) {
        b.post(x, y, z, 0.428, 0.48, bracket);
        b.post(x, y + 0.25, z, 0.45, 0.04, bracketLit);
        for (const dir of [-1, 1]) b.box(x + 0.32 * dir, y, z + 0.19, 0.056, 0.06, 0.06, iron);
      }
      // Chamfered concrete pier footing + steel post shoe.
      b.post(x, 0.22, z, 0.44, 0.42, '#51443b');
      b.box(x, 0.05, z, 0.56, 0.1, 0.56, '#847b6e');
      b.post(x, 0.45, z, 0.47, 0.055, bracket);
      // Heavy diagonal timber knee braces under the lower girder (bottom y ~ 3.45m, well above pedestrian height).
      const ix = x < corner ? 1 : -1;
      const iz = z < 2.6 ? 1 : -1;
      b.box(x + ix * 0.48, 3.84, z, 0.16, 1.12, 0.16, stain, 0, 0, -ix * 0.78);
      b.box(x, 3.84, z + iz * 0.48, 0.16, 1.12, 0.16, stain, 0, iz * 0.78, 0);
    }
  // Heavy timber girders, bolted teal steel gusset plates & upper gable truss tie.
  for (const y of [4.32, 6.89]) {
    for (const x of [-13.76, -8.24]) b.box(x, y, 2.58, 0.285, 0.46, 4.2, stain);
    for (const z of [0.58, 4.62]) b.box(corner, y, z, 5.63, 0.46, 0.27, stain);
    for (const x of [-13.76, -8.24]) {
      b.box(x, y, 4.771, 1.12, 0.36, 0.052, bracket);
      b.box(x - 0.15, y, 4.39, 0.058, 0.38, 0.95, bracket);
    }
  }
  // Open timber truss king post, ridge beam & diagonal web struts beneath the portico roof.
  b.box(corner, 8.76, 2.13, 0.26, 0.28, 6.32, stainShade);
  for (const z of [0.58, 4.62]) {
    b.box(corner, 7.82, z, 0.22, 1.72, 0.22, stain);
    b.box(corner, 7.05, z, 0.34, 0.28, 0.3, bracket);
    for (const s of [-1, 1]) {
      b.box(corner + s * 0.88, 7.62, z, 0.14, 1.48, 0.14, stainLit, 0, 0, -s * 0.84);
    }
  }
  const pitch = Math.atan2(1.87, 3.35);
  for (const side of [-1, 1]) {
    b.box(corner + side * 1.67, 7.95, 2.13, 3.98, 0.2, 6.21, '#403833', 0, 0, -side * pitch);
    // Layered front rake bargeboard & outer drip cap.
    b.box(corner + side * 1.67, 7.83, 5.26, 4, 0.21, 0.19, stain, 0, 0, -side * pitch);
    b.box(corner + side * 1.67, 7.94, 5.3, 4.06, 0.05, 0.22, stainLit, 0, 0, -side * pitch);
    // Eave fascia & standing-seam roof ribs along the portico slopes.
    b.box(corner + side * 3.42, 6.95, 2.13, 0.11, 0.24, 6.22, stain);
    for (let i = 0; i < 8; i++) {
      const rz = -0.62 + i * 0.76;
      b.box(corner + side * 1.67, 7.76, rz, 3.93, 0.13, 0.14, stain, 0, 0, -side * pitch);
      b.box(corner + side * 1.67, 8.07, rz, 3.88, 0.036, 0.04, '#564d46', 0, 0, -side * pitch);
    }
  }
  // Metal ridge cap crowning the portico roof.
  b.box(corner, 8.95, 2.13, 0.34, 0.1, 6.32, '#5a524b');
  b.box(corner, 9.01, 2.13, 0.16, 0.045, 6.36, '#7b736b');

  // Horizontal golden cedar gable boards tucked inside the front gable peak.
  for (let i = 0; i < 18; i++)
    b.box(corner, 7.08 + i * 0.094, 4.91, 6.38 - 0.35 * i, 0.098, 0.115, i % 3 === 0 ? '#dfb06d' : '#e7b975');
  for (const u of [-1.37, 1.37]) {
    b.post(corner + u, 6.27, 4.92, 0.03, 0.96, iron);
    b.post(-13.95, 6.27, 2.55 + u, 0.03, 0.96, iron);
    b.box(corner + u, 6.72, 4.92, 0.1, 0.08, 0.1, bracket);
    b.box(-13.95, 6.72, 2.55 + u, 0.1, 0.08, 0.1, bracket);
  }
  // Framed hanging signboards on west (Purvis) and south (parking court) faces.
  const side = b.root.matrix.clone().multiply(new T.Matrix4().makeRotationY(-Math.PI / 2));
  b.box(-13.98, 5.73, 2.55, 0.17, 1.03, 3.85, board);
  b.box(-13.98, 5.18, 2.55, 0.21, 0.075, 3.96, boardLit);
  b.box(-13.98, 6.49, 2.55, 0.17, 0.48, 3.04, board);
  b.box(-13.98, 6.76, 2.55, 0.21, 0.065, 3.16, boardLit);
  signs.add(side, 2.55, 6.49, 14.08, 3.04, 0.48, 'S A L T S P R I N G', board, cream, 'bold 64px Georgia');
  signs.add(side, 2.55, 5.73, 14.08, 3.85, 1.04, 'THRIFTY FOODS', board, white, '900 73px Georgia');
  b.box(corner, 5.7, 4.95, 3.39, 1.36, 0.15, board);
  b.box(corner, 6.41, 4.95, 3.52, 0.075, 0.19, boardLit);
  b.box(corner, 4.99, 4.95, 3.52, 0.075, 0.19, boardLit);
  for (const [y, text] of [
    [6.02, 'THRIFTY'],
    [5.39, 'FOODS'],
  ] as const)
    signs.add(b.root.matrix, corner, y, 5.04, 3.3, 0.66, text, board, cream, '900 82px Georgia');

  // Nursery tables, hanging baskets and crafted timber bench on the walk.
  for (const [u, z] of [
    [-13, 1.4],
    [-6.14, 1.04],
    [-2.41, 1.04],
    [6, 1.04],
    [9.3, 1.04],
  ]) {
    for (const s of [-1, 1]) b.post(u + 1.23 * s, 0.99, z, 0.055, 1.96, iron);
    for (let j = 0; j < 3; j++) {
      b.box(u, 0.29 + j * 0.66, z, 2.56, 0.07, 0.75, iron);
      for (let i = 0; i < 6; i++) {
        const x = u + (i - 2.5) * 0.398,
          y = 0.44 + j * 0.66;
        b.post(x, y, z, 0.31, 0.29, '#44372a');
        b.shrub(x, y + 0.24, z, 0.49, 0.49, 0.56, i % 2 ? '#327438' : '#577d2d');
        b.flower(
          x,
          y + 0.36,
          z + 0.16,
          0.3,
          0.24,
          0.28,
          ['#f3d368', '#f8eff3', '#dc5057', '#ca6da6'][(j + i) % 4],
        );
      }
    }
  }
  for (const u of [-13.28, -8.74]) {
    b.post(u, 3.44, 3.99, 0.023, 1.59, iron);
    b.planter(u, 2.14, 3.99, 0.43);
    b.planter(u, 0.1, 4.7, 0.55);
  }
  // Slatted park bench with cast-iron frames & armrests.
  for (const y of [0.55, 0.91, 1.09]) b.box(-11.49, y, 4.02, 1.81, 0.11, y === 0.55 ? 0.57 : 0.11, timber);
  for (const x of [-12.18, -10.8]) {
    b.box(x, 0.31, 4, 0.14, 0.46, 0.54, iron);
    b.box(x, 0.72, 4.08, 0.075, 0.06, 0.58, iron);
    b.add(CORBEL_GEO, x, 0.85, 3.94, 0.065, 0.45, 0.18, iron);
  }
  for (const x of [-15.47, -14.8]) {
    for (const v of [1.1, 2, 2.9, 3.8]) b.post(x, 0.43, v, 0.06, 0.84, iron);
    b.box(x, 0.86, 2.44, 0.063, 0.067, 2.78, iron);
  }
  // Parking-lot traffic marking.
  b.box(-10, 0.002, 8.54, 3.43, 0.017, 0.34, white);
  for (const s of [-1, 1]) b.box(-11.3, 0.002, 8.54 + s * 0.38, 1.49, 0.018, 0.28, white, -s * 0.55);
}

// Four illustrated panels along the flower terrace, drawn into one atlas cell.
// The exposed spaces between panels reveal the timber rail behind them.
export function gardenPanels(c: CanvasRenderingContext2D) {
  for (let j = 0; j < 4; j++) {
    c.save();
    c.translate(-192 + j * 128, 0);
    c.fillStyle = ['#e0d5b4', '#e7d5af', '#e7e1cc', '#53432f'][j];
    c.fillRect(-54, -46, 108, 92);
    c.strokeStyle = '#887557';
    c.strokeRect(-53, -45, 106, 90);
    if (j === 1 || j === 2) {
      // A small island silhouette and a street grid, like the historical maps.
      c.fillStyle = j === 1 ? '#a59f71' : '#639587';
      c.beginPath();
      for (let i = 0; i < 42; i++) {
        const t = (i * Math.PI) / 21,
          u = Math.cos(t) * (1 + 0.14 * Math.sin(6 * t)),
          v = Math.sin(t) * (1 + 0.12 * Math.cos(7 * t));
        c.lineTo(j === 1 ? u * 17 + v * 19 : u * 38, v * 28);
      }
      c.fill();
      c.clip();
      c.strokeStyle = '#fbefd7';
      c.lineWidth = 1.3;
      for (let i = -3; i <= 3; i++) {
        c.beginPath();
        c.moveTo(i * 12 - 9, -32);
        c.lineTo(i * 12 + 11, 31);
        c.moveTo(-43, i * 14 + 11);
        c.lineTo(44, i * 14 - 10);
        c.stroke();
      }
    } else {
      for (let i = 0; i < 22; i++) {
        const x = 32 * Math.sin(i * 2.4) * Math.sqrt(i / 22),
          y = 16 * Math.cos(i * 2.4) * Math.sqrt(i / 22) - 9;
        c.strokeStyle = '#496543';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x * 0.33, 25);
        c.stroke();
        for (let a = 0; a < 6; a++) {
          c.fillStyle = ['#95455c', '#ffe3bf', '#b95938', '#e6b048'][i % 4];
          c.beginPath();
          c.arc(x + 3 * Math.cos(a * 1.04), y + 3 * Math.sin(a * 1.04), 2.5, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.textAlign = 'center';
      c.fillStyle = j ? '#fff0d1' : '#304e3d';
      c.font = 'italic 15px Georgia';
      c.fillText(j ? 'Floral Arrangements' : 'flowers', 0, 37, 96);
    }
    c.restore();
  }
}
