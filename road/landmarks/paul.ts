import { sites } from '../places.ts';
import { circle, opening, type Joinery } from './joinery.ts';
import { rectangle, type Landmark } from './site.ts';

// St Paul's, the fieldstone church above the head of Fulford Harbour.
const white = '#efede6', stone = '#dcd7cd', shake = '#6d5a4b', dark = '#2b2d2e';

function lancetLight(j: Joinery, x: number, y: number, w: number, h: number) {
  j.window(x, y, w, h, { arch: w * 1.05, across: 2, down: 5, trim: white, casing: 0.07, glass: '#46535a' });
}

export const paul: Landmark = {
  ...sites.paul,
  yards: [rectangle(-2, -2, 10, 24)],
  build({ j, y, solid, shrub }) {
    const x = 3.5, eave = 4.8, ridge = 9.2, front = 11.6;
    j.box('stone', '#a8a49b', x, -0.7, 5.8, 7.24, 1.8, 11.84);
    for (const [z, turn] of [[front, 0], [0, Math.PI]]) j.at(x, 0, z, turn, () =>
      j.panel('stone', stone, [[-3.5, -0.4], [3.5, -0.4], [3.5, eave], [0, ridge], [-3.5, eave]], 0));
    for (const [side, turn] of [[0, -1], [7, 1]]) j.at(side, 0, 5.8, (turn * Math.PI) / 2, () => {
      j.panel('stone', stone, opening(0, -0.4, 11.6, eave + 0.4), 0);
      for (const u of [-3.6, 0, 3.6]) lancetLight(j, u, 1.35, 0.72, 2.55);
    });
    j.gable('shingles', shake, x, 0, front, 3.5, eave, ridge, white, 0.38, 0.32, 0.13);
    // Squared quoins at the corners.
    for (const u of [0.02, 6.98]) for (let i = 0; i < 13; i++) j.box('plain', ['#a9a297', '#b7afa2', '#9c988f'][i % 3], u, i * 0.38 - 0.1, front - 0.12, 0.09, 0.34, i % 2 ? 0.5 : 0.3);
    j.at(x, 0, front, 0, () => {
      for (const s of [-1, 1]) lancetLight(j, s * 2.35, 1.15, 0.9, 3.05);
      // The wheel window: eight white spokes in a stone ring.
      const cy = 6.15;
      for (let i = 0; i < 20; i++) j.at(0, cy, 0, 0, () => {
        const a = (i / 20) * Math.PI * 2, b = ((i + 0.9) / 20) * Math.PI * 2, tone = ['#8f8a82', '#a59d92', '#998f88'][i % 3];
        j.panel('plain', tone, [[Math.cos(a) * 0.72, Math.sin(a) * 0.72], [Math.cos(a) * 0.95, Math.sin(a) * 0.95], [Math.cos(b) * 0.95, Math.sin(b) * 0.95], [Math.cos(b) * 0.72, Math.sin(b) * 0.72]], 0.06, [], 0.06);
      });
      j.panel('glass', '#4b5a63', circle(0, cy, 0.7), 0.02);
      j.panel('plain', white, circle(0, cy, 0.72), 0.05, [circle(0, cy, 0.64)], 0.04);
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; j.beam(white, [Math.cos(a) * 0.66, cy + Math.sin(a) * 0.66, 0.045], [-Math.cos(a) * 0.66, cy - Math.sin(a) * 0.66, 0.045], 0.035); }
      j.panel('plain', white, circle(0, cy, 0.1, 12), 0.075);
    });
    // Stone porch with a pointed arch over strap-hinged doors.
    const deep = 12.9;
    for (const s of [-1, 1]) j.at(x + s * 1.6, 0, 12.25, (s * Math.PI) / 2, () => j.panel('stone', stone, opening(0, -0.4, 1.3, 2.95), 0));
    j.at(x, 0, deep, 0, () => {
      j.panel('stone', stone, [[-1.6, -0.4], [1.6, -0.4], [1.6, 2.55], [0, 4.45], [-1.6, 2.55]], 0, [opening(0, 0.2, 1.9, 3.1, 1.15)], 0.22);
      j.panel('stone', '#e4d9c6', opening(0, 0.2, 1.9, 3.1, 1.15), -0.2);
      j.panel('plain', white, opening(0, 0.2, 1.84, 2.02), -0.12, [], 0.06);
      j.box('plain', '#55585a', 0, 1.2, -0.115, 0.02, 2, 0.02);
      for (const s of [-1, 1]) {
        for (const v of [0.55, 1.75]) j.box('plain', dark, s * 0.6, v, -0.1, 0.6, 0.055, 0.025);
        for (let i = 1; i < 4; i++) j.box('plain', '#cfcdc6', s * i * 0.23, 1.2, -0.117, 0.01, 2, 0.01);
      }
      j.box('plain', dark, 0.12, 1.15, -0.08, 0.05, 0.16, 0.06);
    });
    j.gable('shingles', shake, x, 11.8, deep, 1.6, 2.55, 4.45, white, 0.26, 0.2, 0.1);
    // Open octagonal belfry under a flared roof.
    const z = 10.3;
    j.box('plain', white, x, 9.05, z, 1.4, 1.7, 1.4);
    j.box('plain', white, x, 9.93, z, 1.66, 0.12, 1.66);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2, b = ((i + 1.5) / 8) * Math.PI * 2, r = 0.68;
      const p = [x + Math.sin(a) * r, z + Math.cos(a) * r], q = [x + Math.sin(b) * r, z + Math.cos(b) * r];
      j.box('plain', white, p[0], 10.7, p[1], 0.11, 1.5, 0.11);
      j.beam(white, [p[0], 10.42, p[1]], [q[0], 10.42, q[1]], 0.06, 0.08);
      // Small brackets make an arch of each opening.
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      j.beam(white, [p[0], 11.02, p[1]], [m[0], 11.34, m[1]], 0.06);
      j.beam(white, [q[0], 11.02, q[1]], [m[0], 11.34, m[1]], 0.06);
      j.beam(white, [p[0], 11.4, p[1]], [q[0], 11.4, q[1]], 0.09, 0.14);
    }
    j.spire('metal', '#8a6b38', x, 10.45, z, 10, 0.3, 0.15, 0.42);
    j.spire('slates', '#4a4340', x, 11.45, z, 8, 0.95, 0.52, 0.42);
    j.spire('slates', '#4a4340', x, 11.87, z, 8, 0.52, 0.03, 1.15);
    j.cross(white, x, 12.95, z, 0.95);

    // The low terrace, its rail, two plaques and a bench.
    const low = Math.min(y(-1, 17.2), y(8, 17.2), -0.5) - 0.3;
    j.box('stone', '#b0ada5', x, low / 2 - 0.02, 14.9, 9.6, -low, 4.4);
    j.box('plain', '#8f8d86', x, 0.02, 14.9, 9.7, 0.08, 4.5);
    for (const u of [2.6, 3.7]) j.box('plain', '#6f7374', u, -0.38, 17.14, 0.75, 0.4, 0.05);
    j.rail('#4a4d4e', [[-1.1, 0.05, 13.2], [-1.1, 0.05, 17], [1.3, 0.05, 17], [3.7, 0.05, 17], [6.1, 0.05, 17], [8.1, 0.05, 17]], 1);
    for (const u of [5.55, 6.75]) j.box('plain', dark, u, 0.3, 13.25, 0.07, 0.5, 0.45);
    j.box('plain', '#6d5138', 6.15, 0.52, 13.25, 1.5, 0.06, 0.45);
    j.box('plain', '#6d5138', 6.15, 0.82, 13.03, 1.5, 0.3, 0.05);
    for (const [u, v, s] of [[-1.6, 10.5, 1.4], [-1.8, 7.6, 1.7], [-1.7, 4.4, 1.5]]) shrub(u, v, s * 1.2, s, '#46602f');
    solid(0, 0, 7, front, 9);
    solid(1.9, front, 5.1, deep, 4);
  },
};
