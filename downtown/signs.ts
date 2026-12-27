import * as T from 'three';
import { flags } from '../flag';

// One texture and one draw call across the village, even from the harbour.
export class Signs {
  private sheet = document.createElement('canvas');
  private ctx = this.sheet.getContext('2d')!;
  private vertices: number[] = [];
  private uv: number[] = [];
  private count = 0;
  // Cloth on poles beside the signs.
  readonly flags: T.Matrix4[] = [];
  private tiles = new Map<string, number>();
  constructor() {
    this.sheet.width = 2048;
    this.sheet.height = 96 * 27; // Three rows for the twelve reusable shop interiors.
  }
  add(
    frame: T.Matrix4,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    text: string | ((c: CanvasRenderingContext2D) => void),
    bg: string,
    ink: string,
    font = 'bold 62px Georgia',
    oval = false,
    tile?: string,
  ) {
    const cached = tile ? this.tiles.get(tile) : undefined;
    const i = cached ?? this.count++,
      left = (i % 4) * 512,
      top = Math.floor(i / 4) * 96,
      c = this.ctx;
    if (top + 96 > this.sheet.height) throw Error('Shop sign sheet full');
    if (cached === undefined) {
      if (tile) this.tiles.set(tile, i);
      c.save();
      c.translate(left + 256, top + 48);
      c.beginPath();
      c.rect(-256, -48, 512, 96);
      c.clip();
      if (typeof text === 'function') text(c);
      else {
        c.fillStyle = bg;
        c.strokeStyle = ink;
        c.lineWidth = 2;
        if (oval) {
          c.beginPath();
          c.ellipse(0, 0, 252, 46, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        } else {
          c.fillRect(-255, -47, 510, 94);
          c.strokeRect(-250, -43, 500, 86);
        }
        c.font = font;
        c.fillStyle = ink;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        // Keep short names readable even on a wide fascia or a circular sign.
        const available = oval ? 417 : 472;
        c.scale(Math.min(available / c.measureText(text).width, Math.max(1, (5.33 * h) / w)), 1);
        c.fillText(text, 0, 3);
      }
      c.restore();
    }
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      const p = new T.Vector3(x + (u - 0.5) * w, y + (v - 0.5) * h, z).applyMatrix4(frame);
      this.vertices.push(p.x, p.y, p.z);
      this.uv.push((left + 1 + 510 * u) / 2048, 1 - (top + 1 + 94 * (1 - v)) / this.sheet.height);
    }
  }
  finish(scene: T.Scene) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geo.computeVertexNormals();
    const map = new T.CanvasTexture(this.sheet);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const material = new T.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0x858585, alphaTest: 0.4 });
    scene.add(new T.Mesh(geo, material));
    if (this.flags.length) flags(scene, this.flags);
  }
}
