// Model the marina's small fittings once, at build time, and stream them when a
// visitor comes near: node --experimental-strip-types marina/build-fittings.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { marinaFloats, piers, pierFrame } from '../boats/salt-spring.ts';
import { elevation } from '../elevation.ts';
import { decodeGrid } from '../terrain/grid.ts';
import { iceSite, officeSite } from '../waterfront/office.ts';
import { gradeShoreline, pastRoad } from '../waterfront/shoreline.ts';
import { Kit, noise } from './kit.mjs';
import { expandedMetal, signSheet } from './signs.mjs';
import { approach, dockFittings, rampSpan, shedAt } from './sites.ts';

const navyBack = '#c9cdd0', black = '#1f2324', yellow = '#e8b91c', white = '#eceae2', rope = '#c9b88f', concrete = '#a6a298';
const sheet = await signSheet();
const kit = new Kit(sheet.signs);
const k = kit;
const turn = Math.atan2(approach.to[0] - approach.from[0], approach.to[1] - approach.from[1]);
const heading = Math.atan2(rampSpan[0], rampSpan[1]);

function bolts(x, y, z, points, r = 0.011) {
  for (const [a, b] of points) k.box('galvanizedHardware', x + a, y, z + b, r * 2, 0.014, r * 2, null, { yaw: a * 9 });
}

// Power and water. Local +X faces the walk and the bull rail stands behind.
function pedestal(i) {
  const roll = noise(i * 3.1), lean = (noise(i * 5.7) - 0.5) * 0.02;
  k.slab('aluminumRail', 0, 0.012, 0, 0.36, 0.024, 0.39, '#d6d8d5', { bevel: 0.006 });
  bolts(0, 0.03, 0, [[-0.14, -0.155], [0.14, -0.155], [-0.14, 0.155], [0.14, 0.155]], 0.014);
  k.slab('pedestalBody', 0, 0.475, 0, 0.245, 0.91, 0.275, null, { bevel: 0.009, roll: lean });
  // The cap overhangs and drains towards the water.
  k.slab('pedestalBody', -0.004, 0.945, 0, 0.3, 0.036, 0.33, null, { bevel: 0.008, roll: 0.06 + lean });
  for (const y of [0.13, 0.86]) for (const z of [-0.112, 0.112]) k.box('galvanizedHardware', 0.126, y, z, 0.01, 0.017, 0.017, null, { pitch: 0.5 });
  // The lamp recess. Its bulb belongs to the scene, so it can light at dusk.
  k.box('matte', 0.1235, 0.59, 0, 0.004, 0.15, 0.115, '#40464a');
  k.box('pedestalBody', 0.133, 0.672, 0, 0.026, 0.012, 0.135);
  k.sign('caution', 0.1255, 0.34, 0, 0.105, Math.PI / 2);
  // Yellow weatherproof outlets, one on each side of the post.
  for (const s of [-1, 1]) {
    k.slab('enamel', 0, 0.72, s * 0.152, 0.105, 0.15, 0.032, yellow, { bevel: 0.008 });
    const plugged = roll > (s > 0 ? 0.3 : 0.72);
    k.cyl('enamel', 0, 0.71, s * 0.18, 0.043, 0.047, 0.036, '#d9a90f', { seg: 9, pitch: Math.PI / 2 });
    if (!plugged) continue;
    k.slab('enamel', 0, 0.79, s * 0.2, 0.094, 0.012, 0.09, yellow, { bevel: 0.005, pitch: s * -0.35 });
    k.cyl('matte', 0, 0.695, s * 0.225, 0.029, 0.024, 0.085, black, { seg: 8, pitch: s * 1.9 });
    const reach = 0.6 + noise(i + s) * 0.9, z = (d) => s * d;
    // The shore cord drops to the deck, crosses the bull rail and goes aboard.
    k.hose('matte', [
      [0, 0.68, z(0.25)], [0.015, 0.48, z(0.335)], [0.03, 0.13, z(0.34)], [0.075, 0.017, z(0.42)], [0.1, 0.014, z(0.42 + reach * 0.45)],
      [0.02, 0.02, z(0.42 + reach * 0.85)], [-0.1, 0.13, z(0.42 + reach)], [-0.24, 0.235, z(0.44 + reach)], [-0.35, 0.14, z(0.45 + reach)], [-0.36, -0.36, z(0.46 + reach)],
    ], 0.0125, black, { steps: 20, sides: 4 });
  }
  if (roll < 0.62) return;
  // Water riser and a hose left along the edge of the walk.
  const s = roll < 0.81 ? 1 : -1;
  k.rod('matte', [-0.07, 0, s * 0.235], [-0.07, 0.33, s * 0.235], 0.017, '#b9bab4', 7);
  k.slab('matte', -0.07, 0.34, s * 0.25, 0.05, 0.05, 0.1, '#a9aaa4', { bevel: 0.01 });
  k.box('enamel', -0.07, 0.385, s * 0.25, 0.02, 0.012, 0.075, '#b52b2b');
  const points = [[-0.07, 0.33, s * 0.31], [-0.03, 0.19, s * 0.4], [0.02, 0.012, s * 0.52]];
  for (let j = 1; j < 9; j++) points.push([0.02 + 0.13 * Math.sin(j * 1.25 + i), 0.012, s * (0.52 + j * 0.42)]);
  k.hose('matte', points, 0.0105, '#a5ad3c', { steps: 26, sides: 4 });
}

