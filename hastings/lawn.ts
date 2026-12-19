import * as T from 'three';
import { Model } from '../model';
import { ash, oak } from './house';

// The guest binder places the bridge beyond the wedding arbour. The tree
// canopy hides the exact crossing and boathouse position in both aerials.
export function lawn(scene: T.Scene, ground: (x: number, z: number) => number) {
  const m = new Model();
  const x = 55,
    z = -184,
    y = ground(x, z);
  const arch = new T.Group();
  arch.position.set(x, y, z);
  arch.rotation.y = 0.44;
  const wood = '#714427';
  for (const edge of [-0.41, 0.41]) {
    for (const side of [-1, 1]) {
      m.box(side * 1.11, 0.77, edge, 0.092, 2.34, 0.099, wood);
      for (let j = 0; j < 8; j++) m.box(side * 1.11, 0.2 + j * 0.217, 0, 0.053, 0.039, 0.84, ash);
    }
    for (let j = 0; j < 20; j++) {
      const a = ((j + 0.5) * Math.PI) / 20;
      m.box(
        1.11 * Math.cos(a),
        1.94 + 0.89 * Math.sin(a),
        edge,
        0.192,
        0.089,
        0.092,
        wood,
        0,
        0,
        -Math.PI / 2 + a,
      );
      if (j % 2 === 1) m.box(1.11 * Math.cos(a), 1.94 + 0.89 * Math.sin(a), 0, 0.075, 0.067, 0.91, wood);
    }
  }
  for (let j = 0; j < 76; j++) {
    const a = 0.52 + j * 0.029,
      r = 1.1 + 0.095 * Math.sin(j * 14);
    m.shrub(
      r * Math.cos(a),
      1.97 + 0.92 * Math.sin(a),
      0.31 * Math.sin(5 * j),
      0.34,
      0.34,
      0.43,
      j % 3 ? '#526f2b' : '#84984a',
      j,
    );
    if (j % 2)
      m.flower(
        r * Math.cos(a),
        2.05 + 0.93 * Math.sin(a),
        0.4 * Math.sin(5 * j),
        0.16,
        0.19,
        0.22,
        '#fff4d5',
        j,
      );
  }
  // Roses spill over the face of the arch and climb the two trellises.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 36; i++) {
      const u = i / 36,
        a = u * 1.64;
      const px = side * (1.1 * Math.cos(a) + 0.064 * Math.sin(i * 5)),
        py = 1.94 + 0.89 * Math.sin(a);
      const z = -0.41 + Math.sin(i) * 0.049;
      m.shrub(px, py, z, 0.29, 0.35, 0.29, i % 2 ? '#42642d' : '#638835', i);
      if (i % 3 !== 1)
        m.flower(px, py + 0.065, z - 0.13, 0.112, 0.13, 0.134, i % 4 ? '#fff3db' : '#ecb5b2', a);
      if (i < 19) {
        const x = side * (1.11 + 0.054 * Math.cos(i * 0.51));
        m.shrub(x, 0.18 + i * 0.099, z, 0.18, 0.26, 0.21, '#678743', i);
        if (i % 3 === 0) m.flower(x, 0.22 + i * 0.099, z - 0.09, 0.106, 0.122, 0.123, '#fff1de', i);
      }
    }
    for (let j = 0; j < 18; j++) {
      const x = side * (1.08 + j * 0.108),
        z = 0.13 * Math.cos(j * 9);
      m.grass(x, 0.21, z, 0.66, 0.53, 0.58, '#74924c', j);
      m.shrub(x, 0.18, z, 0.65, 0.55, 0.61, '#557b37', j);
      m.flower(
        x,
        0.46 + 0.11 * Math.sin(j * 4),
        z - 0.12,
        0.19,
        0.22,
        0.21,
        j % 5 ? '#f7edd8' : '#d58fa1',
        j,
      );
    }
  }
  m.bake(arch);
  scene.add(arch);
  for (let i = 0; i < 4; i++) {
    const u = 50 + 2.36 * i,
      v = -180 - 1.06 * i,
      h = ground(u, v);
    for (let k = 0; k < 10; k++)
      m.grass(u + k * 0.23, h + 0.13, v - k * 0.1, 0.57, 0.37, 0.58, k % 3 ? '#749348' : '#a8a352', k);
    m.box(u, h + 0.51, v, 0.14, 1.47, 0.14, ash);
    for (let j = 0; j < 3; j++) m.box(u + 1.18, h + 0.35 + j * 0.31, v - 0.53, 2.67, 0.13, 0.07, ash, 0.423);
  }
  // Narrow timber footbridge leading to the Forest Lawn.
  for (let i = 0; i < 34; i++) {
    const u = 68 + i * 0.18,
      v = -197 - (u - 68) * 0.31,
      h = ground(u, v);
    m.box(u, h + 0.09, v, 0.171, 0.16, 1.7, ash, 0.305);
    for (const s of [-1, 1]) {
      if (i % 8 === 0) m.box(u, h + 0.59, v + s * 0.82, 0.093, 1.22, 0.093, oak);
      m.box(u, h + 1.16, v + s * 0.82, 0.2, 0.092, 0.1, oak, 0.305);
    }
  }
  for (const u of [65, 69, 74, 79, 81, 84, 87]) {
    const v = -187 + Math.sin(u * 9) * 2;
    m.tree(u, ground(u, v) - 0.24, v, 12 + Math.sin(u) * 4, true);
  }
  m.bake(scene);
}
