// Reduce four scanned boulders and settle them on the harbour bank: node fulford/build-bank.mjs /empty/folder
// The folder receives the Poly Haven originals and stays outside the repository.
// Reads the shoreline and every deck above it from fulford.glb, so rebuild after build.py.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshGPUInstancing, EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier as Simplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as T from 'three';
import { offshore, shoreline } from './shore.ts';

const downloads = process.argv[2];
if (!downloads) throw Error('Pass a folder outside the repository for the original scans');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, Simplifier.ready]);
let seed = 5273;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const between = (a, b) => a + (b - a) * random();
const { clamp, smoothstep, lerp } = T.MathUtils;

// Single angular blocks whose textures are in a few large pieces, so they reduce cleanly.
const scans = {
  namaqualand_boulder_03: {
    gltf: '419d98b4512f1bc06245555c84f6effc',
    bin: 'ded61ea310a66144546eac2a891b6dba',
    diff: 'd025cdf2d90fe94cbc2ae5a9784e7a03',
    nor_gl: 'd2d2c1459c74ae308eb895178e4757ed',
    arm: 'd474b780658e7038da53b4328725b4f1',
  },
  namaqualand_boulder_04: {
    gltf: '7cc9f708bf5792f89af6638465cac3b4',
    bin: 'bd83376dfe39432568dc13a8fb738953',
    diff: '0ef2c0fe9eaca715efad500c13ce140c',
    nor_gl: 'e642a0c62a3b33adf953a7832f9231ae',
    arm: '03f2b36ad3349fc1768dbd20c9b07403',
  },
  namaqualand_boulder_05: {
    gltf: '93b2f39714f9b4d19197335eb22d9283',
    bin: '64bca194605dee7e361d43beabb3d4b7',
    diff: 'de60e1accb73ea17db74fc2fedda85b5',
    nor_gl: '0337869f7d21c538f307792a927c8db2',
    arm: 'aa40bbddb8be6e13b0e6cba68c99b3e0',
  },
  namaqualand_boulder_06: {
    gltf: '64791b0352526beffa233116758ef9a6',
    bin: '1643b528fa072dc3bf5bc5ad6add1933',
    diff: 'edffd9c1cd6a0acbaccc2b75eeda47ba',
    nor_gl: '3798db04e45dbb4bccd35d64ad5dfa20',
    arm: 'f858b35124fdd60f6220c96a9a09c3bf',
  },
};
async function original(url, path, md5) {
  const file = join(downloads, path);
  if (!existsSync(file)) {
    const answer = await fetch(url, { headers: { 'User-Agent': 'asset-build/1.0' } });
    if (!answer.ok) throw Error(answer.status + ' ' + url);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
  }
  const found = createHash('md5').update(readFileSync(file)).digest('hex');
  if (found !== md5) throw Error(`${path} is ${found}, expected ${md5}`);
  return file;
}
async function fetchScan(name) {
  const at = 'https://dl.polyhaven.org/file/ph-assets/Models/', sums = scans[name];
  const [, ...maps] = await Promise.all([
    original(`${at}gltf/8k/${name}/${name}.bin`, name + '.bin', sums.bin),
    ...['diff', 'nor_gl', 'arm'].map((map) =>
      original(`${at}jpg/1k/${name}/${name}_${map}_1k.jpg`, `textures/${name}_${map}_1k.jpg`, sums[map])),
    original(`${at}gltf/1k/${name}/${name}_1k.gltf`, name + '.gltf', sums.gltf),
  ]);
  return maps;
}