function lifeRing(x, y, z, yaw) {
  k.at(x, y, z, yaw, () => {
    for (let i = 0; i < 8; i++) k.ring('enamel', 0, 0, 0, 0.27, 0.055, i % 2 ? '#e9e6dc' : '#cf4a22', { seg: 3, sides: 7, arc: Math.PI / 4 + 0.01, roll: (i * Math.PI) / 4 });
    k.ring('matte', 0, 0, 0.012, 0.335, 0.008, rope, { seg: 24, sides: 4 });
  });
}
function bucket(x, z, hex) {
  k.cyl('enamel', x, 0.16, z, 0.15, 0.115, 0.32, hex, { seg: 14, soot: 0 });
  k.cyl('matte', x, 0.323, z, 0.135, 0.135, 0.004, black, { seg: 14 });
}
function gull(x, y, z, yaw) {
  k.at(x, y, z, yaw, () => {
    k.ball('matte', 0, 0.16, 0, 0.15, 0.15, 0.36, '#f0f0ea', { seg: 9, pitch: -0.24 });
    k.ball('matte', 0, 0.185, -0.045, 0.175, 0.1, 0.37, '#98a3a9', { seg: 8, pitch: 0.05 });
    k.box('matte', 0, 0.178, -0.25, 0.06, 0.022, 0.18, '#26292b');
    k.ball('matte', 0, 0.255, 0.135, 0.082, 0.15, 0.095, '#f3f3ee', { seg: 8 });
    k.ball('matte', 0, 0.31, 0.155, 0.088, 0.085, 0.108, '#f3f3ee', { seg: 8 });
    k.cyl('enamel', 0, 0.3, 0.232, 0.004, 0.014, 0.07, '#e3ae2c', { seg: 5, pitch: Math.PI / 2 + 0.16 });
    for (const s of [-1, 1]) {
      k.ball('enamel', s * 0.036, 0.318, 0.185, 0.012, 0.012, 0.012, '#15181a', { seg: 5 });
      k.rod('matte', [s * 0.035, 0, 0.02], [s * 0.035, 0.11, 0.0], 0.006, '#d79c86', 4);
    }
  });
}
function heron(x, y, z, yaw) {
  k.at(x, y, z, yaw, () => {
    const grey = '#7e8c98';
    for (const s of [-1, 1]) {
      k.hose('matte', [[s * 0.05, 0, 0.04], [s * 0.05, 0.27, -0.01], [s * 0.045, 0.52, 0.03]], 0.009, '#6d6553', { steps: 6, sides: 4 });
      k.box('matte', s * 0.05, 0.006, 0.08, 0.045, 0.01, 0.13, '#6d6553');
    }
    k.ball('matte', 0, 0.63, -0.03, 0.2, 0.22, 0.52, grey, { seg: 11, pitch: -0.5 });
    k.ball('matte', 0, 0.59, -0.2, 0.17, 0.12, 0.44, '#5a6773', { seg: 9, pitch: -0.75 });
    k.hose('matte', [[0, 0.72, 0.13], [0, 0.83, 0.23], [0, 0.95, 0.16], [0, 1.07, 0.15], [0, 1.15, 0.2]], 0.034, '#a9afb2', { steps: 12, sides: 7 });
    k.ball('matte', 0, 1.165, 0.225, 0.072, 0.075, 0.16, '#eceae3', { seg: 8 });
    k.box('matte', 0, 1.2, 0.15, 0.05, 0.018, 0.21, '#24282c', { pitch: 0.2 });
    k.cyl('enamel', 0, 1.158, 0.37, 0.003, 0.018, 0.17, '#cf9d33', { seg: 5, pitch: Math.PI / 2 + 0.05 });
  });
}
function wheel(x, y, z, r, wide = 0.05, rim = '#8c9191') {
  k.cyl('matte', x, y, z, r, r, wide, '#26282a', { seg: 16, roll: Math.PI / 2 });
  k.cyl('enamel', x, y, z, r * 0.56, r * 0.56, wide + 0.012, rim, { seg: 10, roll: Math.PI / 2 });
}
// Local +Z is the front, opposite the handle.
function bin(x, z, yaw, hex, dark, big) {
  k.at(x, 0, z, yaw, () => {
    const [w, h, d] = big ? [0.82, 0.86, 0.72] : [0.58, 0.84, 0.62], y = big ? 0.2 : 0.09;
    k.slab('enamel', 0, y + h / 2, 0, w, h, d, hex, { taper: 0.82, bevel: 0.04, soot: 0 });
    for (const s of [-1, 1]) k.box('enamel', s * w * 0.452, y + h * 0.5, 0, 0.024, h * 0.84, d * 0.5, dark, { roll: s * -0.075 });
    for (const u of [-0.25, 0, 0.25]) k.box('enamel', u * w, y + h * 0.42, d * 0.455, 0.045, h * 0.62, 0.02, dark, { pitch: 0.072 });
    k.slab('enamel', 0, y + h, 0, w + 0.05, 0.055, d + 0.05, dark, { bevel: 0.016 });
    k.slab('enamel', 0, y + h + 0.07, 0.01, w + 0.03, 0.11, d + 0.04, hex, { bevel: 0.045, pitch: 0.05 });
    k.rod('enamel', [-w * 0.4, y + h - 0.02, -d / 2 - 0.09], [w * 0.4, y + h - 0.02, -d / 2 - 0.09], 0.018, dark, 7);
    for (const s of [-1, 1]) k.box('enamel', s * w * 0.36, y + h - 0.02, -d / 2 - 0.045, 0.03, 0.04, 0.1, dark);
    if (big) for (const s of [-1, 1]) for (const t of [-1, 1]) {
      wheel(s * w * 0.33, 0.085, t * d * 0.32, 0.085, 0.04);
      k.box('galvanizedHardware', s * w * 0.33, 0.175, t * d * 0.32, 0.075, 0.03, 0.09);
    }
    else for (const s of [-1, 1]) wheel(s * w * 0.42, 0.125, -d * 0.36, 0.125, 0.05, dark);
    if (!big) k.sign('recycle', 0, y + h * 0.66, d / 2 - 0.006, 0.3, 0, { pitch: 0.072 });
  });
}
function signpost(x, y, z, yaw, name, w, top) {
  k.at(x, y, z, yaw, () => {
    const h = w * sheet.signs[name].ratio;
    k.slab('enamel', 0, top - h / 2, -0.012, w + 0.012, h + 0.012, 0.012, '#d6d8d4', { bevel: 0.003 });
    k.sign(name, 0, top - h / 2, -0.004, w);
    for (const s of [-1, 1]) {
      k.box('galvanizedHardware', s * w * 0.34, top / 2 - 0.1, -0.036, 0.045, top + 0.16, 0.03);
      for (const v of [0.08, h - 0.08]) k.cyl('galvanizedHardware', s * w * 0.34, top - v, 0, 0.011, 0.011, 0.012, null, { seg: 6, pitch: Math.PI / 2 });
    }
  });
}

