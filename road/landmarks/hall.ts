import { sites } from '../places.ts';
import { circle, lettering, opening, type Joinery } from './joinery.ts';
import { flag, rectangle, steps, type Landmark } from './site.ts';

// Fulford Community Hall, as it stands beside the road in barn red.
const red = '#8e2a24', trim = '#eeebe3', roof = '#8f9294', door = '#a5281f', concrete = '#a5a299', black = '#24282a';

function hallDoor(j: Joinery, x: number, y: number, w: number, h: number, double = true) {
  j.panel('plain', trim, opening(x, y, w + 0.3, h + 0.16), 0.07, [opening(x, y, w, h)], 0.08);
  j.panel('plain', door, opening(x, y, w, h), 0.03);
  if (double) j.box('plain', '#5e1713', x, y + h / 2, 0.035, 0.025, h, 0.02);
  for (const s of double ? [-1, 1] : [1]) j.box('metal', '#c4c4bd', x + s * (double ? 0.1 : w * 0.38), y + 1.02, 0.07, 0.04, 0.2, 0.06);
}
// Two tall sashes side by side, twelve panes each.
function pair(j: Joinery, x: number, y: number, w: number, h: number, down: number) {
  for (const s of [-1, 1]) j.window(x + s * (w / 4 + 0.03), y, w / 2 - 0.09, h, { across: 3, down, trim, casing: 0.1, sill: false });
  j.box('plain', trim, x, y - 0.07, 0.09, w + 0.3, 0.1, 0.18);
}