// Join the vertices that only the scan's own shading split, then remove detail
// without crossing the edges of the texture. Crossing them smears the picture.
async function reduce(name, corner) {
  const [mesh] = (await new NodeIO().read(join(downloads, name + '.gltf'))).getRoot().listMeshes();
  const [scan] = mesh.listPrimitives();
  const [P, N, U] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => scan.getAttribute(k).getArray());
  const ids = new Map(), xyz = [], nor = [], uv = [];
  const joined = Uint32Array.from({ length: P.length / 3 }, (_, i) => {
    const key = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], U[i * 2], U[i * 2 + 1]].join();
    let id = ids.get(key);
    if (id === undefined) {
      ids.set(key, (id = ids.size));
      xyz.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      nor.push(0, 0, 0);
      uv.push(U[i * 2], U[i * 2 + 1]);
    }
    for (let j = 0; j < 3; j++) nor[id * 3 + j] += N[i * 3 + j];
    return id;
  });
  // Longest side along x, shortest up. The longest side becomes two units.
  const box = new T.Box3().setFromArray(xyz), size = box.getSize(new T.Vector3()).toArray(), middle = box.getCenter(new T.Vector3()).toArray();
  const [short, mid, long] = [0, 1, 2].sort((a, b) => size[a] - size[b]);
  const hand = (mid - long + 3) % 3 === 1 ? -1 : 1, unit = 2 / size[long];
  const count = ids.size, position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const turn = (from, scale, shift) => [long, short, mid].map((k, j) => (from[i * 3 + k] - shift[k]) * scale * (j === 2 ? hand : 1));
    position.set(turn(xyz, unit, middle), i * 3);
    normal.set(new T.Vector3(...turn(nor, 1, [0, 0, 0])).normalize().toArray(), i * 3);
  }
  const attributes = new Float32Array(count * 5);
  for (let i = 0; i < count; i++) {
    attributes.set(normal.subarray(i * 3, i * 3 + 3), i * 5);
    attributes.set([uv[i * 2], uv[i * 2 + 1]], i * 5 + 3);
  }
  let index = scan.getIndices().getArray().map((v) => joined[v]);
  index = Uint32Array.from(index);
  const versions = [[760, []], [230, []], [64, ['Permissive']]].map(([triangles, flags]) => {
    [index] = Simplifier.simplifyWithAttributes(index, position, 3, attributes, 5, [0.4, 0.4, 0.4, 4, 4], null, triangles * 3, 1, flags);
    const [remap, used] = Simplifier.compactMesh(index.slice());
    const out = { index: Uint16Array.from(index, (v) => remap[v]), position: new Int16Array(used * 4), normal: new Int8Array(used * 4), uv: new Uint16Array(used * 2) };
    remap.forEach((to, i) => {
      if (to >= used) return;
      for (let j = 0; j < 3; j++) {
        out.position[to * 4 + j] = Math.round(clamp(position[i * 3 + j], -1, 1) * 32767);
        out.normal[to * 4 + j] = Math.round(normal[i * 3 + j] * 127);
      }
      out.uv[to * 2] = Math.round((corner[0] + clamp(uv[i * 2], 0, 1)) * 0.5 * 65535);
      out.uv[to * 2 + 1] = Math.round((corner[1] + clamp(uv[i * 2 + 1], 0, 1)) * 0.5 * 65535);
    });
    return out;
  });
  return versions;
}

// One sheet for all four. Bring them to one grey-brown and keep each scan's own light and dark.
const side = 512, stone = [0.158, 0.143, 0.121];
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const coded = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
async function repaint([diffuse, relief, arm]) {
  const raw = (file) => sharp(file).resize(side, side).removeAlpha().raw().toBuffer();
  const [d, n, a] = await Promise.all([diffuse, relief, arm].map(raw));
  const mean = [0, 0, 0];
  for (let i = 0; i < d.length; i++) mean[i % 3] += (linear(d[i]) * 3) / d.length;
  const weigh = (r, g, b) => 0.21 * r + 0.72 * g + 0.07 * b, average = weigh(...mean);
  const colour = Buffer.alloc(d.length), surface = Buffer.alloc(d.length);
  for (let i = 0; i < d.length; i += 3) {
    const rgb = [0, 1, 2].map((j) => linear(d[i + j])), light = weigh(...rgb) / average;
    // Hold back the deepest shadows. The pile casts its own.
    const tone = Math.min(2, light) ** 0.74;
    for (let j = 0; j < 3; j++) {
      const hue = clamp(rgb[j] / mean[j] / Math.max(0.05, light), 0.5, 1.8);
      colour[i + j] = Math.round(clamp(coded(stone[j] * tone * lerp(1, hue, 0.45)), 0, 255));
    }
    surface[i] = n[i];
    surface[i + 1] = n[i + 1];
    surface[i + 2] = a[i + 1];
  }
  return [colour, surface];
}
const corners = [[0, 0], [1, 0], [0, 1], [1, 1]], names = Object.keys(scans);
const maps = await Promise.all(names.map(fetchScan));
const shapes = await Promise.all(names.map((name, i) => reduce(name, corners[i])));
const painted = await Promise.all(maps.map(repaint));
const sheet = async (layer, size, quality) => sharp(await sharp({ create: { width: side * 2, height: side * 2, channels: 3, background: '#808080' } })
  .composite(painted.map((p, i) => ({ input: p[layer], raw: { width: side, height: side, channels: 3 }, left: corners[i][0] * side, top: corners[i][1] * side })))
  .png().toBuffer()).resize(size, size).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
