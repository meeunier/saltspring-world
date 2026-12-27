import * as T from 'three';
import { bulbs } from '../../model.ts';

// Walls, roofs and windows for the hand-built landmarks. Each is drawn in its
// own frame: x along the front, y up from the floor and z out of the building.
export type Finish = 'laps' | 'shingles' | 'slates' | 'battens' | 'stone' | 'metal' | 'plain' | 'glass';
export type V3 = [number, number, number];
type Ring = [number, number][];

// Metres across one repeat of each texture.
const repeat: Record<Finish, number> = { laps: 1.6, shingles: 2, slates: 2.4, battens: 1.6, stone: 3, metal: 1.6, plain: 4, glass: 4 };

function canvas(size: number, paint: (c: CanvasRenderingContext2D, random: () => number) => void, seed = 7) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = size;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  paint(sheet.getContext('2d')!, random);
  return sheet;
}
const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

// Overlapping courses with a shadow under each lower edge.
function courses(rows: number, pieces: number, tone: number, gap: number) {
  return canvas(512, (c, random) => {
    const h = 512 / rows;
    for (let j = 0; j < rows; j++) {
      const cuts: number[] = [];
      if (pieces) for (let x = random() * 20; x < 512; x += (512 / pieces) * (0.55 + random() * 0.9)) cuts.push(x);
      else cuts.push(0);
      cuts.forEach((x, i) => {
        const w = (cuts[i + 1] ?? cuts[0] + 512) - x, v = 255 - random() * tone;
        for (const at of [x, x - 512]) {
          const fade = c.createLinearGradient(0, j * h, 0, (j + 1) * h);
          fade.addColorStop(0, grey(v * 0.74));
          fade.addColorStop(0.35, grey(v * 0.94));
          fade.addColorStop(1, grey(v));
          c.fillStyle = fade;
          c.fillRect(at, j * h, w, h);
          if (pieces) { c.fillStyle = grey(0, 0.5); c.fillRect(at, j * h, gap, h); }
        }
      });
      for (let i = 0; i < 46; i++) {
        c.fillStyle = grey(random() < 0.5 ? 0 : 255, 0.05);
        if (pieces) c.fillRect(random() * 512, j * h, 1, h);
        else c.fillRect(random() * 512, j * h + random() * h, 30 + random() * 160, 1);
      }
      c.fillStyle = grey(0, 0.62);
      c.fillRect(0, (j + 1) * h - h * 0.07, 512, h * 0.07);
    }
  });
}
function ribs(count: number, width: number, dark: number) {
  return canvas(512, (c, random) => {
    c.fillStyle = grey(238);
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 500; i++) { c.fillStyle = grey(random() < 0.5 ? 60 : 255, 0.05); c.fillRect(random() * 512, random() * 512, 1 + random() * 2, 40 + random() * 200); }
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) * 512) / count;
      c.fillStyle = grey(255);
      c.fillRect(x - width / 2, 0, width, 512);
      c.fillStyle = grey(0, dark);
      c.fillRect(x + width / 2, 0, 5, 512);
      c.fillStyle = grey(0, dark * 0.4);
      c.fillRect(x - width / 2 - 3, 0, 3, 512);
    }
  });
}
// Rounded fieldstones in pale mortar, most of them grey, a few pink or green.
function fieldstone() {
  return canvas(512, (c, random) => {
    const n = 11, spots: [number, number, string, number][] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = 158 + random() * 66, pick = random();
      const [r, g, b] = pick < 0.07 ? [1.12, 0.92, 0.86] : pick < 0.12 ? [0.92, 1, 0.92] : pick < 0.19 ? [1.08, 1, 0.86] : pick < 0.45 ? [1.06, 1, 0.94] : [1, 1, 1.01];
      spots.push([(i + 0.5 + (random() - 0.5) * 0.85 + (j % 2) * 0.4) * (512 / n), (j + 0.5 + (random() - 0.5) * 0.7) * (512 / n), [v * r, v * g, v * b].join(), 0.8 + random() * 0.5]);
    }
    const colours = spots.map((s) => s[2].split(',').map(Number));
    const pixels = c.createImageData(512, 512);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      let first = 1e9, second = 1e9, which = 0;
      const row = Math.floor((y / 512) * n);
      for (let dj = -2; dj <= 2; dj++) for (let i = 0; i < n; i++) {
        const k = ((row + dj + n) % n) * n + i, [u, v, , flat] = spots[k];
        const dx = Math.abs(x - u) % 512, dy = Math.abs(y - v), ax = Math.min(dx, 512 - dx) * flat, ay = Math.min(dy, 512 - dy) * 1.25;
        const d = Math.hypot(ax, ay);
        if (d < first) { second = first; first = d; which = k; } else if (d < second) second = d;
      }
      const edge = Math.min(1, Math.max(0, (second - first - 2) / 4)), dome = 0.86 + 0.2 * Math.min(1, (second - first) / 26);
      const speck = 0.94 + 0.12 * random(), at = (y * 512 + x) * 4;
      for (let k = 0; k < 3; k++) pixels.data[at + k] = ([176, 172, 162][k] * (1 - edge) * 0.8 + colours[which][k] * edge * dome) * speck;
      pixels.data[at + 3] = 255;
    }
    c.putImageData(pixels, 0, 0);
  });
}
const blotches = () => canvas(256, (c, random) => {
  c.fillStyle = grey(246);
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) { c.fillStyle = grey(random() < 0.6 ? 90 : 255, 0.045); c.beginPath(); c.arc(random() * 256, random() * 256, 2 + random() * 16, 0, 7); c.fill(); }
});