// Fittings afloat.
const main = marinaFloats[0], mainYaw = Math.atan2(main[1][0] - main[0][0], main[1][1] - main[0][1]);
const { piles, pedestals } = dockFittings(marinaFloats);
k.into('floats', () => {
  pedestals.forEach(({ x, z, yaw }, i) => k.at(x, 0.706, z, yaw, () => pedestal(i)));

  // Steel hoops hold the floats to their piles.
  for (const { x, z, yaw } of piles) k.ring('galvanizedHardware', x, 0.62, z, 0.335, 0.045, null, { seg: 8, sides: 4, yaw, pitch: Math.PI / 2 });

  // Fire hose cabinets, yellow hose hooks and life rings where each pier starts.
  Object.values(piers).forEach((pier, i) => {
    const { point, dx, dz } = pierFrame(pier), side = i % 2 ? 1 : -1;
    const [x, z] = point(3.6, side * 0.74), yaw = Math.atan2(dx, dz);
    k.at(x, 0.706, z, yaw, () => {
      k.box('dockPlanks', 0, 0.6, 0, 0.09, 1.2, 0.09, '#8d8a86');
      k.slab('enamel', 0, 1.02, 0.17, 0.2, 0.62, 0.52, '#a8272c', { bevel: 0.018 });
      for (const s of [-1, 1]) k.sign('fire', s * 0.102, 1.05, 0.17, 0.38, (s * Math.PI) / 2);
      if (i % 2) lifeRing(0, 1.12, -0.17, Math.PI);
      else k.ring('enamel', 0, 1.06, -0.09, 0.13, 0.017, yellow, { seg: 12, arc: Math.PI, yaw: Math.PI / 2, roll: Math.PI });
    });
  });

  // A heron keeps the quiet finger to itself.
  const quiet = marinaFloats.find(([, , width], i) => i > 6 && width < 1);
  const [[ax, az], [bx, bz]] = quiet, inset = 0.4 / Math.hypot(bx - ax, bz - az);
  heron(bx - (bx - ax) * inset, 0.706, bz - (bz - az) * inset, 2.3);

  // Dock shed, beside the walk past the foot of the ramp.
  k.at(main[0][0], 0, main[0][1], mainYaw, () => k.at(shedAt.across, 0, shedAt.along, 0, () => {
    k.box('matte', 0, 0.2, 0, 1.6, 0.62, 2.66, '#1c2123');
    for (let i = 0; i < 17; i++) k.box('dockPlanks', 0, 0.672, -1.4 + (i + 0.5) * 0.1647, 1.82, 0.062, 0.157, ['#928c8b', '#837c79', '#9b948e', '#8b8a86'][Math.floor(noise(i * 1.7) * 4)]);
    for (const s of [-1, 1]) k.box('dockPlanks', 0, 0.53, s * 1.39, 1.84, 0.24, 0.05, '#747d78');
    k.box('dockPlanks', -0.9, 0.53, 0, 0.05, 0.24, 2.78, '#747d78');
    k.at(-0.13, 0.703, 0.1, 0, () => {
      const wide = 1.36, long = 1.86, h = (x) => 2.18 + x * 0.13;
      // Board and batten walls under a mono-pitch roof.
      for (let i = 0; i < 8; i++) {
        const u = -wide / 2 + ((i + 0.5) * wide) / 8;
        k.box('matte', u, h(u) / 2, 0, wide / 8, h(u), long, '#a9aeab', { soot: 0 });
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i <= 9; i++) k.box('matte', -wide / 2 + (i * wide) / 9, h(-wide / 2 + (i * wide) / 9) / 2, s * (long / 2 + 0.01), 0.035, h(-wide / 2 + (i * wide) / 9), 0.02, '#b9bebb', { soot: 0 });
        for (let i = 0; i <= 12; i++) k.box('matte', s * (wide / 2 + 0.01), h(s * 0.68) / 2, -long / 2 + (i * long) / 12, 0.02, h(s * 0.68), 0.035, '#b9bebb', { soot: 0 });
        for (const t of [-1, 1]) k.box('enamel', (s * wide) / 2, h(s * 0.68) / 2, (t * long) / 2, 0.09, h(s * 0.68), 0.09, '#3f6d96');
      }
      k.slab('matte', 0, h(0) + 0.05, 0, wide + 0.42, 0.05, long + 0.4, '#5c6264', { roll: 0.129, bevel: 0.01 });
      for (const s of [-1, 1]) k.box('enamel', 0, h(0) + 0.008, s * (long / 2 + 0.2), wide + 0.42, 0.13, 0.03, '#3f6d96', { roll: 0.129 });
      for (const s of [-1, 1]) k.box('enamel', s * (wide / 2 + 0.21), h(s * 0.89) + 0.01, 0, 0.03, 0.13, long + 0.4, '#3f6d96');
      // White door towards the ramp, with a small dark window.
      k.slab('enamel', 0.1, 1, -long / 2 - 0.03, 0.8, 1.95, 0.05, white, { bevel: 0.01 });
      k.box('enamel', 0.1, 1.45, -long / 2 - 0.058, 0.4, 0.5, 0.012, '#27363d');
      k.ball('galvanizedHardware', -0.2, 0.98, -long / 2 - 0.09, 0.05, 0.05, 0.05);
      // Loaner life jackets and the emergency ring face the walk.
      lifeRing(wide / 2 + 0.09, 1.42, 0.52, Math.PI / 2);
      k.box('dockPlanks', wide / 2 + 0.03, 1.78, -0.36, 0.03, 0.09, 0.95, '#8d8a86');
      [['#d95a1f', -0.68], ['#c7352c', -0.42], ['#d95a1f', -0.15], ['#2f6fa8', 0.1]].forEach(([hex, z], i) => {
        for (const t of [-1, 1]) k.slab('matte', wide / 2 + 0.09, 1.42 - (i % 2) * 0.03, z + t * 0.055, 0.075, 0.5, 0.1, hex, { bevel: 0.025, taper: 0.9 });
        for (const y of [1.3, 1.47]) k.box('matte', wide / 2 + 0.131, y, z, 0.006, 0.026, 0.215, black);
      });
      k.sign('wash', wide / 2 + 0.024, 0.83, -0.32, 0.42, Math.PI / 2);
      k.box('glow', 0.1, 2.13, -long / 2 - 0.05, 0.16, 0.07, 0.06, '#ffe0a3');
      bucket(0.82, 1.05, '#e0792c');
      bucket(0.62, 1.25, white);
      k.ball('enamel', -0.35, 0.26, 1.2, 0.46, 0.52, 0.46, '#cf3b2a', { seg: 14 });
      k.cyl('enamel', -0.35, 0.54, 1.2, 0.05, 0.07, 0.09, '#20272b', { seg: 8 });
      // A coiled line, a net and a boathook.
      for (let i = 0; i < 4; i++) k.ring('matte', 0.25, 0.025 + i * 0.03, 1.18, 0.17 - (i % 2) * 0.02, 0.016, rope, { seg: 14, sides: 5, pitch: Math.PI / 2 });
      k.rod('aluminumRail', [0.76, 0.02, -0.98], [0.72, 2.0, -0.9], 0.013, null, 6);
    });
  }));

  // The dinghy sign stands at the first pier by the ramp.
  const [sx, sz] = pierFrame(piers.E).point(1.9, 0.68);
  signpost(sx, 0.706, sz, 1.5, 'dinghy', 0.5, 1.5);
});

