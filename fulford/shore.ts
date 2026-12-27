import type { BufferGeometry } from 'three';

type Point = [x: number, y: number, z: number];

// coast.py lays a plain slope from the crown to 0.7 m below the datum along each
// length of shore, then scatters faceted stones over it in the same mesh.
const toe = Math.fround(-0.7);
export function shoreline(rock: BufferGeometry) {
  const position = rock.getAttribute('position'), order = rock.index!;
  const slope: number[] = [], line: [Point, Point][] = [];
  for (let i = 0; i < order.count; i += 3) {
    const face = [0, 1, 2].map((j) => order.getX(i + j));
    if (face.some((v) => position.getY(v) === toe)) slope.push(...face);
  }
  // Each length is four vertices: two along the crown, then two along the toe.
  for (const v of new Set(slope))
    if (position.getY(v) !== toe && position.getY(v + 1) !== toe && slope.includes(v + 1))
      line.push([v, v + 1].map((k) => [position.getX(k), position.getY(k), position.getZ(k)]) as [Point, Point]);
  return { slope, line };
}

// Metres out from the crown towards the water, negative on the land.
export function offshore(line: [Point, Point][], x: number, z: number) {
  let best = Infinity, side = 0, crown = 3, along = 0, start = 0, heading = 0;
  for (const [[a, h, b], [c, k, d]] of line) {
    const u = c - a, v = d - b, length = Math.hypot(u, v);
    const t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / length ** 2));
    const dx = x - a - t * u, dz = z - b - t * v, distance = Math.hypot(dx, dz);
    const out = (dz * u - dx * v) / length;
    // Two lengths tie at a corner. The one more nearly side-on decides.
    if (distance < best - 1e-6 || (distance < best + 1e-6 && Math.abs(out) > Math.abs(side))) {
      best = Math.min(best, distance);
      side = out;
      crown = h + t * (k - h);
      along = start + t * length;
      heading = Math.atan2(v, u);
    }
    start += length;
  }
  return { out: best * Math.sign(side || 1), crown, along, heading };
}
