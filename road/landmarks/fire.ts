import { sites } from '../places.ts';
import { circle, lettering, opening, type Joinery } from './joinery.ts';
import { flag, rectangle, type Landmark } from './site.ts';

// Fulford's fire hall. The survey gives its size, height and flat roof. The
// arrangement of the front is our own, in the island department's red and white.
const block = '#d8d3c6', red = '#a3211d', white = '#eeece5', steel = '#b9bdbd', black = '#1d2022';

// A pumper, nose towards +z.
export function engine(j: Joinery, x: number, y: number, z: number, yaw: number) {
  j.at(x, y, z, yaw, () => {
    const wide = 2.45;
    j.box('plain', '#2a2d2f', 0, 0.72, -0.2, 1.5, 0.35, 8.2);
    // Body with roller shutters, hose bed and a ladder on top.
    j.box('plain', red, 0, 1.75, -2.3, wide, 1.9, 4.3);
    j.box('plain', white, 0, 1.18, -2.3, wide + 0.02, 0.24, 4.32);
    for (const s of [-1, 1]) {
      for (const v of [-3.75, -2.35, -0.95]) for (let i = 0; i < 7; i++) j.box('metal', steel, s * (wide / 2 + 0.01), 1.45 + i * 0.16, v, 0.03, 0.145, 1.15);
      for (const v of [3.05, -2.75]) {
        j.at(s * 1.06, 0.52, v, (s * Math.PI) / 2, () => {
          j.panel('plain', black, circle(0, 0, 0.52, 20), 0.18, [], 0.36);
          j.panel('metal', '#d6d8d6', circle(0, 0, 0.29, 16), 0.19);
          j.panel('plain', '#8c908f', circle(0, 0, 0.11, 10), 0.22, [], 0.05);
        });
        j.box('plain', '#2a2d2f', s * 1.2, 1.12, v, 0.12, 0.12, 1.3);
      }
      j.box('plain', '#c9a227', s * (wide / 2 + 0.02), 0.94, -0.2, 0.02, 0.08, 8);
      j.box('plain', white, s * 0.75, 2.86, -2.3, 0.05, 0.14, 4.2);
      j.box('metal', steel, s * 1.42, 2.35, 3.15, 0.1, 0.42, 0.22);
      j.beam('#33373a', [s * 1.2, 2.45, 2.9], [s * 1.42, 2.4, 3.15], 0.04);
    }
    for (let i = 0; i < 12; i++) j.box('metal', steel, 0, 2.84, -4.2 + i * 0.35, 1.5, 0.04, 0.05);
    j.box('metal', steel, 0, 1.55, 0.1, wide + 0.03, 1.4, 0.5);
    for (const s of [-1, 1]) for (const [u, v] of [[0.0, 1.3], [0.12, 1.7], [-0.12, 1.75]]) j.at(s * (wide / 2 + 0.03), v, 0.1 + u, (s * Math.PI) / 2, () => j.panel('plain', '#454a4c', circle(0, 0, 0.08, 10), 0.03));
    // Crew cab.
    j.box('plain', red, 0, 1.4, 1.75, wide, 1.3, 2.6);
    j.box('plain', white, 0, 1.18, 1.75, wide + 0.02, 0.24, 2.62);
    j.box('plain', red, 0, 2.62, 1.6, wide - 0.1, 0.16, 2.3);
    j.face('glass', '#11171b', [-1.1, 2.02, 2.98], [1.1, 2.02, 2.98], [1.05, 2.56, 2.72], [-1.05, 2.56, 2.72]);
    for (const s of [-1, 1]) {
      for (const [a, b] of [[0.55, 1.45], [1.65, 2.75]]) j.at(s * (wide / 2 - 0.03), 0, (a + b) / 2, (s * Math.PI) / 2, () => j.panel('glass', '#11171b', opening(0, 2.03, b - a, 0.52), 0));
      for (const v of [0.5, 1.55, 2.82]) j.box('plain', red, s * (wide / 2 - 0.05), 2.3, v, 0.08, 0.56, 0.12);
    }
    // Bonnet, grille, bumper and lights.
    j.box('plain', red, 0, 1.45, 3.55, 1.75, 0.95, 1.25);
    j.box('metal', steel, 0, 1.4, 4.19, 1, 0.75, 0.05);
    for (let i = 0; i < 6; i++) j.box('plain', '#3a3e40', 0, 1.12 + i * 0.12, 4.22, 0.9, 0.035, 0.02);
    j.box('metal', '#d9dbda', 0, 0.72, 4.42, wide, 0.34, 0.32);
    for (const s of [-1, 1]) {
      j.box('plain', '#f4f2e4', s * 0.72, 1.35, 4.2, 0.26, 0.22, 0.05);
      j.box('plain', '#d92a20', s * 0.75, 2.8, 2.35, 0.75, 0.2, 0.3);
      j.box('plain', red, s * 1.05, 1.12, 3.05, 0.32, 0.18, 1.25);
    }
  });
}