// Seagulls claim the pile caps, which stay put while the floats ride the tide.
k.into('gulls', () => {
  for (const i of [1, 4, 13, 22, 37, 60]) if (piles[i]) {
    const h = Math.imul((i * 71 + 9) ^ 0x9e3779b9, 0x85ebca6b);
    let x = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    const drop = (((x ^ (x >>> 16)) >>> 0) / 4294967296) * 0.55;
    gull(piles[i].x, 3.735 - drop, piles[i].z, i * 2.1);
  }
});

// The ramp frame starts at the hinge. y = 0 is its deck.
k.into('ramp', () => {
  const length = Math.hypot(...rampSpan);
  for (const s of [-1, 1]) {
    k.rod('aluminumRail', [s * 1.13, 0.92, 0.15], [s * 1.13, 0.92, length - 0.15], 0.024, null, 9);
    for (const z of [0.15, length - 0.15]) k.hose('aluminumRail', [[s * 1.13, 0.92, z], [s * 1.135, 0.9, z + (z < 1 ? -0.07 : 0.07)], [s * 1.2, 0.86, z + (z < 1 ? -0.08 : 0.08)]], 0.024, null, { steps: 5, sides: 8 });
    for (let i = 1; i < 11; i++) k.rod('galvanizedHardware', [s * 1.13, 0.9, (i * length) / 11], [s * 1.21, 0.86, (i * length) / 11], 0.009, null, 5);
    // Rollers let the foot travel over the float as the tide changes.
    k.cyl('matte', s * 0.95, -0.16, length - 0.08, 0.075, 0.075, 0.14, black, { seg: 14, roll: Math.PI / 2 });
  }
  k.box('galvanizedHardware', 0, 0.006, length + 0.2, 2.34, 0.012, 0.62, null, { pitch: 0.13 });
  for (let i = 1; i < 6; i++) for (const s of [-1, 1]) stepLight(s, (i * length) / 6);
});
function stepLight(s, z) {
  k.slab('enamel', s * 1.2, 0.72, z, 0.026, 0.12, 0.066, '#d9dad6', { bevel: 0.006 });
  k.box('glow', s * 1.185, 0.705, z, 0.006, 0.055, 0.045, '#ffdca0');
}

k.into('gangway', () => {
  const at = (x, z, yaw, draw) => k.at(x, approach.y + 0.22, z, yaw, draw);
  at(...approach.from, turn, () => {
    for (let i = 1; i < 6; i++) for (const s of [-1, 1]) stepLight(s, i * 2.9);
    // Notice on the first post, facing people who arrive from the yard.
    k.sign('private', 1.25, 0.78, -0.062, 0.44, Math.PI);
    k.slab('enamel', 1.25, 0.78, -0.054, 0.45, 0.575, 0.012, navyBack, { bevel: 0.003 });
  });
  at(...approach.to, heading, () => {
    for (const z of [2.6, 5.2, 11, 14.2]) for (const s of [-1, 1]) stepLight(s, z);
    // Security gate with side wings, half way along the level span.
    const z = 7.4, top = 2.42, edge = 2.15, hinge = 0.56;
    for (const x of [-edge, -1.25, -hinge, hinge, 1.25, edge]) k.slab('aluminumRail', x, Math.abs(x) > 2 ? 1.5 : top / 2, z, 0.075, Math.abs(x) > 2 ? 1.84 : top, 0.075, null, { bevel: 0.006 });
    for (const [y, a, b] of [[top, -edge, edge], [1.1, -edge, -hinge], [1.1, hinge, edge], [0.62, -edge, -1.25], [0.62, 1.25, edge], [2.1, -hinge, hinge], [0.07, -1.25, -hinge], [0.07, hinge, 1.25]])
      k.slab('aluminumRail', (a + b) / 2, y, z, b - a, 0.065, 0.065, null, { bevel: 0.006 });
    for (let x = -edge + 0.11; x < edge - 0.05; x += 0.107) {
      if (Math.abs(x) < hinge + 0.05) {
        k.box('aluminumRail', x, 2.26, z, 0.022, 0.27, 0.022);
        continue;
      }
      const from = Math.abs(x) > 1.3 ? 0.62 : 0.07;
      if (Math.abs(Math.abs(x) - 1.25) > 0.05) k.box('aluminumRail', x, (from + top) / 2, z, 0.022, top - from, 0.022);
    }
    for (const s of [-1, 1]) k.put('mesh', new T.PlaneGeometry(0.62, 1), null, { x: s * 0.905, y: 0.6, z: z - 0.03, uv: (q) => [q.x * 10, q.y * 10] });
    // The leaf stands open towards the docks.
    k.at(-hinge + 0.03, 0, z + 0.05, -1.36, () => {
      const w = 1.02;
      for (const x of [0.03, w - 0.03]) k.slab('aluminumRail', x, 1.08, 0, 0.06, 2, 0.045, null, { bevel: 0.005 });
      for (const y of [0.1, 1.06, 2.05]) k.slab('aluminumRail', w / 2, y, 0, w - 0.06, 0.06, 0.045, null, { bevel: 0.005 });
      for (let x = 0.13; x < w - 0.08; x += 0.107) k.box('aluminumRail', x, 1.56, 0, 0.02, 0.96, 0.02);
      k.put('mesh', new T.PlaneGeometry(w - 0.1, 0.92), null, { x: w / 2, y: 0.58, uv: (q) => [q.x * 10, q.y * 10] });
      k.slab('pedestalBody', w - 0.12, 1.06, 0, 0.17, 0.24, 0.1, null, { bevel: 0.01 });
      for (const s of [-1, 1]) {
        k.rod('galvanizedHardware', [w - 0.08, 1.06, s * 0.05], [w - 0.08, 1.06, s * 0.1], 0.01);
        k.rod('galvanizedHardware', [w - 0.08, 1.06, s * 0.1], [w - 0.2, 1.06, s * 0.1], 0.011);
      }
    });
    k.slab('enamel', 0.72, 1.3, z - 0.06, 0.13, 0.19, 0.05, '#363c40', { bevel: 0.01 });
    for (let i = 0; i < 9; i++) k.box('galvanizedHardware', 0.69 + (i % 3) * 0.03, 1.33 - Math.floor(i / 3) * 0.032, z - 0.088, 0.018, 0.018, 0.006);
    k.sign('gate', 0.92, 1.62, z - 0.045, 0.34, Math.PI);
    k.sign('gate', 0.92, 1.62, z + 0.045, 0.34, 0);
    k.sign('private', -0.92, 1.6, z - 0.045, 0.36, Math.PI);
    for (const s of [-1, 1]) k.box('glow', s * 0.45, 2.02, z - 0.03, 0.14, 0.05, 0.07, '#ffe0a3');
    // Arched name board with the compass, readable from both directions.
    const wide = 1.98, low = 0.44, rise = 0.17, shape = new T.Shape();
    shape.moveTo(-wide / 2, 0).lineTo(wide / 2, 0).lineTo(wide / 2, low);
    shape.quadraticCurveTo(0, low + rise * 2, -wide / 2, low).lineTo(-wide / 2, 0);
    k.put('enamel', new T.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 12 }), '#a49c91', { y: top + 0.05, z: z - 0.02 });
    const { u, v, du, dv, ratio } = sheet.signs.arch;
    for (const s of [-1, 1])
      k.put('signs', new T.ShapeGeometry(shape, 12), null, {
        y: top + 0.05, z: z + s * 0.022, yaw: s > 0 ? 0 : Math.PI,
        uv: (q) => [u + (0.5 + q.x / (wide * 1.02)) * du, v + (1 - (q.y + 0.03) / (wide * 1.02 * ratio)) * dv],
      });
    for (const x of [-0.7, 0.7]) k.slab('aluminumRail', x, top + 0.2, z + 0.05, 0.05, 0.42, 0.04, null, { bevel: 0.005 });
    // Bird spikes along the top rail.
    for (let x = -edge; x <= edge; x += 0.09) if (Math.abs(x) > 1.02) for (const s of [-1, 1]) k.rod('galvanizedHardware', [x, top + 0.03, z], [x + 0.02 * s, top + 0.15, z + s * 0.035], 0.0022, null, 3);
    // Carts wait on the left on the way out.
    bin(0.74, 9.15, -Math.PI / 2 + 0.05, '#355a35', '#28452a', true);
    bin(0.73, 10.08, -Math.PI / 2 - 0.04, '#355a35', '#28452a', true);
    bin(0.75, 11, -Math.PI / 2 + 0.02, '#3a5f37', '#2b492c', true);
    bin(0.8, 11.88, -Math.PI / 2 - 0.12, '#2f6cab', '#24558a', false);
  });
});