// These sizes keep the whole map inside the texture budget.
const [colour, surface] = await Promise.all([sheet(0, 768, 78), sheet(1, 600, 76)]);

// The village, in its own metres.
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const village = new Map((await io.read(fileURLToPath(new URL('./fulford.glb', import.meta.url)))).getRoot().listNodes().filter((n) => n.getMesh())
  .map((n) => {
    const [p] = n.getMesh().listPrimitives(), g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(p.getAttribute('POSITION').getArray(), 3));
    return [n.getName(), g.setIndex(new T.BufferAttribute(p.getIndices().getArray(), 1))];
  }));
const { line } = shoreline(village.get('Finish rock'));
// The far headland beyond the village keeps its bare slope, as before.
const west = -135, east = 153;

// Heights on a grid: the ground or stones so far, and the lowest thing built above.
const cell = 0.1, left = -142, top = -72, cols = 3040, rows = 2760;
const height = new Float32Array(cols * rows).fill(-Infinity), wanted = new Float32Array(cols * rows).fill(-Infinity);
const ceiling = new Float32Array(cols * rows).fill(Infinity), offset = new Float32Array(cols * rows).fill(NaN);
const at = (x, z) => Math.floor((z - top) / cell) * cols + Math.floor((x - left) / cell);
// Below the lowest tide. The bank is wider where the crown climbs at its east end.
const foot = (crown) => crown + 2.9, widest = foot(5.7);
const bed = (out, crown) => Math.min(crown - 0.05, crown - 0.3 - 0.97 * out);
for (const [[a, , b], [c, , d]] of line)
  for (let z = Math.min(b, d) - 10; z < Math.max(b, d) + 10; z += cell)
    for (let x = Math.min(a, c) - 10; x < Math.max(a, c) + 10; x += cell) {
      const i = at(x, z);
      if (x < left || x > left + cols * cell || !Number.isNaN(offset[i])) continue;
      const { out, crown } = offshore(line, x, z);
      offset[i] = out;
      if (out > foot(crown) + 1 || out < -2 || x < west || x > east) continue;
      height[i] = out < 0 ? crown : Math.max(bed(out, crown), crown - 1.85 * out);
      if (out < foot(crown) - 0.4) wanted[i] = Math.min(crown + 0.12, bed(out, crown) + 0.72);
    }
{
  const [a, b, c, e, f, n] = Array.from({ length: 6 }, () => new T.Vector3());
  for (const [name, g] of village) {
    if (/rock|ridges|meadow|roads|streetscape|Neighbouring/i.test(name)) continue;
    // Paving lies on the land, but the ferry compound's edge overhangs the bank.
    const paving = /asphalt|gravel/.test(name);
    const p = g.getAttribute('position'), order = g.index;
    for (let i = 0; i < order.count; i += 3) {
      [a, b, c].forEach((v, j) => v.fromBufferAttribute(p, order.getX(i + j)));
      n.crossVectors(e.subVectors(b, a), f.subVectors(c, a));
      // Posts may stand among the stones. Undersides, decks and floats may not touch them.
      if (Math.abs(n.y) < 0.4 * n.length() || n.length() < 0.02) continue;
      const u = Math.ceil(e.length() / 0.08), w = Math.ceil(f.length() / 0.08);
      for (let j = 0; j <= u; j++) for (let k = 0; k <= w * (1 - j / u); k++) {
        const x = a.x + (e.x * j) / u + (f.x * k) / w, z = a.z + (e.z * j) / u + (f.z * k) / w, q = at(x, z);
        if (paving ? offset[q] > 0 : !Number.isNaN(offset[q])) ceiling[q] = Math.min(ceiling[q], a.y + (e.y * j) / u + (f.y * k) / w);
      }
    }
  }
}

