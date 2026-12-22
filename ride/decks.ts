import type { Point } from '../model.ts';
import { boardwalkPath } from '../waterfront/boardwalk.ts';
import { apron, deck, wharfLocal } from '../waterfront/wharf-layout.ts';

// The government wharf and Mouat's boardwalk are mapped, but stand over water.
const boards = 4.17, half = 1.72;
const end = boardwalkPath.at(-1)!;
// The terrace continues along the back wall towards Dragonfly.
const walk: Point[] = [...boardwalkPath.map((p): Point => [p.x, p.y]), [end.x + 22 * Math.cos(0.67), end.y + 22 * Math.sin(0.67)]];

function inside(x: number, z: number, ring: Point[]) {
  let within = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if (b > z !== d > z && x < a + ((z - b) * (c - a)) / (d - b)) within = !within;
  }
  return within;
}

export function deckHeight(x: number, z: number) {
  if (x < 20 || x > 200 || z < 370 || z > 480) return -Infinity;
  for (let i = 1; i < walk.length; i++) {
    const [a, b] = walk[i - 1], [c, d] = walk[i];
    const dx = c - a, dz = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - a - t * dx, z - b - t * dz) < half) return boards;
  }
  const [u, v] = wharfLocal(x, z);
  return inside(u, v, apron) ? deck : -Infinity;
}
