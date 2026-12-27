import * as T from 'three';
import type { Point } from '../../roads/network.ts';
import type { Site } from '../places.ts';
import { Joinery, type V3 } from './joinery.ts';

export type Here = {
  j: Joinery;
  // Loose parts such as shrubs, in the same frame as the building.
  shrub: (x: number, z: number, w: number, h: number, colour: string) => void;
  car: (x: number, z: number, colour: string, yaw: number, model: 'pickup' | 'wagon' | 'compact' | 'trail' | 'saloon' | 'square') => void;
  // The ground at a point, measured from the floor of the building.
  y: (x: number, z: number) => number;
  // Keep walkers and riders out of a rectangle.
  solid: (x0: number, z0: number, x1: number, z1: number, h: number) => void;
};
// A building drawn from its own corner, x along the front and z towards the visitor.
export type Landmark = Site & {
  // The survey's trees and roadside growth keep out of these.
  yards: Point[][];
  build: (here: Here) => void;
  finish?: (place: T.Group, y: Here['y']) => void;
};
export const rectangle = (x0: number, z0: number, x1: number, z1: number): Point[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];

// Concrete or timber steps climbing towards the building.
export function steps(j: Joinery, colour: string, x: number, z: number, w: number, n: number, rise: number, run = 0.3) {
  for (let i = 0; i < n; i++) j.box('plain', colour, x, (rise * (n - i)) / n / 2 - 0.3, z + run * (i + 0.5), w, (rise * (n - i)) / n + 0.6, run + 0.01);
}

// Pickets on two rails, following the ground.
export function pickets(j: Joinery, y: Here['y'], from: Point, to: Point, colour: string, options: { h?: number; gap?: number; wide?: number; lean?: number } = {}) {
  const { h = 1.05, gap = 0.15, wide = 0.085, lean = 0 } = options;
  const [x, z] = from, dx = to[0] - x, dz = to[1] - z, length = Math.hypot(dx, dz), n = Math.round(length / gap);
  const at = (t: number): V3 => [x + dx * t, y(x + dx * t, z + dz * t), z + dz * t];
  const posts = Math.max(1, Math.round(length / 2.4));
  for (let i = 0; i <= posts; i++) {
    const p = at(i / posts), q = at((i + 1) / posts);
    j.box('plain', colour, p[0], p[1] + h / 2 - 0.05, p[2], 0.11, h + 0.1, 0.11);
    if (i < posts) for (const v of [0.28, h - 0.27]) j.beam(colour, [p[0], p[1] + v, p[2]], [q[0], q[1] + v, q[2]], 0.045, 0.08);
  }
  for (let i = 0; i <= n; i++) {
    const p = at(i / n), wobble = Math.sin(i * 12.9) * lean, top = h + Math.sin(i * 7.7) * lean * 0.5;
    j.at(p[0], p[1], p[2], Math.atan2(-dz, dx), () => j.panel('plain', colour, [
      [-wide / 2, 0.06], [wide / 2, 0.06], [wide / 2 + wobble, top - wide], [wobble, top], [-wide / 2 + wobble, top - wide],
    ], 0.05, [], 0.022));
  }
}

// An old orchard tree, bare and hung with lichen.
export function bareTree(j: Joinery, x: number, y: number, z: number, h: number, seed: number) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grow = (a: T.Vector3, way: T.Vector3, length: number, thick: number, depth: number) => {
    const b = a.clone().addScaledVector(way, length);
    j.beam(['#4a4438', '#565242', '#61604a', '#6f7055'][Math.min(3, 5 - depth)], a.toArray() as V3, b.toArray() as V3, thick);
    if (!depth) return;
    const n = depth > 3 ? 3 : 2 + Math.floor(random() * 2);
    for (let i = 0; i < n; i++) {
      const next = way.clone().add(new T.Vector3(random() * 2 - 1, random() * 0.9 - 0.15, random() * 2 - 1).multiplyScalar(0.95)).normalize();
      grow(b, next, length * (0.62 + random() * 0.2), thick * 0.62, depth - 1);
    }
  };
  grow(new T.Vector3(x, y - 0.2, z), new T.Vector3(random() * 0.3 - 0.15, 1, random() * 0.3 - 0.15).normalize(), h * 0.27, h * 0.036, 5);
}

// A white pole with the maple leaf, stirring in a light wind.
export function flag(place: T.Group, x: number, y: number, z: number, h: number) {
  const pole = new T.Mesh(new T.CylinderGeometry(0.04, 0.07, h, 8), new T.MeshLambertMaterial({ color: '#dedfdc' }));
  pole.position.set(x, y + h / 2, z);
  pole.castShadow = true;
  const sheet = document.createElement('canvas');
  sheet.width = 256; sheet.height = 128;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#f4f2ee'; c.fillRect(0, 0, 256, 128);
  c.fillStyle = '#c8202c'; c.fillRect(0, 0, 64, 128); c.fillRect(192, 0, 64, 128);
  c.translate(128, 62); c.beginPath();
  const leaf = [[0, -46], [9, -29], [20, -34], [15, -10], [28, -23], [31, -15], [45, -17], [39, -3], [46, 2], [23, 21], [26, 29], [3, 26], [3, 48]];
  leaf.forEach(([u, v], i) => i ? c.lineTo(u, v) : c.moveTo(u, v));
  [...leaf].reverse().forEach(([u, v]) => c.lineTo(-u, v));
  c.fill();
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  const shape = new T.PlaneGeometry(1.8, 0.9, 12, 2), at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) { const u = at.getX(i) + 0.9; at.setZ(i, Math.sin(u * 3.4) * 0.12 * u); at.setY(i, at.getY(i) - u * u * 0.07); }
  shape.computeVertexNormals();
  const cloth = new T.Mesh(shape, new T.MeshLambertMaterial({ map, side: T.DoubleSide }));
  cloth.position.set(x + 0.95, y + h - 0.6, z);
  cloth.castShadow = true;
  place.add(pole, cloth);
}