// Try each block in many attitudes. Record its underside and top on a small grid.
const attitudes = [], turns = 60, mix = [0.36, 0.68, 0.8, 1];
shapes.forEach(([{ index, position }], shape) => {
  const v = [0, 1, 2].map(() => new T.Vector3());
  for (let turn = 0; turn < turns; turn++) {
    // Most lie on a broad face, tipped down the bank. A few stand on edge.
    const q = new T.Quaternion().setFromEuler(new T.Euler(between(0.25, 0.95), 0, 0));
    q.multiply(new T.Quaternion().setFromEuler(new T.Euler(between(-0.25, 0.25), between(0, 6.283), between(-0.25, 0.25) + (turn % 5 === 4 ? 1.2 : 0), 'YXZ')));
    if (turn % 2) q.multiply(new T.Quaternion(1, 0, 0, 0));
    const n = 24, low = new Float32Array(n * n).fill(Infinity), high = new Float32Array(n * n).fill(-Infinity);
    for (let i = 0; i < index.length; i += 3) {
      v.forEach((p, j) => p.fromArray(position, index[i + j] * 4).divideScalar(32767).applyQuaternion(q));
      for (let s = 0; s <= 5; s++) for (let t = 0; t <= 5 - s; t++) {
        const f = s / 5, g = t / 5, h = 1 - f - g;
        const [x, y, z] = ['x', 'y', 'z'].map((k) => v[0][k] * h + v[1][k] * f + v[2][k] * g);
        const k = clamp(Math.floor((z / 2.4 + 0.5) * n), 0, n - 1) * n + clamp(Math.floor((x / 2.4 + 0.5) * n), 0, n - 1);
        low[k] = Math.min(low[k], y);
        high[k] = Math.max(high[k], y);
      }
    }
    const points = [];
    for (let k = 0; k < n * n; k++) if (high[k] > -Infinity) points.push([((k % n) + 0.5) / n * 2.4 - 1.2, ((Math.floor(k / n) + 0.5) / n) * 2.4 - 1.2, low[k], high[k]]);
    attitudes.push({ shape, q, points });
  }
});