let shared: Record<Finish, T.Material> | undefined;
function finishes() {
  if (shared) return shared;
  const surface = (sheet: HTMLCanvasElement, bump: number, roughness: number, metalness = 0) => {
    const map = new T.CanvasTexture(sheet);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: bump, roughness, metalness, vertexColors: true, side: T.DoubleSide });
  };
  const glass = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, side: T.DoubleSide, emissiveIntensity: 0.6 });
  // Share the colour itself, so the rooms light up in the evening with the island's lamps.
  glass.emissive = bulbs.color;
  // Panes mirror the sky above and the darker trees below.
  glass.onBeforeCompile = (shader) => {
    // The darkest panes belong to vehicles and stay unlit.
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=smoothstep(.012,.028,vColor.g);').replace('#include <opaque_fragment>', `
      #ifdef USE_FOG
        vec3 mirror=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float graze=.10+.6*pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        outgoingLight+=graze*mix(vec3(.05,.07,.05),fogColor,smoothstep(-.06,.32,mirror.y));
      #endif
      #include <opaque_fragment>`);
  };
  return shared = {
    laps: surface(courses(10, 0, 0, 0), 1.6, 0.84),
    shingles: surface(courses(13, 14, 46, 2), 2, 0.94),
    slates: surface(courses(15, 9, 40, 2), 1.2, 1),
    battens: surface(ribs(6, 16, 0.5), 1.5, 0.88),
    stone: surface(fieldstone(), 5, 0.96),
    metal: surface(ribs(4, 9, 0.45), 0.9, 0.62, 0.08),
    plain: surface(blotches(), 0.3, 0.86),
    glass,
  };
}

export class Joinery {
  private parts = new Map<Finish, { position: number[]; uv: number[]; colour: number[] }>();
  private tint = new T.Color();
  private frame = new T.Matrix4();
  private point = new T.Vector3();

