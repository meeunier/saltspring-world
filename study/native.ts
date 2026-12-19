import * as T from 'three';

// Local axes match Model.tree. Y runs from -0.5 to 0.5 and X/Z are in
// crown diameters. All specimens of each form share two indexed buffers.
const V = T.Vector3;
class Surface {
  xyz: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  rgb: number[] = [];
  indices: number[] = [];
  vertex(p: T.Vector3, n: T.Vector3, u: number, v: number, shade: number) {
    this.xyz.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.rgb.push(shade, shade, shade);
  }
  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, b, d, c);
  }
  geometry() {
    const mesh = new T.BufferGeometry();
    mesh.setIndex(this.indices);
    for (const [name, data] of Object.entries({
      position: this.xyz,
      normal: this.normal,
      uv: this.uv,
      color: this.rgb,
    }))
      mesh.setAttribute(name, new T.Float32BufferAttribute(data, name === 'uv' ? 2 : 3));
    return mesh;
  }
}

export function nativeTree(species: 'arbutus' | 'douglas', seed: number) {
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const crown = new Surface(),
    wood = new Surface();
  const fir = species === 'douglas';
  const around = (angle: number) => new V(Math.cos(angle), 0, Math.sin(angle));
  const root = new V(0, -0.54, 0);
  // Parallel transport prevents the grain from twisting at a bend.
  function limb(path: T.Vector3[], radii: number[], sides: number) {
    // Ease the major arbutus forks without subdividing the fine twigs.
    if (!fir && sides >= 8) {
      const curve = new T.CatmullRomCurve3(path);
      path = curve.getPoints((path.length - 1) * 4);
      const widths = radii;
      radii = path.map((_, i) =>
        T.MathUtils.lerp(widths[Math.floor(i / 4)], widths[Math.ceil(i / 4)], (i % 4) / 4),
      );
    }
    let axis = new V(1, 0, 0);
    let along = rand();
    for (let j = 0; j < path.length; j++) {
      const p = path[j];
      const dir = path[Math.min(j + 1, path.length - 1)]
        .clone()
        .sub(path[Math.max(0, j - 1)])
        .normalize();
      axis.addScaledVector(dir, -axis.dot(dir)).normalize();
      const other = new V().crossVectors(dir, axis);
      if (j) along += p.distanceTo(path[j - 1]) * (fir ? 10 : 4.5);
      const first = wood.xyz.length / 3;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * 2 * Math.PI;
        const n = axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
        const radius =
          radii[j] * (fir ? 1 : 0.7) * (1 + 0.066 * Math.sin(3 * a + j * 0.31) + 0.034 * Math.sin(5 * a));
        wood.vertex(
          p.clone().addScaledVector(n, radius),
          n,
          k / sides,
          along,
          (0.82 + 0.13 * Math.sin(a * 3 + j * 0.45)) * (j === 0 ? 0.66 : 1),
        );
        if (j && k < sides) {
          const i = first + k;
          wood.quad(i - sides - 1, i - sides, i, i + 1);
        }
      }
    }
  }
  // A bent spray of needles or leaves with a lit outer edge.
  function fan(p: T.Vector3, q: T.Vector3, wing: T.Vector3, light: number) {
    const start = crown.xyz.length / 3;
    const u = rand() < 0.5 ? 0.25 : 0.75;
    for (let j = 0; j < 3; j++) {
      const mid = p.clone().lerp(q, j * 0.5);
      if (j === 1) mid.y += (fir ? -0.023 : 0.016) * q.distanceTo(p) * 5;
      for (const s of [-1, 1]) {
        const v = mid.clone().addScaledVector(wing, s * (j === 0 ? 0.74 : 1));
        const n = new V(v.x, 0.13 + (fir ? 0.03 : v.y * 0.84) + 0.08 * j, v.z).normalize();
        crown.vertex(v, n, u + s * 0.241, 0.012 + j * 0.488, light * (0.29 + 0.91 * j));
      }
      if (j) {
        const a = start + 2 * j - 2;
        crown.quad(a, a + 1, a + 2, a + 3);
      }
    }
  }
  if (fir) {
    const lean = (rand() - 0.5) * 0.13;
    const centre = (h: number) => new V(h * lean + 0.009 * Math.sin(8 * h), h - 0.5, 0.015 * Math.sin(6 * h));
    const rings = [-0.04, 0, 0.028, 0.22, 0.42, 0.64, 0.81, 0.93, 0.998];
    limb(rings.map(centre), [0.075, 0.061, 0.046, 0.036, 0.03, 0.022, 0.013, 0.007, 0.001], 11);
    for (let j = 0; j < 26; j++) {
      const t = j / 26;
      const h = 0.245 + 0.749 * t;
      const reach = (0.38 + 0.19 * rand()) * (1 - t) ** 0.71;
      const count = 4 + Math.floor(3 * rand());
      for (let k = 0; k < count; k++) {
        const a = j * 2.4 + (k * 6.283) / count + rand() * 0.46;
        const spread = reach * (0.53 + 0.53 * rand());
        const origin = centre(h + rand() * 0.018);
        const v = around(a),
          side = around(a + Math.PI * 0.5);
        const end = origin.clone().addScaledVector(v, spread);
        end.y += spread * (0.14 * t - 0.17 + 0.12 * rand()) + 0.023;
        const elbow = origin.clone().lerp(end, 0.55);
        elbow.y -= 0.063 * spread;
        if (j < 17) limb([origin, elbow, end], [0.007 * (1 - t), 0.004 * (1 - t), 0.0004], 3);
        if (j < 2 && k % 2 === 0) continue;
        const light = (0.61 + 0.56 * rand()) * (0.91 + t * 0.8);
        fan(origin, end, side.clone().multiplyScalar(spread * 0.34), light);
        for (const s of [-1, 1]) {
          const tip = end
            .clone()
            .lerp(elbow, 0.31 * rand())
            .addScaledVector(side, s * spread * (0.12 + 0.21 * rand()));
          tip.y -= spread * (0.04 + 0.13 * rand());
          const wing = side.clone().multiplyScalar(spread * 0.093 * s);
          wing.y = spread * (0.11 + 0.085 * rand());
          fan(origin.clone().lerp(elbow, 0.31 + rand() * 0.62), tip, wing, light * (0.71 + rand() * 0.44));
        }
      }
    }
  } else {
    // Open, asymmetric forks. Terminal clusters leave the cinnamon limbs visible.
    const fork = new V(0.066, -0.27, -0.044);
    limb(
      [root, new V(0.012, -0.456, 0), new V(0.076, -0.35, -0.022), fork],
      [0.081, 0.054, 0.044, 0.039],
      12,
    );
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + rand() * 0.53;
      const dir = around(a),
        side = around(a + 1.57);
      const start = i === 0 ? new V(0.057, -0.38, -0.018) : fork;
      const shoulder = start.clone().addScaledVector(dir, 0.095 + 0.11 * rand());
      shoulder.y = -0.185 + rand() * 0.085;
      const bend = shoulder.clone().addScaledVector(side, 0.049 * (i % 2 ? 1 : -1));
      bend.y += 0.044 + i * 0.016;
      const split = dir.clone().multiplyScalar(0.21 + 0.082 * rand());
      split.y = -0.064 + i * 0.063;
      limb(
        [start, start.clone().lerp(shoulder, 0.5).addScaledVector(side, 0.036), shoulder, bend, split],
        [0.027, 0.024, 0.022, 0.018, 0.012],
        8,
      );
      // Small side shoots partway down the open limbs break up the
      // outline and add a secondary layer underneath the sunlit crown.
      const offshoot = bend.clone().addScaledVector(side, i % 2 ? 0.091 : -0.105);
      offshoot.y += 0.046;
      const tip = offshoot.clone().addScaledVector(dir, 0.089);
      tip.y += 0.072;
      limb([bend, offshoot, tip], [0.009, 0.005, 0.001], 4);
      for (let k = 0; k < 9; k++) {
        const theta = k * 2.4 + a;
        const q = tip.clone().addScaledVector(around(theta), 0.068 + 0.042 * rand());
        q.y += 0.096 * rand() - 0.036;
        const wing = around(theta + 1.57).multiplyScalar(0.057);
        wing.y = 0.082 * (rand() - 0.5);
        fan(offshoot.clone().lerp(tip, 0.72), q, wing, 0.65 + rand() * 0.38);
      }
      for (let j = 0; j < 4; j++) {
        const b = a + (j - 1.5) * 0.77;
        const end = split.clone().addScaledVector(around(b), 0.092 + rand() * 0.138);
        end.y += rand() * 0.104 + 0.068;
        const elbow = split.clone().lerp(end, 0.53).addScaledVector(side, 0.037);
        elbow.y -= 0.038;
        limb([split, elbow, end], [0.011, 0.007, 0.003], 5);
        for (let k = 0; k < 12; k++) {
          const axis = around(k * 2.4 + b);
          const q = end.clone().addScaledVector(axis, 0.068 + rand() * 0.093);
          q.y += (k / 11 - 0.32) * 0.146 + 0.05 * rand();
          const wing = around(k * 2.4 + b + 1.57).multiplyScalar(0.082 + rand() * 0.056);
          wing.y = (rand() - 0.5) * 0.16;
          fan(end.clone().lerp(elbow, 0.22), q, wing, (0.67 + rand() * 0.67) * (1 + end.y));
        }
      }
    }
  }
  return { species, geometry: crown.geometry(), wood: wood.geometry() };
}

