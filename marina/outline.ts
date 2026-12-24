import { marinaFloats, rubRailWidth } from '../boats/salt-spring';
import type { Model, Point } from '../model';
import { approach, dockFittings, hingeAt } from './sites';

const alloy = '#cfd1ce', rust = '#6a4231';

// The marina as plain boxes. Only the baked overview draws this version.
export function marinaOutline(fixed: Model, floats: Model) {
  for (const [a, b, width] of marinaFloats) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    const uv = (t: number, side: number): Point => [
      a[0] + dx * t + (dz * side) / length,
      a[1] + dz * t - (dx * side) / length,
    ];
    floats.beam(a, b, 0.22, width, 0.65, '#51595a');
    floats.beam(a, b, 0.6, width + 0.08, 0.21, '#8d8579');
    for (const k of [-1, 1])
      floats.beam(uv(0, (k * width) / 2), uv(1, (k * width) / 2), 0.6, rubRailWidth, 0.5, '#726d61');
    for (let j = 1; j < length; j += 1.65)
      floats.beam(uv(j / length, -width / 2), uv(j / length, width / 2), 0.707, 0.022, 0.01, '#6d665c');
  }
  const { piles, pedestals } = dockFittings(marinaFloats);
  for (const { x, z } of piles) {
    fixed.post(x, -1.5, z, 0.54, 10, rust);
    fixed.post(x, 3.6, z, 0.57, 0.24, '#eee6d5');
  }
  for (const { x, z, yaw } of pedestals) floats.box(x, 1.18, z, 0.26, 0.95, 0.28, '#b4b7b5', yaw);
  // The fixed approach and the level span with the gate.
  const from: Point = [...approach.from], bend: Point = [...approach.to], hinge: Point = [hingeAt[0], hingeAt[2]];
  for (const [a, b] of [[from, bend], [bend, hinge]]) {
    fixed.beam(a, b, 3.85, 2.5, 0.24, '#8f887c');
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / span, v = (b[1] - a[1]) / span;
    for (const side of [-1, 1]) {
      const at = (s: number): Point => [a[0] + u * s + v * side * 1.25, a[1] + v * s - u * side * 1.25];
      fixed.beam(at(0), at(span), 5.05, 0.105, 0.09, alloy);
      for (let i = 0; i <= 8; i++) {
        const [x, z] = at((i * span) / 8);
        fixed.post(x, 4.5, z, 0.08, 1.05, alloy);
        if (i % 4 === 0) fixed.post(x, 0.2, z, 0.32, 7, rust);
      }
    }
  }
  fixed.box(-97.75, 3.81, -147.291, 2.9, 0.39, 5.151, '#8f887c', 0.204);
}