const placed = shapes.map(() => []);
const level = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
function settle(x, z, half, tries, slack) {
  const { heading } = offshore(line, x, z);
  const c = Math.cos(heading), s = Math.sin(heading);
  // Choose the block first. The slab fits almost anywhere and would crowd out the rest.
  const pick = random(), shape = mix.findIndex((share) => pick < share);
  let best, least = slack;
  for (let t = 0; t < tries; t++) {
    const pose = attitudes[shape * turns + Math.floor(random() * turns)];
    const cells = [], gaps = [];
    let clear = Infinity, open = 0;
    for (const [u, w, low, high] of pose.points) {
      const i = at(x + half * (u * c - w * s), z + half * (u * s + w * c));
      if (!(height[i] > -Infinity)) { open++; continue; }
      cells.push([i, low * half, high * half]);
      gaps.push(height[i] - low * half);
      // The land and the paths on it stay clear.
      const limit = offset[i] < -0.15 ? height[i] + 0.12 : ceiling[i] - (ceiling[i] < 1.8 ? 2.9 : 0.22);
      clear = Math.min(clear, limit - high * half);
    }
    if (open > pose.points.length * 0.25) continue;
    gaps.sort((a, b) => a - b);
    // Let the highest contacts bed in slightly, as if the smaller stones had shifted.
    const y = Math.min(clear, gaps[Math.floor(gaps.length * 0.7)] - 0.04 * half);
    let score = 0;
    for (const [i, low, high] of cells) {
      const lift = y + low - height[i], proud = y + high - wanted[i];
      score += Math.max(0, lift) * 0.9 + Math.max(0, -lift - 0.25) * 0.6 + Math.max(0, proud) * 2 + Math.max(0, -proud) * 0.35;
    }
    score /= cells.length * half;
    if (y + half < -4 || score > least) continue;
    least = score;
    best = { pose, y, cells, heading };
  }
  if (!best) return false;
  for (const [i, , high] of best.cells) height[i] = Math.max(height[i], best.y + high);
  level.setFromAxisAngle(up, -best.heading).multiply(best.pose.q);
  placed[best.pose.shape].push([x, best.y, z, ...level.toArray(), half]);
  return true;
}
// Work up from the toe in courses, then wedge smaller stones into whatever is still low.
const lengths = line.map(([[a, , b], [c, , d]]) => Math.hypot(c - a, d - b));
function along(step, out, visit) {
  line.forEach(([[a, , b], [c, , d]], k) => {
    const dx = (c - a) / lengths[k], dz = (d - b) / lengths[k];
    for (let s = -out * 0.5; s < lengths[k] + out * 0.5; s += step * between(0.75, 1.25)) {
      const o = out + between(-0.25, 0.25), x = a + dx * s - dz * o, z = b + dz * s + dx * o;
      if (x < west + 0.5 || x > east) continue;
      const i = at(x, z);
      // At a corner, one length's courses run past the end of the next.
      if (Math.abs(offset[i] - o) < 0.3) visit(x, z, i);
    }
  });
}
for (let out = widest - 0.4; out > 0.2; out -= 0.7)
  along(1.1, out, (x, z, i) => { if (wanted[i] - height[i] > 0.25) settle(x, z, between(0.75, 1.15) * (random() < 0.12 ? 1.25 : 1), 26, 0.9); });
for (const [size, low, reach] of [[0.8, 0.36, 0.45], [0.55, 0.32, 0.4], [0.36, 0.3, 0.3]])
  for (let out = widest - 0.8; out > 0; out -= reach)
    along(reach * 1.1, out, (x, z, i) => { if (wanted[i] - height[i] > low) settle(x, z, size * between(0.85, 1.2), 16, 1.5); });
{
  let bare = 0, cells = 0;
  for (let i = 0; i < offset.length; i++) if (offset[i] > 0.2 && offset[i] < 4 && wanted[i] > -Infinity && ceiling[i] === Infinity) { cells++; if (wanted[i] - height[i] > 0.55) bare++; }
  console.log('stones', placed.map((p) => p.length), 'of the open bank still low', (bare / cells).toFixed(3));
}