export const hall: Landmark = {
  ...sites.hall,
  yards: [rectangle(-9, -21, 46, 5.5)],
  build({ j, shrub, car, solid }) {
    // Concrete footings carry the walls where the lot falls away to the east.
    j.box('plain', concrete, 18.5, -0.9, -7.7, 37.1, 2.3, 15.5);
    // Roadside wall: the hall between its two lean-tos, under one line of eaves.
    j.panel('laps', red, [[0, 0.2], [37, 0.2], [37, 4.45], [32.5, 6.1], [6.5, 6.1], [0, 4.05]], 0);
    j.at(18.5, 0, -15.4, Math.PI, () => j.panel('laps', red, [[-18.5, 0.2], [18.5, 0.2], [18.5, 4.05], [12, 6.1], [-14, 6.1], [-18.5, 4.45]], 0));
    j.at(0, 0, -7.7, -Math.PI / 2, () => {
      j.panel('laps', red, opening(0, 0.2, 15.4, 3.85), 0);
      j.window(-5.2, 1.15, 0.95, 1.5, { across: 3, down: 3, trim });
    });
    j.at(37, 0, -7.7, Math.PI / 2, () => {
      j.panel('laps', red, opening(0, -0.9, 15.4, 5.35), 0);
      j.window(5.6, 1.1, 0.95, 1.5, { across: 3, down: 3, trim });
    });
    // The hall's own gables rise above the lean-tos.
    for (const [x, turn] of [[6.5, -1], [32.5, 1]]) j.at(x, 0, -7.7, (turn * Math.PI) / 2, () => {
      j.panel('battens', red, [[-7.7, 5.6], [7.7, 5.6], [7.7, 6.1], [0, 10.4], [-7.7, 6.1]], 0);
      // A louvred vent under the peak.
      j.panel('plain', trim, opening(0, 7.35, 1.05, 1.7), 0.07, [opening(0, 7.47, 0.8, 1.45)], 0.08);
      for (let i = 0; i < 9; i++) j.face('plain', red, [-0.4, 7.47 + i * 0.16, 0.06], [0.4, 7.47 + i * 0.16, 0.06], [0.4, 7.63 + i * 0.16, 0.01], [-0.4, 7.63 + i * 0.16, 0.01]);
    });
    j.at(19.5, 0, -7.7, Math.PI / 2, () => j.gable('metal', roof, 0, -13, 13, 7.7, 6.1, 10.4, trim, 0.55, 0.75, 0.12));
    // Snow rails along the road side of the roof.
    for (const t of [0.12, 0.42]) j.box('plain', '#c9cbca', 19.5, 6.1 + 4.3 * t + 0.22, -7.7 * t, 26.6, 0.07, 0.07);
    // Lean-to roofs.
    const lean = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, colour = roof, finish: 'metal' | 'slates' = 'metal') => {
      j.face(finish, colour, [x0, y0 + 0.13, z1], [x1, y1 + 0.13, z1], [x1, y1 + 0.13, z0], [x0, y0 + 0.13, z0]);
      j.face('plain', trim, [x0, y0, z1], [x1, y1, z1], [x1, y1, z0], [x0, y0, z0]);
      for (const z of [z0, z1]) j.beam(trim, [x0, y0 + 0.02, z], [x1, y1 + 0.02, z], 0.06, 0.28);
      j.box('plain', trim, y0 < y1 ? x0 : x1, Math.min(y0, y1) + 0.03, (z0 + z1) / 2, 0.06, 0.22, z1 - z0);
    };
    lean(-0.6, 3.92, 6.6, 6.2, -15.9, 0.55);
    lean(32.4, 6.16, 37.55, 4.27, -15.9, 0.55);
    // The kitchen at the back.
    j.box('laps', red, 16.5, 1.8, -17.4, 13, 4, 4.1);
    j.face('metal', roof, [9.7, 4.75, -15.3], [23.3, 4.75, -15.3], [23.3, 3.95, -19.9], [9.7, 3.95, -19.9]);
    // A shingled annex steps down to the east, with a skylight in its roof.
    j.box('laps', red, 40.4, -0.1, -8.85, 6.8, 2.2, 7.5);
    j.panel('laps', red, [[37, 0.9], [43.8, 0.9], [37, 3.6]], -5.1);
    j.at(37, 0, -12.6, Math.PI, () => j.panel('laps', red, [[0, 0.9], [-6.8, 0.9], [0, 3.6]], 0));
    lean(36.95, 3.72, 44.4, 0.75, -13, -4.7, '#5d6064', 'slates');
    j.box('plain', '#d9dad6', 40.2, 2.62, -8.6, 1.3, 0.16, 1);
    j.at(40.4, 0, -5.1, 0, () => j.window(1.4, 0.05, 1.3, 0.85, { across: 2, down: 1, trim }));

    // Corner boards, downpipes and the water table.
    for (const x of [0.09, 36.91]) j.box('plain', trim, x, x < 1 ? 2.05 : 1.9, 0.03, 0.22, x < 1 ? 3.9 : 5.1, 0.08);
    j.box('plain', trim, -0.03, 2.05, -0.1, 0.08, 3.9, 0.22);
    for (const x of [6.55, 32.45]) {
      j.box('plain', '#5d1d19', x, 3.1, 0.1, 0.09, 5.8, 0.09);
      j.box('plain', red, x, 3.1, 0.02, 0.3, 5.8, 0.05);
    }
    j.box('plain', '#e2dfd6', 19.5, 5.98, 0.6, 27.4, 0.13, 0.13);

    // Windows and doors along the road, left to right.
    j.window(1.75, 1.05, 1.3, 1.95, { across: 3, down: 4, trim });
    j.window(5.55, 3.95, 0.72, 1.25, { across: 2, down: 3, trim });
    j.window(8.5, 3.6, 0.95, 1.5, { across: 3, down: 3, trim });
    pair(j, 13.5, 3.35, 2.1, 1.15, 2);
    hallDoor(j, 13.5, 0.75, 1.75, 2.1);
    pair(j, 17.6, 1.95, 2, 2.75, 5);
    pair(j, 21.6, 1.95, 2, 2.75, 5);
    hallDoor(j, 25.3, 0.6, 1.5, 2.1);
    pair(j, 28.3, 2, 1.7, 2.55, 5);
    j.window(31.3, 2.45, 0.75, 1.85, { across: 2, down: 4, trim });
    hallDoor(j, 35, 0.05, 1, 2.05, false);
    j.gable('slates', '#5d6064', 35, -0.05, 0.75, 0.75, 2.35, 2.75, trim, 0.1, 0.05, 0.06);
    for (const [x, w, rise] of [[13.5, 2.4, 0.75], [25.3, 2.6, 0.6]]) {
      j.box('plain', concrete, x, rise / 2 - 0.4, 0.65, w, rise + 0.8, 1.3);
      steps(j, concrete, x, 1.3, w, 4, rise);
      for (const s of [-1, 1]) j.rail(black, [[x + s * w * 0.46, rise, 0.15], [x + s * w * 0.46, rise, 1.25], [x + s * w * 0.46, 0, 2.55]]);
    }
    for (const x of [15.2, 26.9]) j.box('plain', '#1f2224', x, 3.05, 0.2, 0.22, 0.24, 0.32);

    // West entrance, up a ramp or a few steps, under a small porch roof.
    j.at(0, 0, -3, -Math.PI / 2, () => {
      hallDoor(j, 0, 0.75, 1.8, 2.15);
      j.box('plain', concrete, 0, 0.1, 1, 3.2, 1.3, 2);
      j.at(1.55, 0, 1, Math.PI / 2, () => steps(j, concrete, 0, 0, 1.9, 4, 0.75));
      j.face('plain', concrete, [-1.6, 0.75, 0.3], [-1.6, 0.75, 2], [-9.5, 0.05, 2], [-9.5, 0.05, 0.3]);
      j.panel('plain', '#8f8c84', [[-1.6, 0.75], [-9.5, 0.05], [-9.5, -0.5], [-1.6, -0.5]], 2);
      j.rail(black, [[1.5, 0.75, 1.95], [0, 0.75, 1.95], [-1.6, 0.75, 1.95], [-4.2, 0.52, 1.95], [-6.8, 0.29, 1.95], [-9.5, 0.05, 1.95]]);
      j.rail(black, [[-1.6, 0.75, 0.3], [-4.2, 0.52, 0.3], [-6.8, 0.29, 0.3], [-9.5, 0.05, 0.3]]);
    });
    // The letterboard, with its scalloped red cap.
    j.box('plain', trim, 4.05, 3.25, 0.09, 2.5, 1.35, 0.1);
    const cap: [number, number][] = [[2.6, 3.88]];
    for (let i = 0; i <= 24; i++) {
      const t = i / 12 - 1;
      cap.push([4.05 + t * 1.42, 3.98 + 0.62 * (1 - Math.abs(t)) + 0.07 * Math.abs(Math.sin(i * Math.PI / 4))]);
    }
    cap.push([5.5, 3.88]);
    j.panel('plain', '#a4332b', cap, 0.16, [], 0.16);
    j.panel('plain', trim, circle(4.05, 4.2, 0.12, 12), 0.17);
    // Meter boxes and the wheelchair signs.
    for (const x of [1.4, 3.6]) j.box('plain', '#e6e4dd', x, 0.62, 0.03, 0.26, 0.34, 0.03);

    // Rhododendrons and salal along the wall, and a bench by the door.
    for (const [x, z, s] of [[10.6, 0.9, 1.2], [19.6, 0.8, 0.8], [23.4, 0.8, 0.9], [30.2, 1, 1.3], [38.6, -3.6, 1.7], [41.8, -3.4, 1.5], [44.9, -6.4, 1.8]])
      shrub(x, z, s * 1.35, s, ['#48602f', '#3f5a35', '#57693a'][Math.round(x) % 3]);
    for (const x of [15.9, 16.9]) j.box('plain', concrete, x, 0.18, 1.1, 0.12, 0.5, 0.45);
    j.box('plain', '#8a5a35', 16.4, 0.46, 1.1, 1.7, 0.07, 0.45);
    car(-17, 1.6, '#7f9440', 1.45, 'square');
    car(-20.4, 1.2, '#39566e', 1.6, 'wagon');
    car(-17.4, -8.2, '#b8b5aa', -1.5, 'pickup');
    solid(0, -15.4, 37, 0, 9);
    solid(10, -19.5, 23, -15.4, 4.6);
    solid(37, -12.7, 44.2, -5, 3);
    solid(-2.1, -4.8, 0, 0, 0.8);
  },
  finish(place, y) {
    const name = lettering(place, 9.4, 0.62, 110, (c, w, h) => {
      c.fillStyle = '#f0ede5';
      c.font = '700 .6px Inter, Arial, sans-serif';
      const text = 'FULFORD COMMUNITY HALL';
      // Separate wooden letters, evenly spaced.
      const width = [...text].reduce((sum, l) => sum + c.measureText(l).width, 0), gap = (w - 0.2 - width) / (text.length - 1);
      let x = 0.1;
      c.textAlign = 'left';
      for (const l of text) { c.fillText(l, x, h * 0.54); x += c.measureText(l).width + gap; }
    });
    name.position.set(16.9, 5.28, 0.06);
    const board = lettering(place, 2.35, 1.2, 150, (c, w) => {
      c.fillStyle = '#f7f5ee'; c.fillRect(0, 0, 9, 9);
      c.fillStyle = '#b9b7ae'; for (let i = 1; i < 4; i++) c.fillRect(0, i * 0.3, w, 0.012);
      c.fillStyle = '#1d1f20'; c.font = '700 .23px Inter, Arial, sans-serif';
      ['WELCOME', 'TO THE', 'FULFORD', 'VALLEY'].forEach((l, i) => c.fillText(l, w / 2, 0.165 + i * 0.3));
    });
    board.position.set(4.05, 3.25, 0.155);
    flag(place, -0.9, y(-0.9, 0.8), 0.8, 11.5);
  },
};
