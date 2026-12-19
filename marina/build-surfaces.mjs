// Build or repack relightable PBR surface maps for Salt Spring Marina.
//
// Packed surface contract:
// - Dock planks (marina/dock-planks-color.webp + marina/dock-planks-surface.webp):
//     * 5 vertical boards across U (u in [0, 1]), wood grain running along V (v in [0, 1]).
//     * Color: sRGB RGB albedo.
//     * Surface: Linear RGB where R = OpenGL tangent-space Normal X (0..255 -> -1..+1),
//       G = OpenGL tangent-space Normal Y (+Y up), B = linear perceptual roughness (0..1).
// - Gangway perforated tread (marina/gangway-tread-color.webp + marina/gangway-tread-surface.webp):
//     * Color: sRGB RGB albedo.
//     * Surface: Linear RGB where R = Normal X, G = Normal Y, B = roughness.
//       (High roughness > 0.65 marks recessed hole voids & seam grooves for metallic masking.)
// - Aluminum rails (marina/aluminum-rail-surface.webp):
//     * Linear RGB where R = Normal X, G = Normal Y, B = roughness.
// - Rusted steel pilings (marina/piling-rust-color.webp + marina/piling-rust-surface.webp):
//     * Color: sRGB RGB albedo.
//     * Surface: Linear RGB where R = Normal X, G = Normal Y, B = roughness.
//
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const outDir = fileURLToPath(new URL('.', import.meta.url));

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clampByte = (v) => Math.round(clamp(v, 0, 255));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Deterministic 2D hash + periodic value noise (seamless on integer periods).
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(u, v, px, py, seed) {
  const x = ((u % 1) + 1) % 1 * px;
  const y = ((v % 1) + 1) % 1 * py;
  const x0 = Math.floor(x),
    y0 = Math.floor(y);
  const fx = x - x0,
    fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  const x1 = (x0 + 1) % px,
    y1 = (y0 + 1) % py;
  const a = hash2(x0 % px, y0 % py, seed);
  const b = hash2(x1, y0 % py, seed);
  const c = hash2(x0 % px, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function tileFbm(u, v, px, py, octaves, seed) {
  let sum = 0,
    amp = 0.5,
    norm = 0,
    fx = px,
    fy = py;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileNoise(u, v, fx, fy, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

// Build weathered honey/silver dock planks from Poly Haven CC0 wood_planks_grey
// (5 vertical boards across U, wood grain along V).
async function buildDockPlanks(srcDir, size = 1024) {
  const [diff, nor, rough, ao] = await Promise.all([
    sharp(join(srcDir, 'wood_planks_grey_diff_2k.jpg')).resize(size, size, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(),
    sharp(join(srcDir, 'tatami_normal.png')).resize(size, size, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(),
    sharp(join(srcDir, 'tatami_roughness.png')).resize(size, size, { kernel: 'lanczos3' }).greyscale().raw().toBuffer(),
    sharp(join(srcDir, 'wood_planks_grey_ao_2k.jpg')).resize(size, size, { kernel: 'lanczos3' }).greyscale().raw().toBuffer(),
  ]);

  // Per-board weathered cedar/fir honey-to-silver tint multipliers matching the
  // sun-washed Salt Spring Marina decking (5 vertical boards in wood_planks_grey).
  const boardTints = [
    [1.14, 1.00, 0.80], // warm honey cedar
    [1.06, 0.99, 0.88], // sun-bleached golden tan
    [0.98, 0.95, 0.90], // weathered driftwood silver-tan
    [1.17, 1.01, 0.77], // rich honey amber
    [1.03, 0.97, 0.85], // weathered honey-silver
  ];

  const colorOut = Buffer.alloc(size * size * 3);
  const surfaceOut = Buffer.alloc(size * size * 3);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p3 = idx * 3;

      const boardPos = u * 5;
      const boardIndex = Math.floor(boardPos) % 5;
      const localU = boardPos - Math.floor(boardPos); // 0..1 within board
      const edgeDist = Math.min(localU, 1 - localU); // distance to nearest plank seam

      const r0 = diff[p3] / 255;
      const g0 = diff[p3 + 1] / 255;
      const b0 = diff[p3 + 2] / 255;
      const aoVal = ao[idx] / 255;
      const roughVal = rough[idx] / 255;

      // Lift dark raw scan grey to sunlit coastal cedar/silver brightness while
      // keeping deep recessed plank seams dark and preserving fine grain contrast.
      const luma = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      const lifted = Math.pow(clamp(luma * 1.68 + 0.04, 0, 1), 0.78);
      const chromaScale = luma > 0.02 ? lifted / luma : 1;

      // Subtle rubbed/bleached arris along each plank bevel + gentle weather mottling.
      const rubbedEdge = smoothstep(0.012, 0.048, edgeDist) * (1 - smoothstep(0.048, 0.14, edgeDist));
      const grainMottle = tileFbm(u, v, 10, 4, 3, 411) - 0.5;
      const silverBlend = smoothstep(0.14, 0.45, Math.abs(localU - 0.5)) * 0.12 + rubbedEdge * 0.18;

      const [tr, tg, tb] = boardTints[boardIndex];
      const honey = 1 + grainMottle * 0.12;
      const seamAO = Math.pow(clamp(aoVal, 0.18, 1), 1.35);

      let cr = clamp(r0 * chromaScale * 1.04 * tr * honey, 0, 1);
      let cg = clamp(g0 * chromaScale * 1.03 * tg * honey, 0, 1);
      let cb = clamp(b0 * chromaScale * 0.99 * tb * honey, 0, 1);

      // Blend subtly toward sun-silvered fibers along rubbed edges and worn ridges.
      const silverLuma = clamp(lifted * 1.16 + rubbedEdge * 0.075, 0, 1);
      cr = cr * (1 - silverBlend) + silverLuma * 0.99 * silverBlend;
      cg = cg * (1 - silverBlend) + silverLuma * 0.95 * silverBlend;
      cb = cb * (1 - silverBlend) + silverLuma * 0.88 * silverBlend;

      // Deepen plank gap shadow cleanly without crushing wood grain.
      const gapMask = smoothstep(0.005, 0.022, edgeDist);
      const shade = (0.34 + 0.66 * seamAO) * (0.48 + 0.52 * gapMask);

      colorOut[p3] = clampByte(cr * shade * 255);
      colorOut[p3 + 1] = clampByte(cg * shade * 255);
      colorOut[p3 + 2] = clampByte(cb * shade * 255);

      // Tatami tangent normals. Green decreases above each recessed fastener (+Y up).
      // Mildly enhance plank relief + subtle rounded board bevel near seams.
      let nx = (nor[p3] / 255) * 2 - 1;
      let ny = (nor[p3 + 1] / 255) * 2 - 1;
      const bevelSlope =
        (localU < 0.055 ? -(1 - smoothstep(0.012, 0.055, localU)) : 0) +
        (localU > 0.945 ? 1 - smoothstep(0.012, 0.055, 1 - localU) : 0);
      nx = clamp(nx * 1.2 + bevelSlope * 0.24 * gapMask, -0.96, 0.96);
      ny = clamp(ny * 1.2, -0.96, 0.96);
      const xyLen = Math.hypot(nx, ny);
      if (xyLen > 0.96) {
        nx = (nx / xyLen) * 0.96;
        ny = (ny / xyLen) * 0.96;
      }

      // Calibrated roughness: smoother on rubbed bevels & worn plank crowns (~0.52-0.76),
      // rougher in weathered grain & deep seams (~0.84-0.96).
      const rCal = clamp(0.46 + roughVal * 0.48 - rubbedEdge * 0.08 + (1 - gapMask) * 0.16, 0.44, 0.97);

      surfaceOut[p3] = clampByte((nx * 0.5 + 0.5) * 255);
      surfaceOut[p3 + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      surfaceOut[p3 + 2] = clampByte(rCal * 255);
    }
  }

  await Promise.all([
    sharp(colorOut, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 88, smartSubsample: true })
      .toFile(join(outDir, 'dock-planks-color.webp')),
    sharp(surfaceOut, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 92, smartSubsample: false })
      .toFile(join(outDir, 'dock-planks-surface.webp')),
  ]);
}

// Build 2x-supersampled deterministic procedural silver-grey perforated aluminum
// gangway traction-tread panels (1.13 m across X x 1.22 m panel bay along Z).
async function buildGangwayTread(outSize = 1024) {
  const ss = outSize * 2; // 2048x2048 -> 1024x1024 Lanczos anti-aliasing
  const heightField = new Float32Array(ss * ss);
  const colorRaw = Buffer.alloc(ss * ss * 3);
  const roughRaw = new Float32Array(ss * ss);

  // Staggered punched marine traction-tread hole grid: 40 cols x 44 rows per panel tile
  // (~28 mm pitch, crisp anti-slip raised collar, mipmap-safe down to distant views).
  const cols = 40;
  const rows = 44;
  const holeRadius = 0.265;
  const rimOuter = 0.42;

  for (let y = 0; y < ss; y++) {
    const v = y / ss; // along gangway panel (0..1 = 1.22 m)
    const seamDist = Math.min(v, 1 - v); // transverse 4-ft panel seam at v=0
    const inSeamGroove = seamDist < 0.0042;
    const inFlange = seamDist < 0.026;

    for (let x = 0; x < ss; x++) {
      const u = x / ss; // across gangway (0..1 = 1.13 m)
      const idx = y * ss + x;

      // Fine longitudinal brushed mill-finish aluminum + broad subtle sheet roll sheen.
      const brush = tileNoise(u, v, 320, 28, 901) * 0.65 + tileNoise(u, v, 640, 56, 907) * 0.35 - 0.5;
      const sheet = tileFbm(u, v, 4, 4, 3, 919) - 0.5;
      const walkWear = 1 - smoothstep(0.08, 0.48, Math.abs(u - 0.5));

      let h = 0.5 + brush * 0.016 + sheet * 0.012;
      let baseVal = 0.78 + brush * 0.032 + sheet * 0.042 + walkWear * 0.032;
      let rough = 0.36 - walkWear * 0.055 + sheet * 0.045 - brush * 0.025;

      if (inFlange) {
        // Solid panel edge flange + recessed joint bevel + countersunk rivets.
        const groove = 1 - smoothstep(0.002, 0.0056, seamDist);
        const flangeLip = smoothstep(0.0042, 0.009, seamDist) * (1 - smoothstep(0.021, 0.026, seamDist));
        h += flangeLip * 0.055 - groove * 0.44;
        baseVal = baseVal * (1 - groove * 0.72) + flangeLip * 0.028;
        rough = clamp(rough + groove * 0.55, 0.22, 0.94);

        // Countersunk stainless rivets along the flange (8 across the 1.13 m tile).
        const rivetCols = 8;
        const rx = ((u * rivetCols) % 1) - 0.5;
        const rv = seamDist - 0.015;
        const rDist = Math.hypot(rx / rivetCols, rv);
        if (rDist < 0.0062) {
          const dome = 1 - smoothstep(0.0, 0.0056, rDist);
          const ring = smoothstep(0.0036, 0.0052, rDist) * (1 - smoothstep(0.0052, 0.0062, rDist));
          h += dome * 0.14 - ring * 0.065;
          baseVal = baseVal * (1 - ring * 0.36) + dome * 0.08;
          rough = clamp(0.22 + ring * 0.45, 0.18, 0.88);
        }
      } else {
        // Staggered rows of punched marine grating perforations.
        const vPerf = (v - 0.026) / (1 - 0.052);
        const rowF = vPerf * rows;
        const rowIdx = Math.floor(rowF);
        const stagger = (rowIdx & 1) * 0.5;
        const colF = u * cols + stagger;

        const fx = colF - Math.floor(colF) - 0.5;
        const fy = rowF - rowIdx - 0.5;
        const dist = Math.hypot(fx, fy * (1.22 / 1.13) * (cols / rows));

        const holeMask = 1 - smoothstep(holeRadius - 0.048, holeRadius + 0.048, dist);
        const rimProfile =
          smoothstep(holeRadius - 0.008, holeRadius + 0.068, dist) *
          (1 - smoothstep(holeRadius + 0.068, rimOuter, dist));

        h += rimProfile * 0.13 - holeMask * 0.62;

        // Bright brushed aluminum catch on raised lip; deep shadowed interior in hole.
        const lipBright = rimProfile * 0.082;
        baseVal = (baseVal + lipBright) * (1 - holeMask * 0.74) + 0.13 * holeMask;
        rough = clamp(rough - rimProfile * 0.085 + holeMask * 0.58, 0.24, 0.94);
      }

      if (inSeamGroove) {
        baseVal *= 0.42;
        rough = 0.92;
      }

      heightField[idx] = h;
      roughRaw[idx] = rough;

      // Cool silver-grey marine aluminum albedo.
      const coolR = clamp(baseVal * 0.965, 0, 1);
      const coolG = clamp(baseVal * 0.985, 0, 1);
      const coolB = clamp(baseVal * 1.015, 0, 1);
      colorRaw[idx * 3] = clampByte(coolR * 255);
      colorRaw[idx * 3 + 1] = clampByte(coolG * 255);
      colorRaw[idx * 3 + 2] = clampByte(coolB * 255);
    }
  }

  // Compute OpenGL tangent-space normals (+X right, +Y up) from supersampled height field.
  const surfaceRaw = Buffer.alloc(ss * ss * 3);
  const strength = 4.6;
  for (let y = 0; y < ss; y++) {
    const ym = (y - 1 + ss) % ss;
    const yp = (y + 1) % ss;
    for (let x = 0; x < ss; x++) {
      const xm = (x - 1 + ss) % ss;
      const xp = (x + 1) % ss;
      const idx = y * ss + x;

      const dHdx = (heightField[y * ss + xp] - heightField[y * ss + xm]) * 0.5 * strength;
      const dHdy = (heightField[ym * ss + x] - heightField[yp * ss + x]) * 0.5 * strength;
      const invLen = 1 / Math.hypot(-dHdx, -dHdy, 1);
      const nx = -dHdx * invLen;
      const ny = -dHdy * invLen;

      surfaceRaw[idx * 3] = clampByte((nx * 0.5 + 0.5) * 255);
      surfaceRaw[idx * 3 + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      surfaceRaw[idx * 3 + 2] = clampByte(roughRaw[idx] * 255);
    }
  }

  await Promise.all([
    sharp(colorRaw, { raw: { width: ss, height: ss, channels: 3 } })
      .resize(outSize, outSize, { kernel: 'lanczos3' })
      .webp({ quality: 86, smartSubsample: true })
      .toFile(join(outDir, 'gangway-tread-color.webp')),
    sharp(surfaceRaw, { raw: { width: ss, height: ss, channels: 3 } })
      .resize(outSize, outSize, { kernel: 'lanczos3' })
      .webp({ quality: 90, smartSubsample: false })
      .toFile(join(outDir, 'gangway-tread-surface.webp')),
  ]);
}

// Build deterministic procedural extruded brushed satin aluminum surface map
// for gangway truss rails, stanchions, diagonal braces, and tubular grab rails.
async function buildAluminumRail(size = 512) {
  const heightField = new Float32Array(size * size);
  const roughField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      // Fine extrusion streaks along U + subtle brushed anodized micro-grain & weathering.
      const streak = tileNoise(u, v, 12, 192, 601) * 0.6 + tileNoise(u, v, 24, 384, 613) * 0.4 - 0.5;
      const micro = tileNoise(u, v, 128, 128, 647) - 0.5;
      const wear = tileFbm(u, v, 6, 6, 3, 631) - 0.5;
      heightField[idx] = 0.5 + streak * 0.16 + micro * 0.09 + wear * 0.08;
      roughField[idx] = clamp(0.32 + wear * 0.18 - streak * 0.06 + micro * 0.05, 0.2, 0.56);
    }
  }

  const surface = Buffer.alloc(size * size * 3);
  const strength = 3.2;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;
      const dHdx = (heightField[y * size + xp] - heightField[y * size + xm]) * 0.5 * strength;
      const dHdy = (heightField[ym * size + x] - heightField[yp * size + x]) * 0.5 * strength;
      const invLen = 1 / Math.hypot(-dHdx, -dHdy, 1);
      surface[idx * 3] = clampByte((-dHdx * invLen * 0.5 + 0.5) * 255);
      surface[idx * 3 + 1] = clampByte((-dHdy * invLen * 0.5 + 0.5) * 255);
      surface[idx * 3 + 2] = clampByte(roughField[idx] * 255);
    }
  }

  await sharp(surface, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 90, smartSubsample: false })
    .toFile(join(outDir, 'aluminum-rail-surface.webp'));
}