// The yard, at about four metres above datum.
const ground = 4.0;
k.into('shore', () => {
  // Marina office. The counter is on local +Z and local -X faces the water.
  const { x, y, z, yaw, width, depth } = officeSite, face = depth / 2, wall = width / 2;
  k.at(x, y, z, yaw, () => {
    k.sign('office', -wall - 0.085, 0.86, -0.12, 1.62, -Math.PI / 2);
    k.slab('enamel', -wall - 0.073, 0.86, -0.12, 0.02, 1.36, 1.65, '#e6e8e4', { bevel: 0.004 });
    k.sign('counter', -1.35, 1.42, face + 0.078, 0.58);
    k.slab('enamel', -1.35, 1.42, face + 0.066, 0.6, 0.4, 0.016, '#e6e8e4', { bevel: 0.004 });
    // Corrugated awning over the counter, propped open on two struts.
    for (let i = 0; i < 26; i++) k.box('enamel', -0.72 + i * 0.09, 2.03 + (i % 2) * 0.014, face + 0.44, 0.092, 0.01, 0.92, i % 2 ? '#dfe4e1' : '#cdd5d2', { pitch: 0.24 });
    for (const u of [-0.7, 1.5]) {
      k.rod('aluminumRail', [u, 1.52, face + 0.07], [u, 1.95, face + 0.82], 0.013, null, 7);
      k.box('aluminumRail', u, 2.015, face + 0.44, 0.03, 0.03, 0.92, null, { pitch: 0.24 });
    }
    // Useful things on the counter.
    k.cyl('enamel', 0.92, 1.12, face + 0.35, 0.04, 0.034, 0.1, '#f2efe5', { seg: 10 });
    k.slab('enamel', 0.45, 1.085, face + 0.33, 0.22, 0.02, 0.3, '#f5f3ea', { bevel: 0.003, yaw: 0.2 });
    k.cyl('enamel', -0.3, 1.15, face + 0.32, 0.07, 0.05, 0.14, '#b9573a', { seg: 12 });
    k.leaves(-0.3, 1.31, face + 0.32, 0.26, 0.24, 0.26, 46, 0.09, ['#4d8a45', '#64a052', '#3a7038'], { seed: 5 });
    for (let i = 0; i < 7; i++) k.ball('matte', -0.3 + 0.1 * Math.cos(i * 2.4), 1.41 + 0.03 * Math.sin(i * 3), face + 0.32 + 0.1 * Math.sin(i * 2.4), 0.045, 0.04, 0.045, i % 2 ? '#e8574a' : '#f0c04a', { seg: 6 });
    // Planter box beneath the window on the water side.
    k.cyl('enamel', 1.62, 0.24, face + 0.42, 0.24, 0.18, 0.48, '#3f6d96', { seg: 16, soot: 0 });
    k.leaves(1.62, 0.66, face + 0.42, 0.62, 0.62, 0.62, 130, 0.15, ['#47733c', '#5f8f49', '#38602f'], { seed: 6 });
    for (let i = 0; i < 12; i++) k.ball('matte', 1.62 + 0.24 * Math.cos(i * 2.4), 0.8 + 0.16 * Math.sin(i * 5), face + 0.42 + 0.24 * Math.sin(i * 2.4), 0.075, 0.06, 0.075, ['#d9506c', '#f0e6d2', '#8b62b4'][i % 3], { seg: 6 });
  });
  k.at(iceSite.x, y, iceSite.z, iceSite.yaw, () => k.sign('ice', 0, 0.66, 0.518, 0.92));

  // Storage container behind the office, with ivy climbing the water end.
  k.at(-114.05, ground, -139.33, 0.42, () => {
    const w = 2.38, h = 2.44, d = 4.9, paint = '#dcdcd4';
    k.box('enamel', 0, h / 2 + 0.12, 0, w - 0.09, h - 0.12, d - 0.09, '#cfcfc7', { soot: 0 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 17; i++) k.slab('enamel', s * (w / 2 - 0.035), h / 2 + 0.12, -d / 2 + 0.27 + i * 0.2725, 0.036, h - 0.26, 0.15, i % 5 === 2 ? '#d5d1c4' : paint, { bevel: 0.016, soot: 0 });
      for (const [v, t] of [[0.115, 0.27], [h + 0.08, 0.11]]) k.box('enamel', s * (w / 2 - 0.02), v, 0, 0.09, t, d, '#c6c6be');
      for (const t of [-1, 1]) {
        k.box('enamel', s * (w / 2 - 0.05), h / 2 + 0.1, t * (d / 2 - 0.05), 0.13, h, 0.13, '#c9c9c1', { soot: 0 });
        for (const v of [0.05, h + 0.08]) k.box('enamel', s * (w / 2 - 0.05), v, t * (d / 2 - 0.05), 0.17, 0.13, 0.17, '#a9a79e');
      }
    }
    k.box('enamel', 0, h + 0.12, 0, w - 0.06, 0.03, d - 0.06, '#c4c3ba');
    for (const t of [-1, 1]) k.box('enamel', 0, 0.09, t * (d / 2 - 0.05), w - 0.1, 0.22, 0.08, '#b9b8b0');
    // Cargo doors face the yard.
    for (const s of [-1, 1]) {
      k.slab('enamel', s * 0.55, h / 2 + 0.12, -d / 2 - 0.005, 1.07, h - 0.3, 0.05, paint, { bevel: 0.01, soot: 0 });
      for (const v of [0.55, 1.2, 1.85]) k.box('enamel', s * 0.55, v + 0.1, -d / 2 - 0.033, 0.94, 0.045, 0.012, '#c9c9c1');
      for (const u of [0.24, 0.8]) {
        k.rod('galvanizedHardware', [s * u, 0.24, -d / 2 - 0.06], [s * u, h, -d / 2 - 0.06], 0.017, null, 7);
        k.box('galvanizedHardware', s * (u - 0.1), 1.14, -d / 2 - 0.075, 0.26, 0.03, 0.014);
        for (const v of [0.34, 1.05, h - 0.1]) k.box('galvanizedHardware', s * u, v, -d / 2 - 0.05, 0.07, 0.05, 0.03);
      }
    }
    k.sign('container', -0.55, 1.95, -d / 2 - 0.041, 0.52, Math.PI);
    for (const [u, v, a, b, c, q] of [[-1.05, 1.1, 0.7, 2.3, 1.6, 260], [0.2, 1.7, 2.3, 1.5, 0.6, 240], [-1.2, 2.45, 0.8, 0.5, 2.2, 200], [0.9, 0.7, 1.3, 1.4, 0.9, 170]])
      k.leaves(u, v, d / 2 - 0.05 - (c > 1 ? c / 2 - 0.3 : 0), a, b, c, q, 0.15, ['#33522c', '#456b38', '#2a4726', '#58793f'], { seed: 11 + q, droop: 1.1 });
  });

  // Notices beside the way down to the docks.
  signpost(-102.7, ground, -146.1, 2.62, 'permit', 0.76, 2.02);
  signpost(-104.7, ground, -150.9, 2.5, 'ways', 0.76, 2.02);

  // Blue bollards with chain keep cars off the head of the gangway.
  const line = [[-103.3, -147.3], [-103.9, -148.5], [-104.35, -149.7], [-101.4, -144.9], [-100.7, -143.9]];
  line.forEach(([u, v], i) => k.at(u, ground, v, i, () => {
    const lean = i === 2 ? 0.09 : 0;
    k.cyl('matte', 0, 0.03, 0, 0.13, 0.19, 0.06, black, { seg: 14 });
    k.cyl('enamel', 0, 0.55, 0, 0.05, 0.062, 1, '#2f80c4', { seg: 12, pitch: lean });
    for (const h of [0.62, 0.86]) k.cyl('enamel', 0, h, lean * (h - 0.5), 0.057, 0.058, 0.13, '#eff1ee', { seg: 12, pitch: lean });
    k.ball('enamel', 0, 1.07, lean * 0.5, 0.115, 0.12, 0.115, '#2f80c4', { seg: 10 });
  }));
  for (const [a, b] of [[0, 1], [1, 2], [3, 4]]) {
    const from = line[a], to = line[b], links = 18;
    for (let i = 0; i < links; i++) {
      const t = (i + 0.5) / links, sag = ground + 0.95 - 0.34 * Math.sin(Math.PI * t);
      k.ring('enamel', from[0] + (to[0] - from[0]) * t, sag, from[1] + (to[1] - from[1]) * t, 0.036, 0.007, '#3d8fd0', { seg: 6, sides: 3, yaw: Math.atan2(to[0] - from[0], to[1] - from[1]) + Math.PI / 2, pitch: i % 2 ? Math.PI / 2 : 0 });
    }
  }

  // Two cedar barrows for carrying gear down to the boats.
  for (const [u, v, a] of [[-97.25, -152.15, 0.4], [-95.9, -152.95, 0.75]]) k.at(u, ground, v, a, () => {
    for (const s of [-1, 1]) {
      wheel(s * 0.42, 0.31, 0.05, 0.31, 0.055, '#a43c2e');
      k.box('dockPlanks', s * 0.34, 0.62, 0.05, 0.03, 0.3, 1.16, '#9c8f86');
      k.rod('dockPlanks', [s * 0.27, 0.5, -0.4], [s * 0.27, 0.72, -1.25], 0.02, '#8a7b70', 7);
      k.box('dockPlanks', s * 0.27, 0.22, -0.45, 0.05, 0.46, 0.05, '#7d7068');
    }
    k.box('dockPlanks', 0, 0.48, 0.05, 0.68, 0.03, 1.16, '#8d8179');
    for (const t of [-0.52, 0.62]) k.box('dockPlanks', 0, 0.62, t, 0.68, 0.3, 0.03, '#9c8f86');
    k.rod('galvanizedHardware', [-0.42, 0.31, 0.05], [0.42, 0.31, 0.05], 0.014);
  });

  // Wayfinder on a rubber base in the yard between the pub and boathouse.
  k.at(-105.6, ground, -160.6, 0.72, () => {
    k.slab('matte', 0, 0.04, 0, 0.62, 0.08, 0.44, black, { bevel: 0.03 });
    k.slab('matte', 0, 0.62, 0, 0.35, 1.08, 0.05, '#23282a', { bevel: 0.012 });
    for (const s of [-1, 1]) k.sign('wayfinder', 0, 0.61, s * 0.027, 0.29, s > 0 ? 0 : Math.PI);
  });

  // Concrete wheel stops along the boathouse and the top of the bank.
  const stops = [];
  for (let i = 0; i < 4; i++) stops.push([-122.35 + i * 2.95, -153.9, Math.PI / 2 + (noise(i) - 0.5) * 0.05]);
  for (let i = -2; i < 1; i++) stops.push([-117.94 + (i + 0.5) * 2.83 * Math.cos(0.42) + 0.95, -137.6 - (i + 0.5) * 2.83 * Math.sin(0.42) + 2.2, 0.42 + Math.PI / 2]);
  for (let v = -153.2; v < -136; v += 2.9) stops.push([10.6 - pastRoad(0, v), v, v > -129 ? -0.39 : 0]);
  for (const [u, v, a] of stops) {
    k.slab('matte', u, ground + 0.075, v, 0.17, 0.15, 1.83, concrete, { bevel: 0.03, yaw: a, soot: ground - 0.15 });
  }

  // Ivy and salal hold the top of the bank beside the office.
  for (const [u, h, v, a, b, q] of [[-112.6, 3.78, -135.2, 3.6, 0.7, 260], [-109.4, 3.8, -136.4, 3.2, 0.8, 250], [-106, 3.8, -137.4, 2.6, 0.55, 190], [-115.4, 3.7, -133.6, 2.8, 0.6, 180]])
    k.leaves(u, h, v, a, b, 1.8, q, 0.16, ['#33522c', '#456b38', '#5b7a3c', '#6b5a35'], { seed: 70 + q, droop: 0.9 });

  // Ivy, bramble and fallen leaves on the bank below Upper Ganges Road.
  const grid = decodeGrid(Uint8Array.from(readFileSync(new URL('../terrain.bin', import.meta.url))).buffer);
  gradeShoreline(grid);
  const land = elevation(grid.axis, grid.heights, 'mesh');
  for (let i = 0; i < 54; i++) {
    const v = -169.5 + i * 1.06, u = 7.2 + (i % 3) * 1.25 + (noise(i * 2.3) - 0.5) * 0.6 - pastRoad(0, v);
    k.leaves(u, land(u, v) + 0.12, v, 2.3, 0.7 + noise(i) * 0.5, 3.5, 100, 0.32, i % 4 === 1 ? ['#5d4a33', '#6e5638', '#4a4a2c'] : ['#2c4426', '#3b5a30', '#4d6636', '#5a4c30'], { seed: 300 + i, droop: 0.8 });
  }

  // Driftwood on the beach under the office.
  for (const [u, h, v, a, l, r] of [[-104.6, 2.05, -133.4, 1.2, 3.4, 0.17], [-101.6, 1.7, -132.2, 0.8, 2.3, 0.12], [-107.6, 2.2, -131.7, 1.7, 2.7, 0.14], [-99.9, 2.3, -135.9, 0.35, 1.7, 0.1]]) {
    const u2 = Math.sin(a) * l / 2, v2 = Math.cos(a) * l / 2;
    k.hose('matte', [[u - u2, h, v - v2], [u - u2 * 0.3, h + 0.07, v - v2 * 0.35], [u + u2 * 0.4, h + 0.02, v + v2 * 0.3], [u + u2, h + 0.1, v + v2]], r, '#a59a8b', { steps: 8, sides: 8 });
  }
});

