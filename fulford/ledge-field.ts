// Signed density in shoreline coordinates (distance along the bank, height,
// distance seaward). Negative is solid. All features are illustrative.
const points = [
  [-135, -65],
  [-102, -50],
  [-70, -47],
  [-36, -38],
  [-5, -32],
  [16, -20],
  [29, -5],
  [38, 13],
  [39, 32],
];
const lengths = [0];
for (let i = 1; i < points.length; i++)
  lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
const end = lengths.at(-1)!;
function line(s: number) {
  let i = 1;
  while (i < points.length - 1 && lengths[i] < s) i++;
  const t = (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
  return points[i].map((p, k) => points[i - 1][k] * (1 - t) + p * t);
}
export function project(s: number, y: number, d: number) {
  const [x, z] = line(s),
    a = line(s - 5),
    b = line(s + 5);
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    l = Math.hypot(dx, dz);
  return [x - (d * dz) / l, y, z + (d * dx) / l];
}
const { abs, min, max, sin, floor } = Math;
function hash(i: number) {
  i = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  i = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  return ((i ^ (i >>> 16)) >>> 0) / 2147483648 - 1;
}
function noise(t: number) {
  const i = floor(t),
    f = t - i;
  return hash(i) + (hash(i + 1) - hash(i)) * f * f * (3 - 2 * f);
}
const h = 0.125;
export function buildBank() {
  const nx = Math.ceil(end / h) + 1,
    ny = 54,
    nz = 103,
    plane = ny * nz;
  const field = new Float32Array(nx * plane);
  // One coherent bedding direction across outcrops, with narrower joints across strike.
  for (let x = 0; x < nx; x++) {
    const s = x * h;
    const head = 1.55 * noise(s * 0.075) + 0.85 * noise(s * 0.24 + 74) + 0.4 * noise(s * 0.55);
    const crown = 3.42 + 0.47 * noise(s * 0.18) + 0.21 * noise(23 + s * 0.71);
    for (let z = 0; z < nz; z++) {
      const d = z * h - 1.5;
      const warp = 0.13 * noise(0.46 * s + 0.33 * d) + 0.045 * noise(1.9 * s - 0.76 * d);
      const dip = s * 0.112 + d * 0.18 + 0.17 * sin(0.39 * s) + warp * 0.42;
      const edge = crown - 0.105 * d - 0.039 * d * d + 0.26 * head + 0.16 * noise(s * 1.4 + d * 0.69);
      const cut = s + 0.44 * d + 0.38 * noise(s * 0.37 + d * 0.29);
      for (let y = 0; y < ny; y++) {
        const v = y * h - 2,
          bed = v + dip;
        const joint = abs(noise((cut - 0.39 * v) * 0.44 + 21));
        const fissure = max(0, 1 - joint * 6);
        const bedding = noise(bed * 1.6 + 91);
        const grooves = max(0, 1 - abs(noise(bed * 1.28 + 17)) * 5);
        const grit = 0.048 * noise(4 * s + 2 * d + v * 3) + 0.028 * noise(5 * d - 3 * s + v * 1.4);
        const face =
          d - 6.55 + v * 0.77 - head - 0.78 * bedding + 0.43 * grooves + fissure * 1.35 + grit * 1.6;
        const top = v - edge - 0.15 * bedding + 0.15 * grooves + 0.73 * fissure + grit * 0.75;
        field[x * plane + y * nz + z] = max(
          face * 0.68,
          top,
          v - crown + 0.21 * fissure + grit,
          -d - 0.52,
          d - 10.5,
          (4 - min(s, end - s)) * 0.64 + d * 0.34,
        );
      }
    }
  }
  // Talus rests on the bank. Scatter fractured chunks at several scales,
  // with their centres slightly embedded in the highest solid cell.
  let seed = 421;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 2300; i++) {
    const x = 64 + floor(rand() * (nx - 128)),
      z = 42 + floor(rand() * 41);
    let y = ny - 2;
    while (y > 0 && field[x * plane + y * nz + z] > 0) y--;
    if (y < 6 || y > 33) continue;
    const r = i < 90 ? 3 + rand() * 5 : 1.2 + rand() * 1.9,
      w = r * (0.54 + 0.41 * rand()),
      b = r * (0.57 + 0.55 * rand());
    const tilt = rand() - 0.5;
    y += floor(w * 0.43);
    for (let u = -floor(r); u <= r; u++)
      for (let v = -floor(w); v <= w; v++)
        for (let j = -floor(b); j <= b; j++) {
          if (y + v < 0) continue;
          const k = (x + u) * plane + (y + v) * nz + z + j;
          const a = u / r,
            c = v / w,
            e = j / b;
          field[k] = min(
            field[k],
            max(Math.sqrt(a * a + c * c + e * e) - 1, c + tilt * a + 0.28 * e - 0.76, e - 0.34 * a - 0.84) *
              w *
              h,
          );
        }
  }
  return nets(field, nx, ny, nz);
}

