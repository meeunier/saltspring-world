import * as T from 'three';
import type { Model } from '../model';
import type { Mooring } from './field';

const tube = new T.CylinderGeometry(0.5, 0.5, 1, 6);
const ball = new T.SphereGeometry(0.5, 10, 8);
type Point = [number, number, number];

export function line(m: Model, a: Point, b: Point, diameter: number, colour: string) {
  const [dx, dy, dz] = b.map((v, i) => v - a[i]);
  m.add(
    tube,
    a[0] + dx / 2,
    a[1] + dy / 2,
    a[2] + dz / 2,
    diameter,
    Math.hypot(dx, dy, dz),
    diameter,
    colour,
    Math.atan2(dx, dz),
    Math.atan2(Math.hypot(dx, dz), dy),
  );
}

export function tackle(m: Model, { x, z, length, stem, yaw, key }: Mooring) {
  const forward = (r: number, h: number, side = 0): Point => [
    x + Math.sin(yaw) * r + Math.cos(yaw) * side,
    h,
    z + Math.cos(yaw) * r - Math.sin(yaw) * side,
  ];
  const bow = length / 2;
  m.add(ball, ...forward(bow + 1.65, 0.115), 0.57, 0.57, 0.57, '#f4efe1');
  const eye = forward(bow + 1.65, 0.365);
  // The catamaran uses a bridle from both bows.
  for (const side of key === 'lagoon' ? [-2.9, 2.9] : [0])
    line(m, forward(bow - 0.12, stem, side), eye, 0.035, '#d6c8ad');
}