// Build weathered rusted steel pipe piling PBR maps from Poly Haven CC0 rust_coarse_01.
async function buildPilingRust(srcDir, size = 512) {
  const [diff, nor, rough] = await Promise.all([
    sharp(join(srcDir, 'rust_coarse_01_diff_1k.jpg')).resize(size, size, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(),
    sharp(join(srcDir, 'rust_coarse_01_nor_gl_1k.jpg')).resize(size, size, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(),
    sharp(join(srcDir, 'rust_coarse_01_rough_1k.jpg')).resize(size, size, { kernel: 'lanczos3' }).greyscale().raw().toBuffer(),
  ]);

  const colorOut = Buffer.alloc(size * size * 3);
  const surfaceOut = Buffer.alloc(size * size * 3);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p3 = idx * 3;

      // Subtle vertical weather streaking typical of marine steel pipe pilings.
      const streak = tileFbm(u, v, 16, 4, 3, 733) - 0.5;
      const tint = 0.82 + streak * 0.24;

      // Deepen bright orange rust slightly toward the dark weathered iron-oxide brown
      // visible on Salt Spring Marina's steel pilings.
      colorOut[p3] = clampByte(diff[p3] * 0.78 * tint);
      colorOut[p3 + 1] = clampByte(diff[p3 + 1] * 0.72 * tint);
      colorOut[p3 + 2] = clampByte(diff[p3 + 2] * 0.68 * tint);

      surfaceOut[p3] = nor[p3];
      surfaceOut[p3 + 1] = nor[p3 + 1];
      surfaceOut[p3 + 2] = clampByte(clamp(0.58 + (rough[idx] / 255) * 0.36, 0.54, 0.96) * 255);
    }
  }

  await Promise.all([
    sharp(colorOut, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 86, smartSubsample: true })
      .toFile(join(outDir, 'piling-rust-color.webp')),
    sharp(surfaceOut, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 90, smartSubsample: false })
      .toFile(join(outDir, 'piling-rust-surface.webp')),
  ]);
}

const src = process.argv[2];
if (!src) throw new Error('Usage: node marina/build-surfaces.mjs <source-directory> (see marina/README.md)');
await Promise.all([buildDockPlanks(src), buildGangwayTread(), buildAluminumRail(), buildPilingRust(src)]);