// Moby's Pub. This frame matches the entrance in waterfront/buildings.ts.
k.into('pub', () => {
  k.at(-89.63, 4.92, -176.62, -1.625, () => {
    const low = -0.92, left = 3.86, right = 8.45, front = 3.05, back = 0.95;
    // Sleeper planter to the right of the steps.
    for (let i = 0; i < 4; i++) {
      const v = low + 0.1 + i * 0.2, tone = ['#8f8476', '#7f7568', '#988c7c', '#877c6e'][i];
      k.box('dockPlanks', (left + right) / 2, v, front, right - left + 0.2, 0.192, 0.17, tone);
      for (const s of [left, right]) k.box('dockPlanks', s, v, (front + back) / 2, 0.17, 0.192, front - back, tone);
      for (const s of [left + 0.5, 6.1, right - 0.5]) k.cyl('galvanizedHardware', s, v, front + 0.088, 0.013, 0.013, 0.01, null, { seg: 6, pitch: Math.PI / 2 });
    }
    k.box('matte', (left + right) / 2, low + 0.72, (front + back) / 2, right - left - 0.1, 0.06, front - back, '#33261d');
    const green = ['#2f5630', '#3d6b38', '#527f43', '#274a2b'], light = ['#6d8f45', '#829e50', '#527a3b'];
    [[4.45, 2.15, 1.25, 1.05, green], [5.35, 1.75, 1.5, 1.35, green], [6.35, 2.3, 1.3, 0.95, light], [7.0, 1.6, 1.3, 1.25, green], [7.95, 2.35, 0.95, 0.85, green], [5.2, 2.65, 0.85, 0.6, light]]
      .forEach(([u, v, w, h, shades], i) => k.leaves(u, low + 0.72 + h * 0.42, v, w, h, w * 0.85, Math.round(210 * w * h), 0.17, shades, { seed: 21 + i }));
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = 0.25 + 0.42 * noise(i);
      k.ball('matte', (i % 2 ? 5.35 : 7) + r * Math.cos(a), low + 1.28 + 0.32 * noise(i + 0.5), (i % 2 ? 1.75 : 1.6) + r * Math.sin(a), 0.1, 0.085, 0.1, ['#d65a86', '#e59ab4', '#c4436f'][i % 3], { seg: 6 });
    }
    palm(6.05, low + 0.74, 2.05, 1.0);
    palm(7.6, low + 0.74, 1.6, 0.78);

    // Black bike rack in front of the planter.
    k.at(4.85, low, 3.62, 0.06, () => {
      for (const v of [0, 0.42]) k.rod('enamel', [-0.95, 0.03, v], [0.95, 0.03, v], 0.021, black, 8);
      for (let i = 0; i < 5; i++) k.hose('enamel', [[-0.9 + i * 0.42, 0.03, 0], [-0.88 + i * 0.42, 0.5, 0.06], [-0.8 + i * 0.42, 0.82, 0.2], [-0.69 + i * 0.42, 0.5, 0.35], [-0.67 + i * 0.42, 0.03, 0.42]], 0.019, black, { steps: 16, sides: 7 });
    });
    // Chalk menu at the top of the steps.
    k.at(-2.55, 0, 2.55, 0.34, () => {
      for (const s of [-1, 1]) {
        k.slab('enamel', 0, 0.53, s * 0.15, 0.62, 1.06, 0.03, '#5b3a29', { pitch: s * -0.15, bevel: 0.006 });
        k.sign('specials', 0, 0.55, s * 0.167, 0.53, s > 0 ? 0 : Math.PI, { pitch: -0.15 });
      }
    });
    k.slab('enamel', 6.75, 2.34, 0.2, 1.98, 0.41, 0.06, '#23292b', { bevel: 0.01 });
    k.sign('beer', 6.75, 2.34, 0.233, 1.92);
    k.sign('open', 2.42, 1.98, 1.63, 0.56, 0, { lit: true });
    // Red pipe rails with a grab loop replace the old square bars.
    for (const s of [-3.42, 3.42]) {
      const red = '#a3312c';
      k.hose('enamel', [[s, 0, 2.35], [s, 0.86, 2.4], [s, 0.95, 2.6], [s, 0.52, 3.4], [s, 0.06, 4.28], [s, -0.02, 4.52], [s, -0.92, 4.56]], 0.026, red, { steps: 30, sides: 8 });
      k.rod('enamel', [s, 0.42, 2.38], [s, -0.45, 4.54], 0.02, red, 8);
      k.rod('enamel', [s, -0.42, 3.45], [s, 0.49, 3.45], 0.022, red, 8);
    }
    // Pots of geraniums by the doors and a water bowl for dogs.
    for (const s of [-1.28, 1.28]) {
      k.cyl('enamel', s, 0.2, 1.86, 0.2, 0.15, 0.4, '#343a3b', { seg: 16 });
      k.leaves(s, 0.56, 1.86, 0.5, 0.5, 0.5, 90, 0.12, ['#4f7f3f', '#67994c', '#3c662f'], { seed: 40 + s });
      for (let i = 0; i < 11; i++) k.ball('matte', s + 0.18 * Math.cos(i * 2.4), 0.72 + 0.09 * Math.sin(i * 4), 1.86 + 0.18 * Math.sin(i * 2.4), 0.075, 0.06, 0.075, i % 3 ? '#d8432f' : '#f0ddc8', { seg: 6 });
    }
    k.cyl('galvanizedHardware', 2.55, 0.045, 2.6, 0.12, 0.14, 0.09, null, { seg: 14 });
    k.cyl('enamel', 2.55, 0.082, 2.6, 0.105, 0.105, 0.004, '#4a6670', { seg: 14 });
  });
  // The washrooms sign hangs on the boardwalk end of 126 Upper Ganges.
  k.at(-103, 4.025, -192.1, Math.PI / 2, () => {
    k.slab('enamel', 0, 2.83, 0.2, 3.1, 0.62, 0.05, '#30629a', { bevel: 0.008 });
    k.sign('washrooms', 0, 2.83, 0.228, 2.9);
  });
});
function palm(x, y, z, s) {
  k.cyl('matte', x, y + 0.2 * s, z, 0.07 * s, 0.1 * s, 0.42 * s, '#6e5a42', { seg: 8 });
  const g = new T.BufferGeometry();
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, rise = 0.95 - (i / 15) * 1.15, reach = (0.52 + 0.1 * noise(i)) * s;
    const hub = new T.Vector3(x + Math.cos(a) * Math.cos(rise) * reach, y + 0.42 * s + Math.sin(rise) * reach, z + Math.sin(a) * Math.cos(rise) * reach);
    k.rod('matte', [x, y + 0.38 * s, z], hub.toArray(), 0.008 * s, '#7f9a3f', 4);
    const out = new T.Vector3(Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise)), side = new T.Vector3(-Math.sin(a), 0, Math.cos(a));
    const xyz = [], nor = [], index = [];
    for (let j = 0; j < 13; j++) {
      const fan = (j / 12 - 0.5) * 3.5, d = out.clone().multiplyScalar(Math.cos(fan)).addScaledVector(side, Math.sin(fan)).normalize();
      const across = new T.Vector3().crossVectors(d, new T.Vector3().crossVectors(out, side)).normalize().multiplyScalar(0.021 * s);
      const l = (0.44 - 0.1 * Math.abs(fan / 1.75)) * s, tip = hub.clone().addScaledVector(d, l).add(new T.Vector3(0, -0.09 * s, 0)), mid = hub.clone().addScaledVector(d, l * 0.5);
      const at = xyz.length / 3;
      for (const q of [hub, mid.clone().add(across), mid.clone().sub(across), tip]) { xyz.push(...q.toArray()); nor.push(0, 0.9, 0.2); }
      index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute((xyz.length / 3) * 2, 2));
    g.setIndex(index);
    k.put('leaf', g, ['#8fae3c', '#a5bb45', '#6f9438'][i % 3]);
  }
}

const file = fileURLToPath(new URL('./fittings.glb', import.meta.url));
const result = await k.write(file, {
  aluminumRail: {}, galvanizedHardware: {}, pedestalBody: {}, dockPlanks: {},
  enamel: { rough: 0.46 }, matte: { rough: 0.88 }, leaf: { rough: 0.72, twoSided: true },
  glow: { unlit: true }, neon: { image: 'signs', unlit: true }, signs: { image: 'signs', rough: 0.6 }, mesh: { image: 'mesh', cutout: 0.4, rough: 0.5, metal: 0.4, twoSided: true },
}, { signs: sheet.image, mesh: await expandedMetal() });
console.log(result, 'sheet', sheet.width, sheet.height);
