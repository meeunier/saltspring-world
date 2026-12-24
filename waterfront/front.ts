import * as T from 'three';
import { Model } from '../model';

export const timber = '#a4754d',
  pine = '#d2a576',
  cedar = '#805439',
  red = '#8c2730',
  wine = '#5a2025',
  white = '#fcf6e2',
  iron = '#283337',
  silver = '#c4cdca',
  navy = '#123651';
export const sphere = new T.SphereGeometry(0.5, 14, 10);
export const hoop = new T.TorusGeometry(0.41, 0.09, 9, 28);
const cone = new T.CylinderGeometry(0.5, 0.39, 1, 12);
// Each building has its own level datum and local +Z points out of the front door.
export class Front extends Model {
  root = new T.Group();
  // Outdoor boards near the water weather to grey brown.
  boards = { base: cedar, tones: [timber, '#b58760', '#aa805a', '#b98d65'], posts: '#634936', edge: timber, cap: pine };
  constructor(scene: T.Object3D, name: string, x: number, y: number, z: number, yaw = 0) {
    super();
    this.root.name = name;
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    scene.add(this.root);
  }
  finish() {
    this.bake(this.root);
  }
  sign(x: number, y: number, z: number, w: number, h: number, face: (c: CanvasRenderingContext2D) => void) {
    const sheet = document.createElement('canvas');
    sheet.width = 768;
    sheet.height = Math.round((768 * h) / w);
    const c = sheet.getContext('2d')!;
    c.scale(sheet.width / 600, sheet.height / 160);
    face(c);
    const map = new T.CanvasTexture(sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshLambertMaterial({ map, alphaTest: 0.4, emissiveMap: map, emissive: 0x707070 }),
    );
    mesh.position.set(x, y, z);
    this.root.add(mesh);
    return mesh;
  }
  board(x: number, y: number, z: number, w: number, h: number, text: string, bg = navy, fg = white) {
    this.box(x, y, z, w, h, 0.09, bg);
    this.sign(x, y, z + 0.05, w * 0.99, h * 0.96, (c) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, 600, 160);
      c.fillStyle = fg;
      c.font = 'bold 104px Arial';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 300, 87, 556);
    });
  }
  glass(x: number, y: number, z: number, w: number, h: number, frame: string, panes = 2) {
    this.box(x, y, z, w + 0.16, h + 0.17, 0.13, frame);
    this.box(x, y, z + 0.08, w, h, 0.055, '#213844');
    for (let i = 0; i < panes; i++) {
      const u = x - w / 2 + ((i + 0.5) * w) / panes;
      this.box(u, y + h * 0.225, z + 0.115, w / panes - 0.07, h * 0.44, 0.031, '#48616a');
      this.box(u, y - h * 0.14, z + 0.117, w / panes - 0.07, h * 0.17, 0.03, '#34515c');
      this.light(u, y + h * 0.29, z + 0.14, (w / panes) * 0.6, 0.04, 0.03, '#ffe3a5');
      if (frame === wine) {
        this.light(u, y + 0.06, z + 0.14, w / panes - 0.12, h * 0.115, 0.033, '#ffd899');
        this.box(u, y + 0.03, z + 0.179, 0.058, h - 0.155, 0.079, frame);
      }
      if (i) this.box(u - w / panes / 2, y, z + 0.16, 0.065, h, 0.07, frame);
    }
    this.box(x, y + h * 0.17, z + 0.15, w, 0.062, 0.068, frame);
    this.box(x, y - h / 2 - 0.076, z + 0.1, w + 0.25, 0.095, 0.27, frame);
  }
  planter(x: number, y: number, z: number, r = 0.49) {
    this.add(cone, x, y + 0.54 * r, z, 1.55 * r, 1.07 * r, 1.55 * r, cedar);
    this.post(x, y + 0.95 * r, z, 1.57 * r, 0.065, iron);
    for (let j = 0; j < 17; j++) {
      const u = x + r * 0.68 * Math.cos(j * 2.4),
        v = z + r * 0.65 * Math.sin(j * 2.4),
        a = y + r * (1.22 + 0.26 * Math.sin(j * 5));
      this.shrub(u, a, v, r * 0.81, r * 1.1, r * 0.66, j % 2 ? '#507b36' : '#225638');
      if (j % 3)
        this.flower(
          u,
          a + 0.48 * r,
          v,
          0.34 * r,
          0.31 * r,
          0.36 * r,
          ['#f35746', '#efb725', '#ef7194', '#fff3b8'][j % 4],
        );
    }
  }
  lamp(x: number, y: number, z: number) {
    this.box(x, y + 0.2, z + 0.11, 0.09, 0.09, 0.36, iron);
    this.post(x, y + 0.13, z + 0.27, 0.33, 0.08, iron);
    this.light(x, y, z + 0.27, 0.164, 0.23, 0.164, '#ffe5ac');
    this.post(x, y - 0.14, z + 0.27, 0.24, 0.05, iron);
  }
  deck(x: number, z: number, w: number, d: number) {
    const { base, tones, posts, edge } = this.boards;
    this.box(x, -0.195, z, w, 0.273, d, base);
    const n = Math.ceil(w / 0.174);
    for (let i = 0; i < n; i++)
      this.box(
        x - w / 2 + ((i + 0.5) * w) / n,
        -0.04,
        z,
        w / n - 0.008,
        0.08,
        d,
        tones[i % 4],
      );
    for (let i = 0; i <= w; i += 2)
      this.post(x - w / 2 + 0.1 + i, -2.64, z + d / 2 - 0.18, 0.27, 5.1, posts);
    this.box(x, -0.235, z + d / 2, w, 0.39, 0.11, edge);
  }
  rail(x: number, z: number, w: number) {
    const { base, cap } = this.boards;
    const n = Math.ceil(w / 1.9);
    for (let i = 0; i <= n; i++) this.box(x - w / 2 + (w * i) / n, 0.57, z, 0.13, 1.19, 0.13, base);
    this.box(x, 1.121, z, w + 0.2, 0.093, 0.18, cap);
    for (const y of [0.2, 0.41, 0.62, 0.83]) this.box(x, y, z, w, 0.021, 0.024, silver);
  }
}
