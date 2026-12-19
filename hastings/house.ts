import * as T from 'three';
import { Front } from '../waterfront/front';
import type { Plot } from './layout';

export const lime = '#fbf6e4',
  oak = '#493731',
  sash = '#535553',
  tile = '#775d50',
  shake = '#635449',
  ash = '#857565',
  granite = '#988b72';
const form = new T.Shape();
form.moveTo(-0.5, 0);
form.lineTo(0.5, 0);
form.lineTo(0, 1);
form.closePath();
export const attic = new T.ExtrudeGeometry(form, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
export class House extends Front {
  constructor(scene: T.Scene, name: string, p: Plot) {
    super(scene, name, p.x, p.level, p.z, p.yaw);
  }
  walls(x: number, z: number, w: number, h: number, d: number, paint: string) {
    this.box(x, h / 2 - 0.1, z, w, h + 0.2, d, paint);
    this.box(x, -1.12, z, w + 0.08, 2.18, d + 0.08, granite);
  }
  // Local ridge runs along Z. Quarter-turns also rotate the bargeboards.
  roof(
    x: number,
    eave: number,
    z: number,
    w: number,
    d: number,
    rise: number,
    paint: string,
    roof = tile,
    across = false,
  ) {
    const a = across ? Math.PI / 2 : 0,
      pitch = Math.atan2(rise, w * 0.5),
      run = Math.hypot(w * 0.5, rise);
    this.add(attic, x, eave, z, w, rise, d, paint, a);
    for (const sign of [-1, 1]) {
      const u = sign * (w / 4 + 0.16);
      this.box(
        x + (across ? 0 : u),
        eave + rise / 2 - 0.16 * Math.tan(pitch),
        z - (across ? u : 0),
        run + 0.45,
        0.19,
        d + 0.85,
        roof,
        a,
        0,
        -sign * pitch,
      );
      for (let j = 1; j < rise * 5; j++) {
        const f = j / Math.ceil(rise * 5),
          v = sign * f * w * 0.5;
        this.box(
          x + (across ? 0 : v),
          eave + rise * (1 - f) + 0.112,
          z - (across ? v : 0),
          0.027,
          0.049,
          d + 0.78,
          '#584637',
          a,
          0,
          -sign * pitch,
        );
      }
      for (const end of [-1, 1]) {
        const v = end * (d / 2 + 0.4);
        this.box(
          x + (across ? v : u),
          eave + rise / 2 - 0.16 * Math.tan(pitch) - 0.07,
          z + (across ? -u : v),
          run + 0.47,
          0.25,
          0.115,
          oak,
          a,
          0,
          -sign * pitch,
        );
      }
    }
    this.box(x, eave + rise + 0.093, z, 0.19, 0.14, d + 0.93, roof, a);
  }
  // Window faces in quarter turns from the garden. The lower panes stay
  // dark in daylight while the upper panes reflect sky or glow after dusk.
  window(x: number, y: number, z: number, w: number, h: number, n = 3, a = 0, frame = sash, rows = 4) {
    const c = Math.cos(a),
      s = Math.sin(a);
    const strip = (u: number, v: number, k: number, b: number, l: number, d: number, tint: string) =>
      this.box(x + u * c + k * s, y + v, z - u * s + k * c, b, l, d, tint, a);
    strip(0, 0, 0, w + 0.14, h + 0.16, 0.145, frame);
    strip(0, 0, 0.08, w, h, 0.06, '#253844');
    strip(0, 0.24 * h, 0.124, w - 0.04, 0.46 * h, 0.034, '#68838c');
    for (let i = 1; i < n * 2; i++)
      strip(w * (i / (2 * n) - 0.5), 0, 0.16, i % 2 ? 0.022 : 0.059, h, 0.055, frame);
    for (let i = 1; i < rows; i++) strip(0, h * (i / rows - 0.5), 0.16, w, 0.031, 0.055, frame);
    strip(0, -h / 2 - 0.08, 0.06, w + 0.3, 0.106, 0.29, frame);
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * w;
      this.light(
        x + u * c + 0.144 * s,
        y - 0.104 * h,
        z - u * s + 0.144 * c,
        w / n - 0.04,
        h * 0.72,
        0.02,
        (i + Math.round(x * 3)) % 4 ? '#d2cbbe' : '#a3a8a4',
        a,
      );
    }
  }
  stack(x: number, y: number, z: number, paint = granite) {
    this.box(x, y - 1.9, z, 0.85, 3.8, 1, paint);
    this.box(x, y, z, 1, 0.19, 1.14, oak);
    for (const s of [-1, 1]) this.post(x, y + 0.29, z + s * 0.22, 0.28, 0.52, '#8b5037');
  }
  stone(x: number, y: number, z: number, w: number, h: number) {
    this.box(x, y, z, w, h, 0.18, granite);
    const n = Math.ceil(h / 0.27);
    for (let j = 0; j < n; j++) {
      let u = 0;
      while (u < w - 0.04) {
        const size = Math.min(w - u, 0.36 + 0.23 * (1 + Math.sin(j * 45 + u * 9)));
        this.box(
          x - w / 2 + u + size * 0.5,
          y - h / 2 + ((j + 0.5) * h) / n,
          z + 0.072,
          size - 0.018,
          h / n - 0.018,
          0.107,
          ['#9c8970', '#bca78b', '#8d816f', '#c1b395'][(j + Math.floor(u * 3)) % 4],
        );
        u += size;
      }
    }
  }
}
