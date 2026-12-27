import * as T from 'three';
import { brush } from '../pigment.ts';
import type { Model, Point } from '../model';
import type { Obstacles } from '../obstacles';
import { sash } from './background';
import { within } from './parking';
import { fronts, insideFront } from './layout';

// survey.py measures every roof in the province's open LiDAR. A roof is a few
// overlapping blocks. Heights are in metres above the ground beside the wall.
type Shape = 'flat' | 'gable' | 'hip' | 'shed';
type Block = [x: number, z: number, angle: number, length: number, width: number, shape: Shape, eave: number, ridge: number];
export type Measured = { at: Point; parts: Block[]; roof?: string; canopy?: boolean; modelled?: boolean };
// The survey has no wall or leaf colours, and not every roof has one. These stand in.
type Palette = Record<'roofs' | 'walls' | 'trims' | 'leaves' | 'turning', string[]>;
export type Survey = { palette: Palette; trees: number[]; buildings: Measured[]; extra: (Measured & { ring: Point[] })[] };
type Plane = (x: number, z: number) => number;

const eaves = 0.45;
// No roof comes lower than this.
const least = () => 1.9;

const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const middle = (points: Point[]): Point => [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length) as Point;
const contains = (rings: Point[][], x: number, z: number) => rings.reduce((inside, ring) => inside !== within(ring, x, z), false);
// Bring a wall in under its eaves. Short jogs in the outline keep their place.
function inset(ring: Point[], distance: number): Point[] {
  const points = ring.slice(0, -1);
  const area = points.reduce((sum, [x, z], i) => {
    const [u, v] = points[(i + 1) % points.length];
    return sum + x * v - u * z;
  }, 0);
  const side = Math.sign(area) * distance;
  const result = points.map(([x, z], i): Point => {
    const [a, b] = points.at(i - 1)!, [u, v] = points[(i + 1) % points.length];
    const l = Math.hypot(x - a, z - b), m = Math.hypot(u - x, v - z);
    const p = [-(z - b) / l, (x - a) / l], q = [-(v - z) / m, (u - x) / m];
    const scale = side / Math.max(0.5, 1 + p[0] * q[0] + p[1] * q[1]);
    return [x + (p[0] + q[0]) * scale, z + (p[1] + q[1]) * scale];
  });
  return [...result, result[0]];
}
function clip(polygon: Point[], keep: Plane, sign = 1) {
  const result: Point[] = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length], u = sign * keep(...a), v = sign * keep(...b);
    if (u >= 0) result.push(a);
    if (u * v < 0) result.push([a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)]);
  });
  return result.length > 2 ? result : [];
}

// The distance in from each of two facing sides.
const facing = (reach: number, across: Plane): Plane[] => [(p, q) => reach - across(p, q), (p, q) => reach + across(p, q)];

// The roof is the lowest of its planes. The sides are positive inside the block.
function block([x, z, angle, length, width, shape, eave, ridge]: Block) {
  const c = Math.cos(angle), s = Math.sin(angle), a = length / 2, b = width / 2;
  const u: Plane = (p, q) => (p - x) * c + (q - z) * s, v: Plane = (p, q) => (q - z) * c - (p - x) * s;
  const slope = (ridge - eave) / (shape === 'shed' ? width : shape === 'hip' ? Math.min(a, b) : b);
  // A roof climbs from both long sides, a hip from all four and a shed from one.
  const climbs = [...facing(b, v), ...facing(a, u)].slice(shape === 'shed' ? 1 : 0, shape === 'hip' ? 4 : 2);
  const planes = shape === 'flat' ? [() => ridge] : climbs.map((side): Plane => (p, q) => eave + slope * side(p, q));
  const sides = [...facing(a + 0.02, u), ...facing(b + 0.02, v)];
  const at = (m: number, n: number): Point => [x + m * c - n * s, z + m * s + n * c];
  return {
    x, z, angle, length, width, shape, eave, ridge, planes, sides, at,
    height: (p: number, q: number) => Math.max(least(), planes.reduce((low, plane) => Math.min(low, plane(p, q)), 99)),
    outside: (p: number, q: number) => sides.reduce((far, side) => Math.max(far, -side(p, q)), 0),
    corners: [at(-a, -b), at(a, -b), at(a, b), at(-a, b)],
  };
}
type Roof = ReturnType<typeof block>;