// The five photographed blades occupy different rows and columns. Follow
// each midrib from its cut end to its tip as the frond bends outwards.
export function swordFern() {
  const atlas = [
    [18, 90, 12, 471],
    [104, 179, 41, 465],
    [194, 252, 113, 363],
    [278, 349, 39, 455],
    [368, 429, 17, 478],
  ];
  const fronds = new Surface();
  for (let i = 0; i < 20; i++) {
    const [left, right, top, base] = atlas[i % 5];
    const a = i * 2.39996;
    const dir = new V(Math.cos(a), 0, Math.sin(a));
    const side = new V(-dir.z, 0, dir.x);
    const h = (i + 0.5) / 20;
    const length = ((0.91 + 0.09 * Math.cos(i * 5)) * (base - top)) / 465;
    const width = (1.24 * length * (right - left)) / (base - top);
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      const p = dir.clone().multiplyScalar(length * (0.045 + t * (0.82 - 0.51 * h)));
      p.y = length * (t * (1.61 - 0.31 * h) - t * t * (1.34 - 0.96 * h)) - 0.035;
      const start = fronds.xyz.length / 3;
      for (const s of [-1, 0, 1]) {
        const point = p.clone().addScaledVector(side, s * width * 0.5);
        point.y += s * s * width * 0.135 + s * 0.023 * Math.sin(4 * t + a);
        const normal = dir
          .clone()
          .multiplyScalar(0.39 - t * 0.69)
          .addScaledVector(side, -s * 0.28);
        normal.y = 0.8;
        fronds.vertex(
          point,
          normal.normalize(),
          (left + right + s * (right - left)) / 980,
          1 - (base + (top - base) * t) / 490,
          (0.43 + 0.79 * t) * (0.73 + 0.43 * h),
        );
      }
      if (j) for (let k = start; k < start + 2; k++) fronds.quad(k - 3, k - 2, k, k + 1);
    }
  }
  return fronds.geometry();
}
