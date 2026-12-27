import * as T from 'three';

// Index the horizontal footprint and highest point of each solid. Only the
// current neighbourhood is queried, even in the large stands behind town.
const cell = 24;
const key = (i: number, j: number) => i * 65536 + j;
const clearance = 0.88;
const margin = 0.78;
const approach = 0.95;
type Solid = {
  bottom: number;
  top: number;
  floating: boolean;
  distance: (x: number, z: number) => number;
  pushOut: (x: number, z: number, radius: number) => { x: number; z: number } | undefined;
};
type Bin = { ceiling: number; trees: number[]; solids: Solid[]; sidewalks?: T.Triangle[] };
const point = new T.Vector3(),
  nearest = new T.Vector3();

function treeTrunkRadius(canopyRadius: number) {
  return Math.min(0.55, Math.max(0.24, canopyRadius * 0.14));
}

function closestPointOnSegment2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const abx = bx - ax,
    abz = bz - az;
  const len2 = abx * abx + abz * abz;
  const t = len2 > 1e-9 ? T.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / len2, 0, 1) : 0;
  return { x: ax + abx * t, z: az + abz * t };
}

export class Obstacles {
  private readonly down = new T.Ray(new T.Vector3(), new T.Vector3(0, -1, 0));
  private bins = new Map<number, Bin>();
  // Moving cars, replaced every frame. Half lengths and half widths.
  readonly movers: { x: number; z: number; dx: number; dz: number; length: number; width: number; bottom: number; top: number }[] = [];

  // Slide a person or bike out of any car it touches.
  private dodge(x: number, z: number, footY: number, radius: number) {
    let collided = false;
    for (const m of this.movers) {
      const u = x - m.x, v = z - m.z, reach = m.length + m.width + radius;
      if (u * u + v * v > reach * reach || footY < m.bottom || footY > m.top) continue;
      const along = u * m.dx + v * m.dz, across = u * m.dz - v * m.dx;
      const a = m.length + radius - Math.abs(along), b = m.width + radius - Math.abs(across);
      if (a <= 0 || b <= 0) continue;
      collided = true;
      const push = a < b ? Math.sign(along || 1) * a : Math.sign(across || 1) * b;
      x += a < b ? m.dx * push : m.dz * push;
      z += a < b ? m.dz * push : -m.dx * push;
    }
    return { x, z, collided };
  }

  private cover(x: number, z: number, w: number, d: number, add: (bin: Bin) => void) {
    const pad = margin + approach;
    for (let i = Math.floor((x - w - pad) / cell); i <= Math.floor((x + w + pad) / cell); i++)
      for (let j = Math.floor((z - d - pad) / cell); j <= Math.floor((z + d + pad) / cell); j++) {
        const id = key(i, j);
        let bin = this.bins.get(id);
        if (!bin) this.bins.set(id, (bin = { ceiling: -Infinity, trees: [], solids: [] }));
        add(bin);
      }
  }

  // Drop the trees in an area that a closer survey replaces.
  forget(area: (x: number, z: number) => boolean) {
    for (const bin of this.bins.values()) {
      if (!bin.trees.length) continue;
      const kept: number[] = [];
      for (let i = 0; i < bin.trees.length; i += 4) if (!area(bin.trees[i], bin.trees[i + 1])) kept.push(...bin.trees.slice(i, i + 4));
      if (kept.length === bin.trees.length) continue;
      bin.trees = kept;
      bin.ceiling = Math.max(...bin.solids.map((s) => s.top), -Infinity);
      for (let i = 3; i < kept.length; i += 4) bin.ceiling = Math.max(bin.ceiling, kept[i]);
    }
  }

