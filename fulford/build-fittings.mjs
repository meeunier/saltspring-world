// Print the signs and hang the willow's branches: node fulford/build-fittings.mjs
// Frames repeat those in waterside.py, shops.py and morningside.py. Rebuild after moving one.
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { Kit, noise } from '../marina/kit.mjs';
import { fulfordSheet } from './signs.mjs';

const sheet = await fulfordSheet();
const k = new Kit(sheet.signs);
const north = Math.PI, east = Math.PI / 2, west = -Math.PI / 2;
const deck = 3.06, slope = Math.atan2(155.43 - 144.11, 35.74 - 14);
// Blender frames turn from +x towards +z. Three.js turns the other way.
const frame = (x, y, z, angle, draw) => k.at(x, y, z, -angle, draw);
const on = (u, v) => [27.6 + u * Math.cos(slope) - v * Math.sin(slope), 144.8 + u * Math.sin(slope) + v * Math.cos(slope)];

k.into('signs', () => {
  frame(47.3, deck, 124.1, 0.392, () => k.sign('wardrobe', -4.88, 3.0, -0.37, 2.6, west));
  frame(27.6, deck, 144.8, slope, () => {
    k.sign('safety', -11.95, 0.86, 1.95, 1.78, east);
    k.sign('video', -11.94, 0.86, 0.79, 0.5, east);
    k.sign('emergency', -11.94, 0.86, 0.26, 0.5, east);
    k.sign('wharfmap', -11.94, 0.9, -1.25, 0.95, east);
    k.sign('caution', -11.95, 0.84, 5.24, 0.7, east);
    k.sign('garbage', -11.95, 1.24, 5.24, 0.8, east);
  });
  const [ox, oz] = on(-8.85, -3.65), [lx, lz] = on(4.2, -5);
  frame(ox, deck, oz, slope, () => {
    k.sign('office', -0.35, 2.12, 1.73, 1.15);
    k.sign('notices', -0.35, 1.48, 1.79, 0.98);
  });
  frame(lx, deck, lz, slope - 0.12, () => {
    k.sign('loaner', 0, 1.84, 0.06, 1.8);
    k.sign('loaner', 0, 1.84, -0.02, 1.8, north);
  });
  frame(59.8, 3, 115, -0.332, () => {
    k.sign('rocksalt', 0, 4.2, -7.07, 2.9, north);
    k.sign('island', -7.0, 1.82, -6.16, 2.35, north);
  });
  frame(87.45, 3, 128.05, 0.681, () => {
    k.sign('surf', 3.35, 4.22, -2.61, 0.3, north);
    k.sign('surf', 3.35, 4.22, -2.54, 0.3);
    k.sign('parking', 4.80, 1.25, -1.84, 0.42, north - 0.080);
  });
  // Seen by anyone walking up the lane.
  frame(132.6, 3, 150.6, 0.681, () => {
    k.sign('road', -0.05, 2.66, 0, 0.95, west);
    k.sign('road', 0.05, 2.66, 0, 0.95, east);
    k.sign('thru', -0.05, 2.12, 0, 0.56, west);
  });
  k.at(148.6, 4.2, 159.8, -0.52, () => k.sign('bend', -0.05, 1.95, 0, 0.75, west));
});

// The willow by the lane. Each strip leaves the crown, arches over and hangs.
k.into('willow', () => k.at(119.02, 4.16, 131.42, 0, () => {
  const count = 430, p = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const s = i * 1.31, a = i * 2.39996, t = Math.sqrt((i + 0.5) / count), lobe = 1 + 0.17 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5), reach = 0.4 + 4.6 * t * lobe;
    const top = 12.9 - 4.6 * t * lobe + 1.9 * (noise(s) - 0.5), drop = Math.min(top - 1.5, 3 + 6 * noise(s + 0.3));
    const wide = 0.75 + 0.5 * noise(s + 0.6), turn = a + (noise(s + 0.2) - 0.5) * 1.5, steps = 5;
    const art = sheet.signs['twigs' + (i % 3)], xyz = [], nor = [], uv = [], index = [];
    for (let j = 0; j <= steps; j++) {
      const f = j / steps, out = reach + 0.95 * Math.sin(Math.min(1, f * 1.8) * 1.57) + 0.22 * Math.sin(f * 5 + s);
      const y = top + 0.55 * Math.sin(Math.min(1, f * 3) * 3.14) - drop * f ** 1.25;
      for (const e of [-0.5, 0.5]) {
        xyz.push(out * Math.cos(a) - Math.sin(turn) * wide * e, y, out * Math.sin(a) + Math.cos(turn) * wide * e);
        // Light the crown as one soft mass.
        p.set(Math.cos(a) * t, 0.45 + 0.5 * (1 - f), Math.sin(a) * t).normalize();
        nor.push(p.x, p.y, p.z);
        uv.push(e + 0.5, f);
      }
      if (j) index.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j - 1, 2 * j + 1, 2 * j);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    k.put('willow', g, null, { uv: (_p, _n, u, v) => [art.u + u * art.du, art.v + v * art.dv] });
  }
}));

const file = fileURLToPath(new URL('./signs-willow.glb', import.meta.url));
const result = await k.write(file, {
  signs: { image: 'signs', rough: 0.62, cutout: 0.45 },
  willow: { image: 'signs', rough: 0.85, cutout: 0.35, twoSided: true },
}, { signs: sheet.image });
console.log(result, 'sheet', sheet.width, sheet.height);