export class Structures {
  private vertices: number[] = [];
  private colours: number[] = [];
  constructor(
    private details: Model,
    private ground: (x: number, z: number) => number,
    private obstacles: Obstacles,
    private palette: Palette,
    private inLane: (x: number, z: number) => boolean = () => false,
    // Show windows everywhere, not only around the harbour.
    private glazed = false,
  ) {}

  private triangle(a: Point, b: Point, c: Point, ya: number, yb: number, yc: number, colour: T.Color) {
    this.vertices.push(a[0], ya, a[1], b[0], yb, b[1], c[0], yc, c[1]);
    for (let i = 0; i < 3; i++) this.colours.push(colour.r, colour.g, colour.b);
  }
  private wall(a: Point, b: Point, ya: number, yb: number, colour: T.Color, foot: number, end = foot) {
    this.triangle(a, b, a, foot, end, ya, colour);
    this.triangle(a, b, b, ya, end, yb, colour);
  }

  build(rings: Point[][], measured: Measured, detail = Infinity) {
    const [x, z] = measured.at;
    // Hand-built shops stand in for the blocks they cover.
    const roofs: Roof[] = [], replaced: Roof[] = [];
    for (const part of measured.parts)
      (fronts.some((f) => f.depth > 3 && insideFront(part[0], part[1], 0, f)) ? replaced : roofs).push(block(part));
    if (!roofs.length) return;
    const floor = Math.max(2.8, this.ground(x, z)), bottom = floor - 6;
    const seed = Math.abs(Math.round(x * 7 + z * 13));
    const front = fronts.find((f) => !f.depth && contains(rings, f.x - Math.sin(f.angle) * 1.5, f.z - Math.cos(f.angle) * 1.5));
    const { roofs: shingles, walls: sidings, trims } = this.palette;
    const paint = (colours: string[], known = colours[seed % colours.length]) => new T.Color(known);
    const roofColour = paint(shingles, measured.roof), siding = paint(sidings, front?.wall), trim = paint(trims, front?.trim);

    // From across the harbour a box and a slab are enough.
    if (Math.hypot(x - 95, z - 420) > detail) {
      const [r] = roofs, top = floor + (r.eave + r.ridge) / 2;
      this.details.box(r.x, (bottom + top) / 2, r.z, r.length - 0.9, top - bottom, r.width - 0.9, '#' + siding.getHexString(), -r.angle);
      this.details.box(r.x, top, r.z, r.length, 0.9, r.width, '#' + roofColour.getHexString(), -r.angle);
      return;
    }

    const outline = rings.map((ring) => ring.slice(0, -1).map(([a, b]) => new T.Vector2(a, b)));
    const points = outline.flat().map((p): Point => [p.x, p.y]);
    // The outline can reach past the block a shop replaces. That margin goes too.
    const away = (list: Roof[], p: Point) => Math.min(...list.map((r) => r.outside(...p)));
    const gone = (p: Point) => away(roofs, p) > Math.max(0.01, away(replaced, p));
    // The highest roof overhead, or else the nearest.
    const highest = (p: Point) => {
      const ranks = roofs.map((r) => {
        const far = r.outside(...p);
        return far < 0.01 ? r.height(...p) : -far;
      });
      return roofs[ranks.indexOf(Math.max(...ranks))];
    };
    // The plane overhead, the lowest of the highest roof. None where a shop stands.
    const overhead = (p: Point) => {
      if (gone(p)) return;
      const lowest = highest(p).planes.reduce((low, plane) => (plane(...p) < low(...p) ? plane : low));
      return lowest(...p) > least() ? lowest : least;
    };
    const blocks = [...roofs, ...replaced];
    const lines: Plane[] = blocks.flatMap((r) => r.sides);
    const planes: Plane[] = [least, ...roofs.flatMap((r) => r.planes)];
    planes.forEach((p, i) => planes.slice(i + 1).forEach((q) => lines.push((s, t) => p(s, t) - q(s, t))));
    // Past the edge of every block the nearest one carries on. These lines part them.
    const borders = blocks.flatMap((r, i) => blocks.slice(i + 1).flatMap((q) =>
      r.sides.flatMap((e) => q.sides.map((f): Plane => (s, t) => e(s, t) - f(s, t)))));
    const every = [...lines, ...borders];
    // Some shops stand back under the eaves. Leave their porch open.
    const porches = fronts
      .filter((f) => f.depth <= 3 && Math.hypot(f.x - x, f.z - z) < 60)
      .map((f): Plane[] => {
        const c = Math.cos(f.angle), s = Math.sin(f.angle), reach = f.width / 2 + 0.4;
        const u: Plane = (p, q) => (p - f.x) * c - (q - f.z) * s, v: Plane = (p, q) => (p - f.x) * s + (q - f.z) * c;
        return [...facing(reach, u), (p, q) => v(p, q) - 0.3, (p, q) => 4 - v(p, q)];
      });
    // No wall stands where a shop does, or on its porch.
    const bare = (p: Point) => gone(p) || porches.some((sides) => sides.every((side) => side(...p) > 0));
    // The building is solid to the ground except under a canopy or a porch roof.
    let top = floor + Math.max(...roofs.flatMap((r) => [r.eave, r.ridge]));
    const solid = (piece: Point[], open = measured.canopy) => {
      const low = open ? floor + Math.min(...piece.map((p) => highest(p).height(...p))) - 0.5 : undefined;
      for (let i = 2; i < piece.length; i++) this.obstacles.roof(piece[0], piece[i - 1], piece[i], top, low);
    };
    // Cut a piece only where it overlaps, because every solid slows the walker and the camera.
    const carve = (pieces: Point[][], sides: Plane[], keep: (inside: Point[]) => Point[][]) =>
      pieces.flatMap((piece) => {
        let inside = piece;
        const beside = sides.map((side) => {
          const out = clip(inside, side, -1);
          inside = clip(inside, side);
          return out;
        });
        return inside.length ? [...beside.filter((p) => p.length), ...keep(inside)] : [piece];
      });
    // Cut a piece of the outline only where the roof above it changes.
    const lay = (piece: Point[], from: number) => {
      const at = middle(piece), plane = overhead(at);
      const inward = ([x, z]: Point): Point => [x + (at[0] - x) * 0.02, z + (at[1] - z) * 0.02];
      // No ridge may cross the piece, and no block may start or end inside it.
      const whole = blocks.every(({ sides }) =>
        sides.some((side) => piece.every((p) => side(...p) < 0.01)) || sides.every((side) => piece.every((p) => side(...p) > -0.01))) &&
        piece.every((p, i) => overhead(inward(p)) === plane && overhead(inward(middle([p, piece.at(i - 1)!]))) === plane);
      const cutters = roofs.some((r) => r.outside(...at) < 0.01) ? lines : every;
      if (!whole)
        for (let i = from; i < cutters.length; i++) {
          const signs = piece.map((p) => cutters[i](...p));
          if (signs.every((v) => v > -0.01) || signs.every((v) => v < 0.01)) continue;
          for (const sign of [1, -1]) {
            const half = clip(piece, cutters[i], sign);
            if (half.length) lay(half, i + 1);
          }
          return;
        }
      if (!plane) return;
      const heights = piece.map((p) => floor + plane(...p));
      top = Math.max(top, ...heights);
      // Every piece keeps the turn of the triangle it came from.
      for (let i = 2; i < piece.length; i++)
        this.triangle(piece[0], piece[i - 1], piece[i], heights[0], heights[i - 1], heights[i], roofColour);
    };
    let rest = T.ShapeUtils.triangulateShape(outline[0], outline.slice(1)).map((ids) => {
      const [a, b, c] = ids.map((i) => points[i]);
      return cross(a, b, c) > 0 ? [c, b, a] : [a, b, c];
    });
    // A shed roof climbs past its block. Lay every piece to find the top before the solids need it.
    for (const face of rest) lay(face, 0);
    for (const { sides } of replaced) rest = carve(rest, sides, (p) => [p]);
    rest = rest.filter((p) => !gone(middle(p)));
    for (const sides of porches) rest = carve(rest, sides, (p) => (solid(p, true), []));
    for (const piece of rest) solid(piece);

    // Split an edge the same way, and join what turns out to be one slope. A
    // step between roofs also depends on the one a little beyond it.
    const split = (a: Point, b: Point, open: Plane[] = [], dx = 0, dz = 0) => {
      const cuts: [number, boolean][] = [[0, true], [1, true]];
      [...open, ...every].forEach((line, i) => {
        const u = line(...a), t = u / (u - line(...b));
        if (t > 1e-4 && t < 1 - 1e-4) cuts.push([t, i < open.length]);
      });
      const at = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      // Merge cuts in the same place before asking what lies on either side.
      const apart = cuts.sort((p, q) => p[0] - q[0]).filter(([t, keep], i) => {
        const next = cuts[i + 1];
        if (!next || next[0] - t > 1e-4) return true;
        next[1] ||= keep;
      });
      const above = apart.slice(1).map(([t], i) => {
        const [x, z] = at((apart[i][0] + t) / 2);
        return [overhead([x, z]), dx || dz ? overhead([x + dx, z + dz]) : least];
      });
      const kept = apart.filter(([, keep], i) => keep || above[i - 1].some((plane, k) => plane !== above[i][k])).map(([t]) => at(t));
      return kept.slice(1).map((b, i): [Point, Point] => [kept[i], b]);
    };
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        for (const [a, b] of split(ring[i - 1], ring[i])) {
          const at = middle([a, b]);
          if (gone(at)) continue;
          const r = highest(at), p = floor + r.height(...a), q = floor + r.height(...b), lip = r.shape === 'flat' ? 0.38 : 0.02;
          // A flat roof hides behind a parapet. A pitched one shows its fascia.
          this.wall(a, b, p + lip, q + lip, trim, p - 0.27, q - 0.27);
        }
      }
    // The wall of a courtyard stands back from it, not in it.
    const walls = rings.map((ring, i) => inset(ring, i ? -eaves : eaves));
    // Cars pass under a covered entrance, so it stands on posts.
    if (measured.canopy) {
      for (const [a, b] of walls[0].slice(1)) {
        if (this.inLane(a, b)) continue;
        const height = floor + highest([a, b]).height(a, b) - bottom - 0.3;
        this.details.box(a, bottom + height / 2, b, 0.5, height, 0.5, '#' + trim.getHexString());
      }
      return;
    }
    for (const wall of walls)
      for (let i = 1; i < wall.length; i++) {
        for (const [a, b] of split(wall[i - 1], wall[i], porches.flat())) {
          const at = middle([a, b]);
          if (bare(at)) continue;
          const r = highest(at);
          this.wall(a, b, floor + r.height(...a), floor + r.height(...b), siding, bottom);
        }
        if (this.glazed || Math.abs(x) < 360 && z > -320 && z < 720) this.windows(wall[i - 1], wall[i], floor, (p) => (bare(p) ? 0 : highest(p).height(...p)));
      }
    // Where a tall block meets a low one, its wall carries on above the lower
    // roof, as far as the walls outside.
    if (roofs.length > 1)
      for (const r of roofs)
        r.corners.forEach((corner, i) => {
          const next = r.corners[(i + 1) % 4], [x, z] = r.corners.at(i - 1)!;
          const l = Math.hypot(corner[0] - x, corner[1] - z) * 10, dx = (corner[0] - x) / l, dz = (corner[1] - z) / l;
          const ends = walls.flatMap((wall) => wall.slice(1).flatMap((b, j): Plane[] =>
            cross(corner, next, wall[j]) * cross(corner, next, b) < 0 ? [(p, q) => cross(wall[j], b, [p, q])] : []));
          for (const [a, b] of split(corner, next, ends, dx, dz)) {
            const at = middle([a, b]);
            if (highest(at) !== r || !contains(walls, ...at)) continue;
            const beyond: Point = [at[0] + dx, at[1] + dz];
            if (r.height(...at) - highest(beyond).height(...beyond) > 0.12) this.wall(a, b, floor + r.height(...a), floor + r.height(...b), siding, floor + 1.7);
          }
        });
    // Fans and vents on the big flat roofs.
    const [main] = roofs;
    if (main.shape === 'flat' && main.length * main.width > 150)
      for (let i = 0; i < 5; i++) {
        const p = main.at((((seed * i) % 7) - 3) * 0.1 * main.length, (((seed + i * 3) % 7) - 3) * 0.1 * main.width);
        if (contains(walls, ...p))
          this.details.box(p[0], floor + main.ridge + 0.4, p[1], 1.2 + (i % 3) * 0.5, 0.8, 1.3, i % 2 ? '#a9aaa5' : '#82878a', -main.angle);
      }
  }

  private windows(a: Point, b: Point, floor: number, height: (p: Point) => number) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), yaw = -Math.atan2(dz, dx);
    const count = Math.floor(length / 3.65);
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count, x = a[0] + dx * t, z = a[1] + dz * t;
      if (insideFront(x, z, 1.4)) continue;
      const top = height([x, z]);
      for (let level = 1.45; level < top - 0.7; level += 2.85)
        if (this.glazed || z > 100 && x > -270 && x < 210) this.details.add(sash, x, floor + level, z, 1.7, 1.22, 0.19, '#e9e0ce', yaw);
        else this.details.light(x, floor + level, z, 1.6, 1.06, 0.16, '#fff0c5', yaw);
    }
  }

  finish(scene: T.Object3D) {
    if (!this.vertices.length) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, brush(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'facade'));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