  // Use the actual roof triangles so courtyards and alleys remain open.
  roof(a: number[], b: number[], c: number[], top: number, bottom = -Infinity) {
    const triangle = new T.Triangle(...[a, b, c].map(([x, z]) => new T.Vector3(x, 0, z)));
    const bounds = new T.Box3().setFromPoints([triangle.a, triangle.b, triangle.c]);
    const centre = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const edges: [number[], number[]][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    const solid: Solid = {
      bottom,
      top,
      floating: false,
      distance(x, z) {
        point.set(x, 0, z);
        return triangle.closestPointToPoint(point, nearest).distanceTo(point);
      },
      pushOut(px, pz, radius) {
        point.set(px, 0, pz);
        triangle.closestPointToPoint(point, nearest);
        const dx = px - nearest.x,
          dz = pz - nearest.z;
        const dist = Math.hypot(dx, dz);
        if (dist >= radius) return undefined;
        if (dist > 1e-6) {
          const scale = radius / dist;
          return { x: nearest.x + dx * scale, z: nearest.z + dz * scale };
        }
        // Inside the footprint: push through the nearest triangle edge.
        let bestX = px,
          bestZ = pz,
          bestDist = Infinity;
        for (const [p0, p1] of edges) {
          const edgePt = closestPointOnSegment2D(px, pz, p0[0], p0[1], p1[0], p1[1]);
          const d = Math.hypot(px - edgePt.x, pz - edgePt.z);
          if (d < bestDist) {
            bestDist = d;
            bestX = edgePt.x;
            bestZ = edgePt.z;
          }
        }
        const ex = bestX - px,
          ez = bestZ - pz;
        const elen = Math.hypot(ex, ez);
        if (elen > 1e-6) {
          return { x: bestX + (ex / elen) * radius, z: bestZ + (ez / elen) * radius };
        }
        const cx = px - centre.x,
          cz = pz - centre.z;
        const clen = Math.hypot(cx, cz) || 1;
        return { x: px + (cx / clen) * radius, z: pz + (cz / clen) * radius };
      },
    };
    this.cover(centre.x, centre.z, size.x / 2, size.z / 2, (bin) => {
      bin.ceiling = Math.max(bin.ceiling, top);
      bin.solids.push(solid);
    });
  }

  collect(root: T.Object3D, floating = false) {
    root.updateWorldMatrix(true, true);
    const seen = new Set<T.InstancedBufferAttribute>();
    const matrix = new T.Matrix4(),
      centre = new T.Vector3(),
      size = new T.Vector3();
    root.traverse((mesh) => {
      // Index the actual slabs so sloping sidewalks and curb ramps support
      // the walker without making the curbs barriers to movement.
      if (mesh instanceof T.Mesh && mesh.userData.sidewalk) {
        const { index, attributes: { position } } = mesh.geometry;
        const vertices: T.Vector3[] = Array.from({ length: position.count }, (_, i) =>
          new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
        const vertex = (i: number) => vertices[index ? index.getX(i) : i];
        const bounds = new T.Box3();
        for (let i = 0; i < (index?.count ?? position.count); i += 3) {
          const triangle = new T.Triangle(vertex(i), vertex(i + 1), vertex(i + 2));
          bounds.makeEmpty().expandByPoint(triangle.a).expandByPoint(triangle.b).expandByPoint(triangle.c);
          bounds.getCenter(centre);
          bounds.getSize(size);
          this.cover(centre.x, centre.z, size.x / 2, size.z / 2, (bin) => (bin.sidewalks ??= []).push(triangle));
        }
        return;
      }
      // The close and distant tree meshes share the same instance transforms.
      if (!(mesh instanceof T.InstancedMesh) || seen.has(mesh.instanceMatrix) || mesh.userData.groundCover)
        return;
      seen.add(mesh.instanceMatrix);
      const shape = mesh.geometry;
      if (shape.userData.ignoreObstacle) return;
      if (!shape.boundingBox) shape.computeBoundingBox();
      const bounds = shape.boundingBox!;
      bounds.getSize(size).multiplyScalar(0.5);
      let radius = 0;
      if (mesh.userData.tree) {
        const attr = shape.getAttribute('position');
        for (let j = 0; j < attr.count; j++)
          radius = Math.max(radius, Math.hypot(attr.getX(j), attr.getZ(j)));
      }
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        matrix.premultiply(mesh.matrixWorld);
        const e = matrix.elements;
        if (mesh.userData.tree) {
          const r = radius * Math.hypot(e[0], e[2]);
          const top = e[13] + bounds.max.y * e[5];
          this.cover(e[12], e[14], r, r, (bin) => {
            bin.ceiling = Math.max(bin.ceiling, top);
            bin.trees.push(e[12], e[14], r, top);
          });
          continue;
        }
        // Project the three transformed half axes onto the horizontal plane.
        // This keeps an angled roof or a rotated shop out of the street.
        const length = Math.hypot(e[0], e[2]);
        const u = length ? e[0] / length : 1,
          v = length ? e[2] / length : 0;
        const w =
          length * size.x + Math.abs(u * e[4] + v * e[6]) * size.y + Math.abs(u * e[8] + v * e[10]) * size.z;
        const d = Math.abs(u * e[6] - v * e[4]) * size.y + Math.abs(u * e[10] - v * e[8]) * size.z;
        const h = Math.abs(e[1]) * size.x + Math.abs(e[5]) * size.y + Math.abs(e[9]) * size.z;
        // Ignore fine trim, flowers and other small props.
        if (Math.max(w, d, h) < 0.76) continue;
        bounds.getCenter(centre).applyMatrix4(matrix);
        const { x, z } = centre;
        const solid: Solid = {
          bottom: centre.y - h,
          top: centre.y + h,
          floating,
          distance(a, b) {
            const dx = a - x,
              dz = b - z;
            return Math.max(Math.abs(dx * u + dz * v) - w, Math.abs(dz * u - dx * v) - d);
          },
          pushOut(px, pz, radius) {
            const dx = px - x,
              dz = pz - z;
            const lx = dx * u + dz * v;
            const lz = dz * u - dx * v;
            const cx = Math.max(-w, Math.min(w, lx));
            const cz = Math.max(-d, Math.min(d, lz));
            const ox = lx - cx,
              oz = lz - cz;
            const dist = Math.hypot(ox, oz);
            if (dist >= radius) return undefined;
            let plx = 0,
              plz = 0;
            if (dist > 1e-6) {
              const push = radius - dist;
              plx = (ox / dist) * push;
              plz = (oz / dist) * push;
            } else {
              const penX = w - Math.abs(lx);
              const penZ = d - Math.abs(lz);
              if (penX < penZ) plx = (lx >= 0 ? 1 : -1) * (penX + radius);
              else plz = (lz >= 0 ? 1 : -1) * (penZ + radius);
            }
            return {
              x: px + plx * u - plz * v,
              z: pz + plx * v + plz * u,
            };
          },
        };
        this.cover(x, z, Math.abs(u) * w + Math.abs(v) * d, Math.abs(v) * w + Math.abs(u) * d, (bin) => {
          bin.ceiling = Math.max(bin.ceiling, solid.top);
          bin.solids.push(solid);
        });
      }
    });
  }

  // Start lifting before the near plane touches a wall. A sweep uses
  // the smaller hard clearance, without the approach ramp.
  height(x: number, z: number, tide: number, eyeY?: number) {
    const bin = this.bins.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    return this.heightIn(bin, x, z, tide, eyeY);
  }

  private heightIn(bin: Bin | undefined, x: number, z: number, tide: number, eyeY?: number) {
    let top = eyeY ?? -Infinity;
    if (!bin || bin.ceiling + clearance + Math.max(0, tide) <= top) return top;
    const pad = eyeY === undefined ? 0.63 : margin + approach;
    function lift(y: number, distance: number) {
      if (eyeY === undefined) return y;
      return T.MathUtils.lerp(y, eyeY, T.MathUtils.smoothstep(distance, margin, pad));
    }
    const trees = bin.trees;
    for (let i = 0; i < trees.length; i += 4) {
      const y = trees[i + 3] + clearance;
      if (y <= top) continue;
      const dx = x - trees[i],
        dz = z - trees[i + 1],
        r = trees[i + 2];
      const d2 = dx * dx + dz * dz;
      if (d2 <= (r + pad) ** 2) top = Math.max(top, lift(y, Math.sqrt(d2) - r));
    }
    for (const s of bin.solids) {
      const y = s.top + clearance + (s.floating ? tide : 0);
      if (y <= top) continue;
      const distance = s.distance(x, z);
      if (distance <= pad) top = Math.max(top, lift(y, distance));
    }
    return top;
  }

  // From inland the camera can be above one tree but still looking
  // through the next stand. Check a narrow fan towards the water, with
  // less weight at the sides. Only use this on open-water orbits.
  sightline(eye: T.Vector3, target: T.Vector3, tide: number) {
    const dx = eye.x - target.x,
      dz = eye.z - target.z;
    const span = Math.hypot(dx, dz);
    if (span < 35 || eye.y - target.y > span) return;
    const steps = Math.ceil(span / 4);
    for (let i = steps; i >= 1; i--) {
      const t = i / steps;
      if (t * span < 35) break;
      const strength = T.MathUtils.smoothstep(t * span, 35, 70);
      for (let side = -2; side <= 2; side++) {
        const offset = side * 0.038 * (1 - t + 0.12);
        const x = target.x + dx * t - dz * offset;
        const z = target.z + dz * t + dx * offset;
        // Skip a cell only if even its highest roof or tree at the current
        // tide cannot lift the already cleared line of sight.
        const bin = this.bins.get(key(Math.floor(x / cell), Math.floor(z / cell)));
        if (!bin) continue;
        const ceiling = bin.ceiling + clearance + Math.max(0, tide) + 4 - Math.abs(side) * 1.5;
        if (target.y + ((ceiling - target.y) * strength) / t <= eye.y) continue;
        const y = this.heightIn(bin, x, z, tide) + 4 - Math.abs(side) * 1.5;
        if (y > target.y) {
          eye.y = Math.max(eye.y, target.y + ((y - target.y) * strength) / t);
        }
      }
    }
  }

  // A pinch or dropped frame can move both endpoints clear across a roof.
  // Lift on the near side first, cross above the obstruction, then descend.
  // Return true while another frame is needed to reach the requested eye.
  clear(eye: T.Vector3, previous: T.Vector3 | undefined, tide: number) {
    eye.y = this.height(eye.x, eye.z, tide, eye.y);
    if (!previous) return false;
    const dx = eye.x - previous.x,
      dz = eye.z - previous.z;
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.4);
    // Anything below both endpoints can neither block the sweep nor
    // increase its peak if another obstacle does block it.
    const floor = Math.min(previous.y, eye.y);
    let peak = -Infinity,
      blocked = false;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = previous.x + dx * t,
        z = previous.z + dz * t;
      const bin = this.bins.get(key(Math.floor(x / cell), Math.floor(z / cell)));
      if (!bin || bin.ceiling + clearance + Math.max(0, tide) <= floor) continue;
      const y = this.heightIn(bin, x, z, tide);
      peak = Math.max(peak, y);
      if (y > T.MathUtils.lerp(previous.y, eye.y, t) + 0.01) blocked = true;
    }
    if (!blocked) return false;
    if (previous.y < peak) eye.copy(previous);
    eye.y = Math.max(eye.y, peak);
    return true;
  }

  // Return the walkable height of any low curb or raised storefront apron
  // directly beneath the pedestrian, without climbing onto walls or cars.
  supportHeight(x: number, z: number, baseY: number, maxStep = 0.34) {
    const bin = this.bins.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    let top = baseY;
    if (!bin) return top;
    if (bin.sidewalks) {
      this.down.origin.set(x, baseY + maxStep, z);
      for (const { a, b, c } of bin.sidewalks) {
        // Most slabs in the cell are not underfoot.
        if ((a.x < x && b.x < x && c.x < x) || (a.x > x && b.x > x && c.x > x)) continue;
        if ((a.z < z && b.z < z && c.z < z) || (a.z > z && b.z > z && c.z > z)) continue;
        if (this.down.intersectTriangle(a, b, c, false, point)) top = Math.max(top, point.y);
      }
    }
    for (const s of bin.solids) {
      if (s.floating || s.top <= top || s.top > baseY + maxStep) continue;
      if (s.distance(x, z) <= 0.14) top = s.top;
    }
    return top;
  }

  // Slide a ground-level pedestrian circle smoothly around walls, parked cars
  // and tree trunks while walking under overhead awnings and canopies.
  resolvePedestrian(x: number, z: number, footY: number, radius = 0.42, height = 1.75, cars = true) {
    let { x: px, z: pz, collided } = cars ? this.dodge(x, z, footY, radius) : { x, z, collided: false };
    for (let pass = 0; pass < 4; pass++) {
      const bin = this.bins.get(key(Math.floor(px / cell), Math.floor(pz / cell)));
      if (!bin) break;
      let moved = false;
      const trees = bin.trees;
      for (let i = 0; i < trees.length; i += 4) {
        if (trees[i + 3] <= footY + 0.34) continue;
        const tx = trees[i],
          tz = trees[i + 1],
          minDist = treeTrunkRadius(trees[i + 2]) + radius;
        const dx = px - tx,
          dz = pz - tz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minDist * minDist) continue;
        const dist = Math.sqrt(d2);
        if (dist > 1e-6) {
          px = tx + (dx / dist) * minDist;
          pz = tz + (dz / dist) * minDist;
        } else {
          px = tx + minDist;
        }
        moved = collided = true;
      }
      for (const s of bin.solids) {
        if (s.floating || s.top <= footY + 0.34 || s.bottom >= footY + height) continue;
        const pushed = s.pushOut(px, pz, radius);
        if (!pushed) continue;
        px = pushed.x;
        pz = pushed.z;
        moved = collided = true;
      }
      if (!moved) break;
    }
    return { x: px, z: pz, collided };
  }

  // Pull a third-person follow camera forward along its boom when a wall,
  // awning or tree trunk sits between the pedestrian and the desired eye.
  cameraClip(
    target: T.Vector3,
    desiredEye: T.Vector3,
    tide: number,
    minDistance = 1.65,
    radius = 0.38,
  ) {
    const dx = desiredEye.x - target.x,
      dy = desiredEye.y - target.y,
      dz = desiredEye.z - target.z;
    const maxDist = Math.hypot(dx, dy, dz);
    if (maxDist <= minDistance) return maxDist;
    const steps = Math.max(4, Math.ceil(maxDist / 0.25));
    for (let i = 1; i <= steps; i++) {
      const dist = (maxDist * i) / steps;
      if (dist < 0.45) continue;
      const t = dist / maxDist;
      const px = target.x + dx * t,
        py = target.y + dy * t,
        pz = target.z + dz * t;
      const bin = this.bins.get(key(Math.floor(px / cell), Math.floor(pz / cell)));
      if (!bin) continue;
      for (const s of bin.solids) {
        const shift = s.floating ? tide : 0;
        if (py < s.bottom + shift - 0.28 || py > s.top + shift + 0.28) continue;
        if (s.distance(px, pz) < radius) return Math.max(minDistance, dist - 0.35);
      }
      const trees = bin.trees;
      for (let j = 0; j < trees.length; j += 4) {
        if (py > trees[j + 3]) continue;
        const trunk = treeTrunkRadius(trees[j + 2]) + 0.25;
        if (Math.hypot(px - trees[j], pz - trees[j + 1]) < trunk) return Math.max(minDistance, dist - 0.3);
      }
    }
    return maxDist;
  }
}
