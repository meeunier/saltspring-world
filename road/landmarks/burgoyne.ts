import { sites } from '../places.ts';
import { circle, lettering, opening, type Joinery } from './joinery.ts';
import { pickets, rectangle, steps, type Landmark } from './site.ts';

// Burgoyne United Church, 1887: white clapboard drawn in black outline.
const white = '#efeee9', black = '#1f2226', shingle = '#3b3b3d';

// White sashes inside a black pointed casing.
function light(j: Joinery, x: number, y: number, w: number, h: number) {
  j.window(x, y, w + 0.12, h + 0.1, { arch: 0.86, across: 1, down: 1, trim: black, casing: 0.15, sill: false });
  j.at(0, 0, 0.02, 0, () => j.window(x, y, w, h, { arch: 0.8, across: 2, down: 2, trim: white, casing: 0.055, glass: '#2f3b41' }));
}

export const burgoyne: Landmark = {
  ...sites.burgoyne,
  yards: [rectangle(-12, -3, 6, 17)],
  build({ j, shrub, y, solid }) {
    const x = -3.55, base = 0.45;
    j.box('stone', '#a9a8a2', x, -0.5, 4.8, 7, 1.9, 9.5);
    // Nave.
    for (const [z, turn] of [[9.6, 0], [0, Math.PI]]) j.at(x, 0, z, turn, () => {
      j.panel('laps', white, [[-3.55, base], [3.55, base], [3.55, 3.55], [0, 7.1], [-3.55, 3.55]], 0);
      for (const s of [-1, 1]) j.box('plain', black, s * 3.47, 2, 0.02, 0.2, 3.1, 0.06);
      j.box('plain', white, 0, base + 0.06, 0.03, 7.2, 0.24, 0.07);
    });
    for (const [side, turn] of [[-7.1, -1], [0, 1]]) j.at(side, 0, 4.8, (turn * Math.PI) / 2, () => {
      j.panel('laps', white, opening(0, base, 9.6, 3.2), 0);
      j.box('plain', white, 0, base + 0.06, 0.03, 9.7, 0.24, 0.07);
      j.box('plain', white, 0, 3.3, 0.04, 9.6, 0.2, 0.06);
      for (const s of [-1, 1]) j.box('plain', black, s * 4.72, 2, 0.02, 0.2, 3.1, 0.06);
      for (const u of [-2.75, 2.35]) light(j, u, 1.35, 0.72, 1.85);
    });
    j.gable('slates', shingle, x, 0, 9.6, 3.55, 3.55, 7.1, black, 0.32, 0.34, 0.1);
    // Brick chimney on the far wall.
    j.box('stone', '#8f867c', -7.42, 3, 2.7, 0.52, 7.2, 0.52);
    j.box('stone', '#7d756c', -7.42, 6.55, 2.7, 0.62, 0.16, 0.62);
    // Front gable: two lancets either side of the porch and a round light above.
    j.at(x, 0, 9.6, 0, () => {
      for (const s of [-1, 1]) light(j, s * 2.45, 1.35, 0.8, 1.95);
      j.panel('plain', black, circle(0, 5.5, 0.56), 0.08, [circle(0, 5.5, 0.4)], 0.08);
      j.panel('glass', '#2f3b41', circle(0, 5.5, 0.4), 0.03);
      j.panel('plain', white, circle(0, 5.5, 0.41), 0.06, [circle(0, 5.5, 0.35)]);
    });
    // Porch.
    j.box('stone', '#a9a8a2', x, -0.4, 10.5, 3.15, 1.7, 1.9);
    for (const s of [-1, 1]) j.at(x + s * 1.6, 0, 10.55, (s * Math.PI) / 2, () => j.panel('laps', white, opening(0, base, 1.9, 1.95), 0));
    j.at(x, 0, 11.5, 0, () => {
      j.panel('laps', white, [[-1.6, base], [1.6, base], [1.6, 2.35], [0, 4.2], [-1.6, 2.35]], 0);
      j.panel('plain', white, opening(0, base, 1.75, 2.25), 0.06, [opening(0, base, 1.5, 2.1)], 0.06);
      for (const s of [-1, 1]) {
        j.panel('plain', '#f4f3ef', opening(s * 0.375, base, 0.73, 2.08), 0.03);
        // Six small panes in the top of each leaf.
        j.window(s * 0.375, base + 1.35, 0.46, 0.5, { across: 2, down: 3, trim: white, casing: 0.03, sill: false });
        for (const v of [0.15, 0.75]) j.panel('plain', '#dddcd6', opening(s * 0.375, base + v, 0.5, 0.48), 0.045, [opening(s * 0.375, base + v + 0.05, 0.4, 0.38)], 0.02);
      }
      j.box('plain', '#2b2d2f', 0.09, base + 1.02, 0.08, 0.04, 0.16, 0.05);
      j.box('plain', '#24543f', -1.25, 1.55, 0.05, 0.42, 0.5, 0.04);
      for (const s of [-1, 1]) j.box('plain', black, s * 1.53, 1.4, 0.02, 0.15, 1.9, 0.05);
    });
    j.gable('slates', shingle, x, 9.9, 11.5, 1.6, 2.35, 4.2, black, 0.24, 0.26, 0.09);
    steps(j, '#a19f97', x, 11.55, 2, 3, base, 0.34);
    j.rail(black, [[x - 0.95, base, 11.6], [x - 0.95, 0, 12.6]]);
    // Belfry, straddling the ridge just behind the front.
    j.box('laps', white, x, 7.25, 8.2, 1.15, 1.7, 1.15);
    j.box('plain', black, x, 8.13, 8.2, 1.32, 0.1, 1.32);
    for (const s of [-1, 1]) for (const t of [-1, 1]) j.box('plain', white, x + s * 0.48, 8.55, 8.2 + t * 0.48, 0.13, 0.8, 0.13);
    for (let k = 0; k < 4; k++) j.at(x, 0, 8.2, (k * Math.PI) / 2, () => {
      for (let i = 0; i < 6; i++) j.face('plain', '#33363a', [-0.42, 8.2 + i * 0.12, 0.5], [0.42, 8.2 + i * 0.12, 0.5], [0.42, 8.34 + i * 0.12, 0.4], [-0.42, 8.34 + i * 0.12, 0.4]);
    });
    j.spire('slates', shingle, x, 8.92, 8.2, 4, 1.12, 0.62, 0.28);
    j.spire('slates', shingle, x, 9.2, 8.2, 4, 0.62, 0, 1.75);
    j.box('plain', black, x, 11.1, 8.2, 0.04, 0.6, 0.04);

    // Fence, gate and path.
    const fence = 15.4;
    pickets(j, y, [-26, fence], [x - 1.1, fence], white);
    pickets(j, y, [x + 1.1, fence], [12, fence], white);
    pickets(j, y, [12, fence], [12, -6], white, { gap: 0.2 });
    for (const s of [-1, 1]) j.box('plain', white, x + s * 1.05, y(x, fence) + 0.65, fence, 0.16, 1.4, 0.16);
    for (let z = 12.7; z < 16.8; z += 0.75) j.box('plain', '#b2b0a8', x, y(x, z) + 0.02, z, 1.25, 0.08, 0.66);
    // The name stands on white posts on the lawn.
    for (const s of [-1, 1]) j.box('plain', white, -12.4 + s * 0.85, y(-12.4, 12.8) + 0.75, 12.8, 0.14, 1.7, 0.14);
    j.box('plain', white, -12.4, y(-12.4, 12.8) + 0.72, 12.8, 1.85, 0.16, 0.18);
    const g = y(-12.4, 12.8), crest: [number, number][] = [[-13.3, g + 0.8], [-11.5, g + 0.8], [-11.5, g + 1.75]];
    for (let i = 1; i < 12; i++) crest.push([-11.5 - (1.8 * i) / 12, g + 1.75 + 0.24 * Math.sin((i / 12) * Math.PI)]);
    crest.push([-13.3, g + 1.75]);
    j.panel('plain', '#8d8e8d', crest, 12.87, [], 0.12);
    for (const [u, v, s] of [[-0.6, 11.2, 0.8], [-6.6, 11.3, 1], [1, 7.4, 0.9], [1.2, 2.2, 1.2], [-8.6, 8.6, 0.8]]) shrub(u, v, s * 1.3, s, ['#4a6431', '#5a7038'][Math.round(v) % 2]);
    solid(-7.1, 0, 0, 9.6, 7);
    solid(-5.15, 9.6, -1.95, 11.5, 4);
    solid(-26, fence - 0.1, x - 1.1, fence + 0.1, 1);
    solid(x + 1.1, fence - 0.1, 12, fence + 0.1, 1);
  },
  finish(place, y) {
    const sign = lettering(place, 1.7, 1.1, 260, (c, w) => {
      c.fillStyle = '#23262a';
      c.font = '400 .17px Gloock, Georgia, serif'; c.fillText('BURGOYNE', w / 2, 0.24);
      c.font = '400 .21px Gloock, Georgia, serif'; c.fillText('UNITED CHURCH', w / 2, 0.47, 1.55);
      c.font = '400 .09px Gloock, Georgia, serif'; c.fillText('EST. 1887', w / 2, 0.65);
      c.fillRect(0.3, 0.76, w - 0.6, 0.008);
      c.font = '400 .13px Gloock, Georgia, serif'; c.fillText('WELCOME VISITORS', w / 2, 0.88);
    });
    sign.position.set(-12.4, y(-12.4, 12.8) + 1.38, 12.885);
  },
};