export const fire: Landmark = {
  ...sites.fire,
  yards: [rectangle(-27, -8, 7, 36)],
  build({ j, y, solid, shrub, car }) {
    const front = 11.5, h = 4.15, bays = [-17.4, -12.7, -8];
    j.box('plain', '#a6a39a', -10.1, -0.5, 5.75, 20.4, 1.1, 11.7);
    // Three bays with the middle one open, a door and the office window.
    j.at(0, 0, front, 0, () => {
      j.panel('laps', block, [[-20.2, 0], [0, 0], [0, h], [-20.2, h]], 0, bays.map((x) => opening(x, 0.04, 3.7, 3.3)), 0.3);
      for (const x of [bays[0], bays[2]]) {
        for (let i = 0; i < 5; i++) {
          j.box('plain', i === 3 ? '#dfddd5' : white, x, 0.36 + i * 0.66, -0.2, 3.7, 0.63, 0.06);
          for (let k = 0; k < 4; k++) if (i === 3) j.panel('glass', '#2a363c', opening(x - 1.35 + k * 0.9, 0.16 + i * 0.66, 0.68, 0.4), -0.16);
        }
      }
      for (const x of bays) j.panel('plain', red, opening(x, 0, 3.98, 3.46), 0.05, [opening(x, 0, 3.7, 3.3)], 0.06);
      // Inside the open bay.
      const [, x] = bays;
      j.face('plain', '#b8b5ac', [x - 1.9, 0.05, -0.3], [x + 1.9, 0.05, -0.3], [x + 1.9, 0.05, -10.6], [x - 1.9, 0.05, -10.6]);
      for (const s of [-1, 1]) j.face('plain', '#827f77', [x + s * 1.9, 0, -0.3], [x + s * 1.9, 3.5, -0.3], [x + s * 1.9, 3.5, -10.6], [x + s * 1.9, 0, -10.6]);
      j.face('plain', '#6e6b64', [x - 1.9, 0, -10.6], [x + 1.9, 0, -10.6], [x + 1.9, 3.5, -10.6], [x - 1.9, 3.5, -10.6]);
      j.face('plain', '#54524d', [x - 1.9, 3.5, -0.3], [x + 1.9, 3.5, -0.3], [x + 1.9, 3.5, -10.6], [x - 1.9, 3.5, -10.6]);
      j.panel('plain', white, opening(-4.55, 0.04, 1.2, 2.2), 0.07, [opening(-4.55, 0.04, 0.95, 2.08)], 0.08);
      j.panel('plain', red, opening(-4.55, 0.04, 0.95, 2.08), 0.03);
      j.panel('glass', '#2a363c', opening(-4.55, 1.2, 0.5, 0.75), 0.05);
      j.window(-2.05, 0.95, 2, 1.25, { across: 3, down: 1, trim: white });
      for (const x of [-15.05, -10.35, -5.6]) { j.box('plain', '#3b3f41', x, 3.02, 0.2, 0.3, 0.16, 0.36); j.box('plain', '#f2e8c8', x, 2.93, 0.22, 0.22, 0.03, 0.26); }
    });
    for (const [x, turn] of [[-20.2, -1], [0, 1]]) j.at(x, 0, 5.75, (turn * Math.PI) / 2, () => {
      j.panel('laps', block, opening(0, 0, 11.5, h), 0);
      for (const u of [-2.6, 2.6]) j.window(u, 1.5, 1.5, 1, { across: 2, down: 1, trim: white });
    });
    j.at(-10.1, 0, 0, Math.PI, () => { j.panel('laps', block, opening(0, 0, 20.2, h), 0); j.window(6, 1.6, 1.5, 0.9, { trim: white, down: 1 }); });
    // A red fascia runs round the flat roof.
    j.box('plain', '#76787a', -10.1, h - 0.06, 5.75, 20, 0.1, 11.3);
    for (const [x, z, w, d] of [[-10.1, front + 0.12, 20.9, 0.3], [-10.1, -0.12, 20.9, 0.3], [-20.4, 5.75, 0.3, 11.9], [0.2, 5.75, 0.3, 11.9]]) {
      j.box('metal', red, x, h - 0.02, z, w, 0.8, d);
      j.box('plain', white, x, h + 0.41, z, w + 0.06, 0.07, d + 0.06);
    }
    j.box('metal', steel, -5, h + 0.35, 3.4, 1.4, 0.8, 1.2);
    j.box('plain', '#c8cac8', -18.9, h + 3, 1.2, 0.07, 6.2, 0.07);
    j.box('plain', '#c8cac8', -18.9, h + 5.4, 1.2, 1.1, 0.04, 0.04);
    // The siren on its bracket.
    j.spire('plain', red, -1.2, h + 0.4, 9.6, 10, 0.2, 0.2, 0.8);
    j.spire('plain', red, -1.2, h + 1.2, 9.6, 10, 0.5, 0.18, 0.3);

    // The apron, with the first engine half out of its bay.
    for (const x of [-20, -15.05, -10.35, -5.75]) j.box('plain', '#d9b32c', x, 0.45, front + 0.55, 0.16, 1.1, 0.16);
    engine(j, bays[1], 0.05, 11.7, 0);
    // The survey found these standing behind the hall.
    j.box('metal', '#7f3b33', -16, 1.35, -2.8, 6, 2.6, 2.44);
    j.box('metal', '#d2cfc4', -7.5, 1.2, -2.6, 3, 2.4, 2.2);
    car(-1.6, 23, '#a3211d', Math.PI, 'pickup');
    car(3.4, 13.5, '#d8d6cf', Math.PI, 'trail');

    // Hydrant, and the fire danger dial by the road.
    const hx = 2.6, hz = 21, hy = y(hx, hz);
    j.spire('plain', red, hx, hy, hz, 10, 0.16, 0.14, 0.62);
    j.spire('plain', white, hx, hy + 0.62, hz, 10, 0.17, 0.05, 0.16);
    j.box('plain', white, hx, hy + 0.45, hz, 0.46, 0.13, 0.13);
    const sx = -21.8, sz = 29.6, sy = y(sx, sz);
    for (const s of [-1, 1]) j.box('plain', '#7a6b56', sx + s * 1.25, sy + 0.9, sz, 0.16, 2.2, 0.16);
    j.box('plain', '#7a6b56', sx, sy + 1.22, sz, 2.9, 0.16, 0.14);
    ['#3f7fbf', '#4c9a49', '#e8c432', '#e0822a', '#c62f26'].forEach((colour, i) => {
      const wedge: [number, number][] = [];
      for (let k = 0; k <= 5; k++) { const a = Math.PI - ((i + k / 5) * Math.PI) / 5; wedge.push([sx + Math.cos(a) * 1.25, sy + 1.32 + Math.sin(a) * 1.25]); }
      for (let k = 5; k >= 0; k--) { const a = Math.PI - ((i + k / 5) * Math.PI) / 5; wedge.push([sx + Math.cos(a) * 0.42, sy + 1.32 + Math.sin(a) * 0.42]); }
      j.panel('plain', colour, wedge, sz + 0.06, [], 0.08);
    });
    j.panel('plain', white, [...Array.from({ length: 13 }, (_, k): [number, number] => [sx + Math.cos((k / 12) * Math.PI) * 1.36, sy + 1.3 + Math.sin((k / 12) * Math.PI) * 1.36])], sz + 0.03, [], 0.05);
    j.beam(black, [sx, sy + 1.36, sz + 0.1], [sx - 0.62, sy + 2.2, sz + 0.1], 0.06, 0.02);
    for (const [u, v, s] of [[1.4, 10.4, 0.9], [1.3, 8, 1.1], [1.4, 5, 1]]) shrub(u, v, s * 1.3, s, '#48602f');
    solid(-20.2, 0, 0, front, h);
    solid(-19, -4, -13, -1.6, 2.6);
    solid(-9, -3.7, -6, -1.5, 2.4);
    solid(bays[1] - 1.25, front, bays[1] + 1.25, 16.3, 2.7);
  },
  finish(place, y) {
    const name = lettering(place, 13, 0.6, 90, (c, w, h) => {
      c.fillStyle = '#f5f2ea';
      c.font = '700 .44px Inter, Arial, sans-serif';
      c.fillText('FULFORD FIRE HALL', w / 2, h * 0.54);
    });
    name.position.set(-10.1, 4.13, 11.785);
    const dial = lettering(place, 2.7, 0.24, 160, (c, w, h) => {
      c.fillStyle = '#f2efe6'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#23262a'; c.font = '700 .15px Inter, Arial, sans-serif'; c.fillText('FIRE DANGER RATING', w / 2, h * 0.54);
    });
    dial.position.set(-21.8, y(-21.8, 29.6) + 1.06, 29.7);
    flag(place, 1.2, y(1.2, 14), 14, 8);
  },
};