// Planting. Thickets and gaps come from one slow wave along the shore, species from another.
const wave = (s, n) => {
  const hash = (k) => { const v = Math.sin(k * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
  const k = Math.floor(s), t = s - k;
  return lerp(hash(k), hash(k + 1), t * t * (3 - 2 * t));
};
const glass = village.get('Finish glass').getAttribute('position');
// How close to a window the line inland passes. Planting in front of one stays low.
function outlook(x, z, heading) {
  let near = 1e9;
  for (let i = 0; i < glass.count; i++) {
    const u = glass.getX(i) - x, w = glass.getZ(i) - z, inland = u * Math.sin(heading) - w * Math.cos(heading);
    if (inland > 0 && inland < 17) near = Math.min(near, Math.abs(u * Math.cos(heading) + w * Math.sin(heading)));
  }
  return near;
}
const planting = { grass: [], shrub: [], fern: [], bloom: [] };
function plant(kind, x, z, tall, sink = 0.05) {
  const i = at(x, z);
  if (!(height[i] > -Infinity) || ceiling[i] < Infinity) return;
  // Soil gathers between the stones, never on top of one.
  let above = 0;
  for (let u = -4; u <= 4; u += 2) for (let w = -4; w <= 4; w += 2) above += height[i + u * cols + w] > height[i] + 0.12;
  if (offset[i] > 0 && above < 13 || offset[i] <= 0 && height[i] > 3.12 + Math.max(0, x - 144)) return;
  // Ferns grow from their origin. The other plants are centred in a unit box.
  const lift = kind === 'fern' ? 0 : tall / 2, wide = tall * (kind === 'shrub' ? between(1.1, 1.7) : 1);
  planting[kind].push([x, height[i] - sink + lift, z, random() * 6.283, wide, tall]);
}
let before = 0;
line.forEach(([[a, h, b], [c, k, d]], n) => {
  const dx = (c - a) / lengths[n], dz = (d - b) / lengths[n], heading = Math.atan2(dz, dx);
  for (let s = 0; s < lengths[n]; s += 0.16) {
    const x0 = a + dx * s, z0 = b + dz * s, t = before + s;
    // Match where coast.py plants the crown: not under the wharves or along the ferry compound.
    if (x0 < west || x0 > east || (x0 > -24 && x0 < 34 && z0 > 68 && z0 < 126)) continue;
    const put = (kind, out, tall, sink) => {
      const along = between(-0.3, 0.3);
      plant(kind, x0 + dx * along - dz * out, z0 + dz * along + dx * out, tall, sink);
    };
    const thicket = smoothstep(wave(t / 6.5, 1) * 0.7 + wave(t / 2.3, 2) * 0.3, 0.38, 0.66);
    const meadow = 0.25 + 0.75 * smoothstep(wave(t / 4.1, 3), 0.25, 0.7);
    const wooded = (x0 > 49 && z0 > 120) || (z0 < 45 && x0 < 43);
    const view = outlook(x0, z0, heading), most = lerp(0.7, 2.6, smoothstep(view, 1.6, 4.5));
    if (wooded && random() < 0.7 * thicket) put('shrub', -between(0.45, 2.1), Math.min(most * between(0.75, 1), between(0.55, 1.25) * (0.7 + 1.2 * thicket)), 0.18);
    if (wooded && random() < 0.05) put('shrub', between(-0.7, 0.9), Math.min(most, between(0.3, 0.7)), 0.12);
    if (wooded && random() < 0.16 * smoothstep(wave(t / 5.2, 4), 0.5, 0.75)) put('fern', between(-0.9, 0.5), 0.6, 0.02);
    if (random() < 0.05 * meadow) put('bloom', between(-1.1, 0.2), between(0.22, 0.42), 0.02);
    // Grass is thick on the land and thins into pockets between the upper stones.
    for (let j = 0; j < 9; j++) {
      const out = between(-1.7, 1.7);
      if (random() < meadow * (1 - smoothstep(out, -0.7, 1.7)) * 0.8) put('grass', out, between(0.24, 0.55) * (0.8 + 0.6 * meadow), 0.04);
    }
  }
  before += lengths[n];
});
console.log('plants', Object.entries(planting).map(([kind, rows]) => kind + ' ' + rows.length).join(', '));

// A dark core under the stones. It carries the slope below the lowest tide.
const core = { xyz: [], rgb: [], index: [] }, courses = [-0.05, 0.5, 1.2, 2, 3, 4.2, 6.3, widest + 0.4];
line.forEach(([[a, , b], [c, , d]], n) => {
  if (Math.max(a, c) < west || Math.min(a, c) > east) return;
  const dx = (c - a) / lengths[n], dz = (d - b) / lengths[n], steps = Math.ceil(lengths[n] / 2), base = core.xyz.length / 3;
  for (let i = 0; i <= steps; i++) courses.forEach((o, j) => {
    // Fan out at each end, so the lengths overlap around a corner.
    // Stop short of the last stones, or a bare edge shows past them.
    const s = lerp(-o * 0.7, lengths[n] + o * 0.7, i / steps), x = Math.min(a + dx * s - dz * o, east - 1), z = b + dz * s + dx * o;
    const { out, crown } = offshore(line, x, z);
    core.xyz.push(x, out < 0 ? crown - 0.4 : bed(out, crown) - 0.25, z);
    core.rgb.push(8, 7, 6, 255);
    const v = base + i * courses.length + j;
    if (i && j) core.index.push(v - courses.length - 1, v - courses.length, v - 1, v - courses.length, v, v - 1);
  });
});

const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTTextureWebP).setRequired(true);
const instancing = doc.createExtension(EXTMeshGPUInstancing).setRequired(true);
const accessor = (type, array, normalized = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array).setNormalized(normalized);
const texture = (name, image) => doc.createTexture(name).setImage(image).setMimeType('image/webp');
// The blue channel of the normal texture holds the roughness. bank.ts unpacks it.
const material = doc.createMaterial('stone').setMetallicFactor(0).setBaseColorTexture(texture('colour', colour)).setNormalTexture(texture('surface', surface));
const round = (v) => Math.round(v * 256) / 256;
const repeat = (node, poses) => node.setExtension('EXT_mesh_gpu_instancing', instancing.createInstancedMesh()
  .setAttribute('TRANSLATION', accessor('VEC3', new Float32Array(poses.flatMap(([p]) => p.map(round)))))
  .setAttribute('ROTATION', accessor('VEC4', new Int16Array(poses.flatMap(([, q]) => q.map((v) => Math.round(v * 32767)))), true))
  .setAttribute('SCALE', accessor('VEC3', new Float32Array(poses.flatMap(([, , s]) => s.map(round))))));
names.forEach((name, i) => shapes[i].forEach((version, far) => {
  const vertices = (type, size, array) => {
    // Meshopt wants every vertex to fill whole words. Drop the padding from the declared type.
    const tight = new array.constructor((array.length / 4) * 3);
    for (let k = 0; k < tight.length; k++) tight[k] = array[Math.floor(k / 3) * 4 + (k % 3)];
    return accessor(type, size === 4 ? tight : array, true);
  };
  const part = doc.createPrimitive().setMaterial(material).setIndices(accessor('SCALAR', version.index))
    .setAttribute('POSITION', vertices('VEC3', 4, version.position))
    .setAttribute('NORMAL', vertices('VEC3', 4, version.normal))
    .setAttribute('TEXCOORD_0', accessor('VEC2', version.uv, true));
  const label = 'boulder' + name.slice(-1);
  const node = doc.createNode(far ? `${label}_${far}` : label).setMesh(doc.createMesh(label).addPrimitive(part));
  if (!far) repeat(node, placed[i].map((p) => [p.slice(0, 3), p.slice(3, 7), Array(3).fill(p[7])]));
  scene.addChild(node);
}));
// Only the poses of the plants. bank.ts gives them the shapes the village already has.
const mark = doc.createMesh('mark').addPrimitive(doc.createPrimitive().setIndices(accessor('SCALAR', new Uint16Array([0, 0, 0])))
  .setAttribute('POSITION', accessor('VEC3', new Float32Array(3))));
for (const [kind, rows] of Object.entries(planting))
  scene.addChild(repeat(doc.createNode(kind).setMesh(mark), rows.map(([x, y, z, yaw, wide, tall]) =>
    [[x, y, z], [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], [wide, tall, wide]])));
scene.addChild(doc.createNode('core').setMesh(doc.createMesh('core').addPrimitive(doc.createPrimitive()
  .setIndices(accessor('SCALAR', new Uint16Array(core.index)))
  .setAttribute('POSITION', accessor('VEC3', new Float32Array(core.xyz)))
  .setAttribute('COLOR_0', accessor('VEC4', new Uint8Array(core.rgb), true)))));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const file = fileURLToPath(new URL('./bank.glb', import.meta.url));
await io.write(file, doc);
console.log('triangles', shapes.map((s) => s.map((v) => v.index.length / 3)), 'textures', colour.length, surface.length, 'file', readFileSync(file).length);