  // Draw what follows from another corner of the building, turned by yaw.
  at(x: number, y: number, z: number, yaw = 0, draw?: () => void) {
    const before = this.frame.clone();
    this.frame.multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    draw?.();
    this.frame.copy(before);
    return this;
  }
  private triangle(finish: Finish, colour: string, points: V3[], uv: [number, number][]) {
    if (!this.parts.has(finish)) this.parts.set(finish, { position: [], uv: [], colour: [] });
    const part = this.parts.get(finish)!;
    this.tint.set(colour);
    points.forEach((p, i) => {
      this.point.set(...p).applyMatrix4(this.frame);
      part.position.push(this.point.x, this.point.y, this.point.z);
      part.uv.push(uv[i][0] / repeat[finish], uv[i][1] / repeat[finish]);
      part.colour.push(this.tint.r, this.tint.g, this.tint.b);
    });
  }
  // A flat face through the corners, in order. The texture runs level along it.
  face(finish: Finish, colour: string, ...ring: V3[]) {
    const [a, b, c] = ring.map((p) => new T.Vector3(...p)), normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const across = Math.abs(normal.y) > 0.98 ? new T.Vector3(1, 0, 0) : new T.Vector3(normal.z, 0, -normal.x).normalize(), rise = normal.clone().cross(across);
    if (rise.y < 0) rise.negate();
    const uv = ring.map((p): [number, number] => { const q = new T.Vector3(...p); return [q.dot(across), q.dot(rise)]; });
    for (let i = 2; i < ring.length; i++) this.triangle(finish, colour, [ring[0], ring[i - 1], ring[i]], [uv[0], uv[i - 1], uv[i]]);
  }
  box(finish: Finish, colour: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
    this.face(finish, colour, [a, c, g], [b, c, g], [b, e, g], [a, e, g]);
    this.face(finish, colour, [b, c, f], [a, c, f], [a, e, f], [b, e, f]);
    this.face(finish, colour, [b, c, g], [b, c, f], [b, e, f], [b, e, g]);
    this.face(finish, colour, [a, c, f], [a, c, g], [a, e, g], [a, e, f]);
    this.face(finish, colour, [a, e, g], [b, e, g], [b, e, f], [a, e, f]);
    this.face(finish, colour, [a, c, f], [b, c, f], [b, c, g], [a, c, g]);
  }
  // A square timber between two points.
  beam(colour: string, a: V3, b: V3, wide: number, tall = wide, finish: Finish = 'plain') {
    const from = new T.Vector3(...a), to = new T.Vector3(...b), length = from.distanceTo(to);
    const before = this.frame.clone(), turn = new T.Matrix4();
    const along = to.clone().sub(from).normalize(), steep = Math.abs(along.y) > 0.99;
    const across = steep ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0).cross(along).normalize(), up = along.clone().cross(across);
    turn.makeBasis(across, up, along).setPosition(from.add(to).multiplyScalar(0.5));
    this.frame.multiply(turn);
    this.box(finish, colour, 0, 0, 0, wide, tall, length);
    this.frame.copy(before);
  }
  // A shape in the plane of the wall, pushed out to depth z.
  panel(finish: Finish, colour: string, ring: Ring, z: number, holes: Ring[] = [], edge = 0) {
    const flat = (r: Ring) => r.map(([x, y]) => new T.Vector2(x, y));
    const outline = flat(ring), inner = holes.map(flat);
    if (T.ShapeUtils.isClockWise(outline)) outline.reverse();
    for (const h of inner) if (!T.ShapeUtils.isClockWise(h)) h.reverse();
    const all = [...outline, ...inner.flat()];
    for (const ids of T.ShapeUtils.triangulateShape(outline, inner))
      this.triangle(finish, colour, ids.map((i): V3 => [all[i].x, all[i].y, z]), ids.map((i) => [all[i].x, all[i].y]));
    if (edge) for (const r of [outline, ...inner]) r.forEach((p, i) => {
      const q = r[(i + 1) % r.length];
      this.face(finish, colour, [p.x, p.y, z - edge], [q.x, q.y, z - edge], [q.x, q.y, z], [p.x, p.y, z]);
    });
  }
  // A window with its casing, sill and glazing bars. An arch makes it a lancet.
  window(x: number, y: number, w: number, h: number, options: { arch?: number; across?: number; down?: number; trim?: string; bars?: string; glass?: string; casing?: number; sill?: boolean } = {}) {
    const { arch = 0, across = 2, down = 2, trim = '#eeeae0', bars = trim, glass = '#263238', casing = 0.12, sill = true } = options;
    const outer = opening(x, y, w + casing * 2, h + casing * (arch ? 1.4 : 1), arch && arch + casing * 0.8), inner = opening(x, y + (sill ? 0.02 : 0), w, h, arch);
    this.panel('plain', trim, outer, 0.07, [inner], 0.09);
    this.panel('glass', glass, inner, 0.015);
    const top = (u: number) => arch ? y + h - arch + arch * lancet(Math.abs(u - x) / (w / 2)) : y + h;
    for (let i = 1; i < across; i++) {
      const u = x - w / 2 + (w * i) / across, up = top(u);
      this.box('plain', bars, u, (y + up) / 2, 0.035, 0.045, up - y, 0.04);
    }
    for (let j = 1; j < down; j++) {
      const v = y + ((h - arch * 0.55) * j) / down;
      this.box('plain', bars, x, v, 0.035, w, down === 2 ? 0.07 : 0.04, 0.045);
    }
    if (sill) this.box('plain', trim, x, y - 0.06, 0.09, w + casing * 2 + 0.12, 0.09, 0.18);
  }
  // Two slopes over a rectangle, ridge along z, with boards at the gables.
  gable(finish: Finish, colour: string, x: number, z0: number, z1: number, half: number, eave: number, ridge: number, trim: string, over = 0.35, ends = 0.35, thick = 0.14) {
    const pitch = (ridge - eave) / half, reach = half + over, low = eave - pitch * over, a = z0 - ends, b = z1 + ends;
    for (const s of [-1, 1]) {
      const top: V3[] = [[x, ridge + thick, a], [x, ridge + thick, b], [x + s * reach, low + thick, b], [x + s * reach, low + thick, a]];
      this.face(finish, colour, ...top);
      this.face('plain', trim, ...top.map(([u, v, w]): V3 => [u, v - thick, w]));
      this.box('plain', trim, x + s * reach, low + thick / 2 - 0.03, (a + b) / 2, 0.05, thick + 0.1, b - a);
      for (const end of [a, b]) this.beam(trim, [x, ridge + thick / 2 - 0.05, end], [x + s * reach, low + thick / 2 - 0.05, end], 0.06, thick + 0.16);
    }
    this.box(finish, colour, x, ridge + thick + 0.02, (a + b) / 2, 0.24, 0.05, b - a);
  }
  // A prism or a spire on a regular base.
  spire(finish: Finish, colour: string, x: number, y: number, z: number, sides: number, low: number, high: number, h: number, turn = Math.PI / sides) {
    const at = (i: number, r: number, v: number): V3 => { const a = turn + (i / sides) * Math.PI * 2; return [x + Math.sin(a) * r, v, z + Math.cos(a) * r]; };
    for (let i = 0; i < sides; i++)
      if (high > 0.01) this.face(finish, colour, at(i, low, y), at(i + 1, low, y), at(i + 1, high, y + h), at(i, high, y + h));
      else this.face(finish, colour, at(i, low, y), at(i + 1, low, y), [x, y + h, z]);
  }
  cross(colour: string, x: number, y: number, z: number, h: number, thick = 0.07) {
    this.box('plain', colour, x, y + h / 2, z, thick, h, thick);
    this.box('plain', colour, x, y + h * 0.68, z, h * 0.56, thick, thick);
  }
  // Handrail on posts, for steps, ramps and terraces.
  rail(colour: string, points: V3[], h = 0.95) {
    points.forEach((p, i) => {
      this.box('plain', colour, p[0], p[1] + h / 2, p[2], 0.05, h, 0.05);
      if (!i) return;
      const q = points[i - 1];
      for (const v of [h, h * 0.52]) this.beam(colour, [q[0], q[1] + v, q[2]], [p[0], p[1] + v, p[2]], 0.05);
    });
  }
  bake(group: T.Group, x: number, y: number, z: number, yaw: number) {
    const place = new T.Group();
    place.position.set(x, y, z);
    place.rotation.y = yaw;
    for (const [finish, { position, uv, colour }] of this.parts) {
      const shape = new T.BufferGeometry();
      shape.setAttribute('position', new T.Float32BufferAttribute(position, 3));
      shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      shape.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
      shape.computeVertexNormals();
      const mesh = new T.Mesh(shape, finishes()[finish]);
      mesh.castShadow = finish !== 'glass';
      mesh.receiveShadow = true;
      place.add(mesh);
    }
    group.add(place);
    this.parts.clear();
    return place;
  }
}

// Height of a pointed arch at t, from the middle (0) to the side (1).
export const lancet = (t: number) => Math.sqrt(Math.max(0, 4 - (1 + Math.min(1, t)) ** 2)) / Math.sqrt(3);
export function opening(x: number, y: number, w: number, h: number, arch = 0): Ring {
  if (!arch) return [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
  const ring: Ring = [[x - w / 2, y], [x + w / 2, y]];
  for (let i = 0; i <= 14; i++) {
    const t = 1 - i / 7;
    ring.push([x + (t * w) / 2, y + h - arch + arch * lancet(Math.abs(t))]);
  }
  return ring;
}
export function circle(x: number, y: number, r: number, n = 24): Ring {
  return Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * Math.PI * 2), y + r * Math.sin((i / n) * Math.PI * 2)]);
}

// Painted lettering on one sheet, cut out over whatever is behind it.
export function lettering(group: T.Object3D, w: number, h: number, scale: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * scale);
  sheet.height = Math.round(h * scale);
  const c = sheet.getContext('2d')!;
  c.scale(scale, scale);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  paint(c, w, h);
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.35 }));
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