// Surface nets. Average the zero crossings in each cell and connect the four
// adjacent cells around each sign-changing edge. Sample the same volume for
// sky occlusion and direct light along the daytime sun direction.
function nets(f: Float32Array, nx: number, ny: number, nz: number) {
  const stride = [ny * nz, nz, 1],
    ids = new Int32Array(f.length);
  const pos: number[] = [],
    lit: number[] = [],
    indices: number[] = [];
  const offsets = Array.from({ length: 8 }, (_, i) => (i & 1) * stride[0] + ((i >> 1) & 1) * nz + (i >> 2));
  const corner = new Float32Array(8);
  for (let x = 0; x < nx - 1; x++)
    for (let y = 0; y < ny - 1; y++)
      for (let z = 0; z < nz - 1; z++) {
        const k = x * stride[0] + y * nz + z;
        let mask = 0;
        for (let i = 0; i < 8; i++) {
          corner[i] = f[k + offsets[i]];
          if (corner[i] < 0) mask |= 1 << i;
        }
        if (mask === 0 || mask === 255) continue;
        let a = 0,
          b = 0,
          c = 0,
          count = 0;
        for (let i = 0; i < 8; i++)
          for (let bit = 1; bit <= 4; bit *= 2) {
            if (i & bit || corner[i] < 0 === corner[i + bit] < 0) continue;
            const t = corner[i] / (corner[i] - corner[i + bit]);
            a += bit === 1 ? t : i & 1;
            b += bit === 2 ? t : (i >> 1) & 1;
            c += bit === 4 ? t : i >> 2;
            count++;
          }
        a = a / count + x;
        b = b / count + y;
        c = c / count + z;
        const id = (ids[k] = pos.length / 3);
        pos.push(...project(a * h, b * h - 2, c * h - 1.5));
        let light = 1,
          sky = 0;
        const [u, v] = line(a * h - 4),
          [r, s] = line(a * h + 4);
        const angle = Math.atan2(s - v, r - u),
          dx = -0.82 * Math.cos(angle) + 0.59 * Math.sin(angle),
          dz = 0.59 * Math.cos(angle) + 0.82 * Math.sin(angle);
        for (let j = 2; j < 32; j++) {
          const yy = Math.round(b + j * 1.16),
            zz = Math.round(c + j * dz);
          if (yy >= ny || zz >= nz) break;
          light = min(light, max(0, f[Math.round(a + j * dx) * stride[0] + yy * nz + zz] / (h * j * 0.24)));
        }
        for (const step of [2, 5, 10]) {
          for (const du of [-step, 0, step])
            for (const dd of [-step, 0, step]) {
              const iy = Math.round(b + step * 0.75),
                iz = Math.round(c + dd);
              if (iy >= ny || iz < 0 || iz >= nz || f[Math.round(a + du) * stride[0] + iy * nz + iz] > 0)
                sky++;
            }
        }
        lit.push(sky / 27, light);
        if (!x || !y || !z) continue;
        for (let i = 0; i < 3; i++) {
          if (corner[0] < 0 === corner[1 << i] < 0) continue;
          const m = stride[(i + 1) % 3],
            n = stride[(i + 2) % 3],
            q = ids[k - m - n];
          const l = ids[k - m],
            r = ids[k - n];
          if (corner[0] < 0) indices.push(id, l, q, id, q, r);
          else indices.push(id, r, q, id, q, l);
        }
      }
  return {
    positions: new Float32Array(pos),
    light: new Float32Array(lit),
    indices: new Uint32Array(indices),
  };
}
