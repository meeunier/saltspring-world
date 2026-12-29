// Dress the shore below Morningside Road with scanned wood, rock and leaves: node fulford/build-morningside.mjs /empty/folder
// The folder receives the Poly Haven originals and stays outside the repository.
// Reads the ground from fulford.glb and the settled boulders from bank.glb, so rebuild after either.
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
let seed = 8161;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const between = (a, b) => a + (b - a) * random();
const { clamp, smoothstep, lerp } = T.MathUtils;

const at = 'https://dl.polyhaven.org/file/ph-assets/';
const sums = {
  dead_tree_trunk: { bin: '2a2b05e67a5c51fba5fc7591a7857957', gltf: '7bbf9fc9fdf61b50ed0495a29c03ecab', diff: 'fe92c64532d4684d3239f6edc7733192', nor_gl: '28992c1123371ae1899e49360953c846' },
  dead_tree_trunk_02: { bin: '7848170c88b67d9e1d5e7d111db7b7ff', gltf: 'c16595a5951634914898e1eb6bb0ed3d', diff: 'c1d318584b077b9350477f8873821b45', nor_gl: '941c7d88f2eaffd771807b3bc7f4a01f' },
  dry_branches_medium_01: { bin: '10de852c8bf38e3f3ca5fb1d6c8de9d0', gltf: 'bd6d60dff97c59a80d770f94f23b566b', diff: '2b01d9d1613c88496250f64828566f7c', nor_gl: 'd374fbbd8c4829310104cce0de7cd826' },
  tree_stump_01: { bin: 'acb292727949126b92e58217fd50fca9', gltf: 'fedfc620634a8dbaf6345413b13abe1a', diff: 'c71fe60400276a37b8847048cbec3720', nor_gl: 'cc2a3c6e4682a521b15cccc61a416bbf' },
  rock_moss_set_02: { bin: 'a63878339f14feceab7347cc28110eaa', gltf: '257569e8c064d0cf198ff866446a5f96', diff: '50a31622ba7d6f3b8157035ce375de4d', nor_gl: '936601de53528f15a12d16a7e187a4f1' },
  shrub_04: { diff: 'b2b4682a82f44be10b8d4b4d481a4fe8', alpha: 'c899653f9884941bdb2ada187809f4c8' },
  shrub_sorrel_01: { bin: '5b6481fc43f4dc36ab4e80d79a19119f', gltf: 'd56d50a8492bd7d7c7a0a571f42239c6', diff: 'bef299def81bd55c2b378d53dad803b5', alpha: 'd73e433a4b041bb19e4dfb4266598e9a' },
  bark_brown_02: { diff: '6669cca520594bdca19f94084984ab72', nor_gl: '1cad3fe0349a44df2d4d1c2859c79920' },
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
await Promise.all(Object.entries(sums).flatMap(([name, parts]) => Object.entries(parts).map(([part, md5]) => {
  if (part === 'bin') return original(`${at}Models/gltf/8k/${name}/${name}.bin`, `${name}/${name}.bin`, md5);
  if (part === 'gltf') return original(`${at}Models/gltf/1k/${name}/${name}_1k.gltf`, `${name}/${name}.gltf`, md5);
  const [kind, type] = part === 'alpha' ? ['Models', 'png'] : [name === 'bark_brown_02' ? 'Textures' : 'Models', 'jpg'];
  return original(`${at}${kind}/${type}/1k/${name}/${name}_${part}_1k.${type}`, `${name}/textures/${name}_${part}_1k.${type}`, md5);
})));
const picture = (name, map, type = 'jpg') => join(downloads, name, 'textures', `${name}_${map}_1k.${type}`);

// Scans

// Read the mesh alone. The pictures are packed separately below.
async function scan(name, part) {
  const json = JSON.parse(readFileSync(join(downloads, name, name + '.gltf')));
  for (const key of ['images', 'textures', 'materials', 'samplers']) delete json[key];
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  const doc = await new NodeIO().readJSON({ json, resources: { [json.buffers[0].uri]: readFileSync(join(downloads, name, name + '.bin')) } });
  const node = doc.getRoot().listNodes().find((n) => n.getMesh() && (!part || n.getName().endsWith(part)));
  const [p] = node.getMesh().listPrimitives();
  const [P, N, U] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => p.getAttribute(k).getArray());
  // Join the vertices that only the scan's own shading split.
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
  return { index: Uint32Array.from(p.getIndices().getArray(), (v) => joined[v]), xyz: Float32Array.from(xyz), nor: Float32Array.from(nor), uv: Float32Array.from(uv) };
}
// Centre a scan over its footprint. Keep the height it was scanned at.
function centre({ xyz }) {
  const box = new T.Box3().setFromArray(xyz), mid = box.getCenter(new T.Vector3());
  for (let i = 0; i < xyz.length; i += 3) { xyz[i] -= mid.x; xyz[i + 2] -= mid.z; }
  return new T.Box3().setFromArray(xyz);
}
// tile is [left, top, width, height] in the sheet, from 0 to 1.
function versions(source, tile, steps) {
  const count = source.xyz.length / 3, attributes = new Float32Array(count * 5), n = new T.Vector3();
  for (let i = 0; i < count; i++) {
    n.fromArray(source.nor, i * 3).normalize().toArray(attributes, i * 5);
    attributes.set(source.uv.subarray(i * 2, i * 2 + 2), i * 5 + 3);
  }
  let index = source.index;
  return steps.map(([triangles, flags = []]) => {
    if (triangles * 3 < index.length)
      [index] = Simplifier.simplifyWithAttributes(index, source.xyz, 3, attributes, 5, [0.3, 0.3, 0.3, 2, 2], null, triangles * 3, 1, flags);
    const [remap, used] = Simplifier.compactMesh(index.slice());
    const out = { index: Array.from(index, (v) => remap[v]), position: new Float32Array(used * 3), normal: new Float32Array(used * 3), uv: new Float32Array(used * 2) };
    remap.forEach((to, i) => {
      if (to >= used) return;
      out.position.set(source.xyz.subarray(i * 3, i * 3 + 3), to * 3);
      out.normal.set(attributes.subarray(i * 5, i * 5 + 3), to * 3);
      out.uv[to * 2] = tile[0] + clamp(source.uv[i * 2], 0.002, 0.998) * tile[2];
      out.uv[to * 2 + 1] = tile[1] + clamp(source.uv[i * 2 + 1], 0.002, 0.998) * tile[3];
    });
    return out;
  });
}
class Shape {
  index = []; position = []; normal = []; uv = []; color = [];
  vertex(p, n, u, v, light) {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(...n.clone().normalize().toArray());
    this.uv.push(u, v);
    this.color.push(light, light, light);
    return this.position.length / 3 - 1;
  }
}
// The foot of a trunk, spreading into the roots. One unit tall and one in radius.
function buttress() {
  const shape = new Shape(), rings = [[-0.07, 2.5], [0, 1.95], [0.035, 1.5], [0.09, 1.2], [0.2, 1.04], [0.45, 0.93], [0.75, 0.8], [1, 0.42]], sides = 14;
  rings.forEach(([y, r], j) => {
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * 2 * Math.PI, lobe = Math.max(0, r - 1);
      const radius = r + lobe * (0.42 * Math.sin(a * 5 + 1) + 0.24 * Math.sin(a * 3));
      const p = new T.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius);
      // The bark photograph runs up the trunk and back so its ends always meet.
      shape.vertex(p, new T.Vector3(p.x, lobe * 0.8, p.z), 2 / 3 + (0.01 + 0.98 * (k / sides)) / 3, 0.505 + 0.49 * Math.abs(1 - 2 * Math.max(0, y) ** 0.8), 1);
      if (j && k) { const v = (j * (sides + 1)) + k, w = v - sides - 1; shape.index.push(w - 1, v - 1, w, w, v - 1, v); }
    }
  });
  return shape;
}
// Bent sprays around a stem, in a unit box above the ground. Light catches the outside.
function clump(tiles, count, { reach, rise, wide, droop, dark = 0.34 }) {
  const shape = new Shape();
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + between(-0.4, 0.4), t = (i + 0.5) / count, out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new T.Vector3(-out.z, 0, out.x).applyAxisAngle(out, between(-0.7, 0.7));
    const root = out.clone().multiplyScalar(0.06 + 0.12 * (1 - t));
    const far = reach * (1 - 0.62 * t) * between(0.8, 1.15), tall = rise * (0.45 + 0.6 * t) * between(0.85, 1.1);
    const [u, v] = tiles[i % tiles.length], first = shape.position.length / 3;
    for (let j = 0; j <= 3; j++) {
      const s = j / 3, p = root.clone().addScaledVector(out, far * s ** 1.15);
      p.y = tall * (s - droop * s * s) - 0.03;
      const w = wide * (0.8 + 0.2 * Math.sin(s * Math.PI));
      for (const h of [-1, 1]) {
        const q = p.clone().addScaledVector(side, h * w / 2);
        const light = (dark + (1.12 - dark) * smoothstep(q.y / rise + 0.35 * Math.hypot(q.x, q.z), 0.05, 0.95)) * (0.9 + 0.2 * (i % 3) / 2);
        shape.vertex(q, new T.Vector3(q.x * 0.9, 0.75, q.z * 0.9), u + (0.5 + 0.485 * h) / 2, v + (0.99 - 0.98 * s) / 2, light);
      }
      if (j) { const k = first + j * 2; shape.index.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
  }
  return shape;
}

const third = 1 / 3, half = 1 / 2;
const parts = {}, boxes = {};
async function reduce(label, name, part, tile, steps, squeeze) {
  const source = await scan(name, part);
  squeeze?.(source);
  boxes[label] = centre(source);
  // Where wood bears its weight. A few stubs reach lower and go between the stones.
  const heights = Float32Array.from({ length: source.xyz.length / 3 }, (_, i) => source.xyz[i * 3 + 1]).sort();
  boxes[label].foot = heights[Math.floor(heights.length * 0.14)];
  parts[label] = versions(source, tile, steps);
}
const rough = ['Permissive'];
await reduce('log', 'dead_tree_trunk', '', [0, 0, third, half], [[800], [200, rough]]);
await reduce('drift', 'dead_tree_trunk_02', '', [third, 0, third, half], [[1100], [260, rough]]);
for (const k of 'ab') await reduce('branch' + k, 'dry_branches_medium_01', '_' + k, [2 * third, 0, third, half], [[320, rough], [90, rough]]);
await reduce('stump', 'tree_stump_01', '', [0, half, third, half], [[1300], [320, rough]]);
for (const k of ['09', '11']) await reduce('rock' + +k, 'rock_moss_set_02', 'rock' + k, [third, half, third, half], [[420], [110, rough]]);
parts.buttress = [buttress()];
parts.salal = [clump([[0, 0], [half, 0]], 15, { reach: 0.62, rise: 1, wide: 0.6, droop: 0.32 }), clump([[0, 0], [half, 0]], 6, { reach: 0.6, rise: 1, wide: 0.95, droop: 0.3 })];
parts.weed = [clump([[half, half]], 7, { reach: 0.95, rise: 0.42, wide: 0.8, droop: 1.05, dark: 0.55 })];
await reduce('sorrel', 'shrub_sorrel_01', '_e', [0, half, half, half], [[420]]);

// Pictures

const side = 512;
const flat = (file) => sharp(file).removeAlpha().resize(side, side);
// Even out each photograph in linear light, then set its average tone.
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const coded = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
async function graded(file, tone, own) {
  const { data } = await flat(file).raw().toBuffer({ resolveWithObject: true });
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i++) mean[i % 3] += (linear(data[i]) * 3) / data.length;
  const weigh = (r, g, b) => 0.21 * r + 0.72 * g + 0.07 * b, average = weigh(...mean);
  for (let i = 0; i < data.length; i += 3) {
    const rgb = [0, 1, 2].map((j) => linear(data[i + j])), light = weigh(...rgb) / average;
    for (let j = 0; j < 3; j++) {
      const hue = clamp(rgb[j] / mean[j] / Math.max(0.05, light), 0.4, 2.2);
      data[i + j] = Math.round(clamp(coded(tone[j] * Math.min(2.4, light) ** 0.9 * lerp(1, hue, own)), 0, 255));
    }
  }
  return data;
}
const solids = [
  ['dead_tree_trunk', [0.15, 0.128, 0.094], 0.9],
  // Salt and sun bleach a drift log to silver.
  ['dead_tree_trunk_02', [0.36, 0.335, 0.295], 0.35],
  ['dry_branches_medium_01', [0.17, 0.145, 0.115], 0.8],
  ['tree_stump_01', [0.125, 0.112, 0.07], 1],
  ['rock_moss_set_02', [0.15, 0.15, 0.115], 1],
  ['bark_brown_02', [0.066, 0.052, 0.038], 0.8],
];
const sheet = async (tiles, size) => sharp(await sharp({ create: { width: side * 3, height: side * 2, channels: 3, background: '#808080' } })
  .composite(tiles.map((input, i) => ({ input, raw: { width: side, height: side, channels: 3 }, left: (i % 3) * side, top: Math.floor(i / 3) * side }))).png().toBuffer()).resize(...size);
const [colour, relief] = await Promise.all([
  Promise.all(solids.map(([n, tone, own]) => graded(picture(n, 'diff'), tone, own))).then((t) => sheet(t, [1200, 800])).then((s) => s.webp({ quality: 74, effort: 6, smartSubsample: true }).toBuffer()),
  Promise.all(solids.map(([n]) => flat(picture(n, 'nor_gl')).raw().toBuffer())).then((t) => sheet(t, [768, 512])).then((s) => s.webp({ quality: 74, effort: 6 }).toBuffer()),
]);

// Six leaves from the shrub scan, base down: left, top, width, height.
const leafBoxes = [[136, 98, 100, 240], [540, 72, 96, 318], [622, 390, 90, 206], [230, 648, 108, 330], [380, 686, 116, 270], [558, 686, 100, 266]];
// Sharp drops alpha last, so join the channels by hand.
async function masked(colour, mask) {
  const { data, info: { width, height } } = await sharp(colour).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const alpha = await sharp(mask).extractChannel(0).raw().toBuffer(), out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) { data.copy(out, i * 4, i * 3, i * 3 + 3); out[i * 4 + 3] = alpha[i]; }
  return sharp(out, { raw: { width, height, channels: 4 } });
}
const cut = await (await masked(picture('shrub_04', 'diff'), picture('shrub_04', 'alpha', 'png'))).png().toBuffer();
async function salal() {
  const layers = [], stem = [], bend = between(-46, 46);
  const point = (t) => [256 + bend * t * t, 505 - 372 * t];
  for (let i = 0; i <= 12; i++) stem.push(point(i / 12).join());
  const leaves = [];
  for (let i = 0; i < 15; i++) leaves.push([0.1 + 0.86 * (i / 14), i === 14 ? between(-12, 12) : (i % 2 ? 1 : -1) * between(42, 78)]);
  for (const [t, turn] of leaves) {
    const [left, top, width, height] = leafBoxes[Math.floor(random() * 6)], long = Math.round(between(148, 190) * (1 - 0.32 * t));
    const wide = Math.round(long * between(0.52, 0.62)), shade = between(0.62, 1.05), red = random() < 0.08 ? 1.7 : 1;
    const leaf = await sharp(cut).extract({ left, top, width, height }).resize(wide, long, { fit: 'fill' })
      .linear([0.47 * shade * red, 0.72 * shade, 0.36 * shade, 1], [0, 0, 0, 0]).png().toBuffer();
    const { data, info } = await sharp(leaf).rotate(turn, { background: '#0000' }).png().toBuffer({ resolveWithObject: true });
    const a = (turn * Math.PI) / 180, [x, y] = point(t);
    const cx = x + (Math.sin(a) * long) / 2, cy = y - (Math.cos(a) * long) / 2;
    layers.push([data, Math.round(cx - info.width / 2), Math.round(cy - info.height / 2), info]);
  }
  const pad = 200, canvas = sharp({ create: { width: side + 2 * pad, height: side + 2 * pad, channels: 4, background: '#0000' } }).composite([
    { input: Buffer.from(`<svg width="${side}" height="${side}"><polyline points="${stem.join(' ')}" fill="none" stroke="#5b3b28" stroke-width="7"/></svg>`), left: pad, top: pad },
    ...layers.map(([input, left, top]) => ({ input, left: left + pad, top: top + pad }))]);
  return sharp(await canvas.png().toBuffer()).extract({ left: pad, top: pad, width: side, height: side }).png().toBuffer();
}
// Rockweed forks evenly and swells at its tips.
function rockweed() {
  const lines = [];
  (function fork(x, y, angle, length, width, depth) {
    const u = x + Math.sin(angle) * length, v = y - Math.cos(angle) * length;
    const tone = ['#2f2c12', '#393515', '#443f19', '#524b1f', '#625825'][5 - depth] ?? '#6d6128';
    lines.push(`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${tone}" stroke-width="${width}" stroke-linecap="round"/>`);
    if (!depth) return lines.push(`<ellipse cx="${u}" cy="${v}" rx="8" ry="15" fill="#7d6e2f" transform="rotate(${(angle * 180) / Math.PI} ${u} ${v})"/>`);
    const spread = between(0.24, 0.42);
    for (const s of [-1, 1]) fork(u, v, angle * 0.82 + s * spread, length * between(0.76, 0.92), width * 0.9, depth - 1);
  })(256, 508, between(-0.1, 0.1), 108, 22, 5);
  return Buffer.from(`<svg width="${side}" height="${side}">${lines.join('')}</svg>`);
}
const sorrel = await (await masked(picture('shrub_sorrel_01', 'diff'), picture('shrub_sorrel_01', 'alpha', 'png')))
  .linear([0.62, 0.78, 0.6, 1], [0, 0, 0, 0]).resize(side, side).png().toBuffer();
const leaves = await (async () => {
  const layers = [[await salal(), 0, 0], [await salal(), side, 0], [sorrel, 0, side], [rockweed(), side, side]].map(([input, left, top]) => ({ input, left, top }));
  const painted = await sharp({ create: { width: side * 2, height: side * 2, channels: 4, background: '#0000' } }).composite(layers).png().toBuffer();
  const alpha = await sharp(painted).extractChannel(3).toBuffer();
  // Fill behind the leaves, or their edges darken as the picture shrinks.
  const under = await sharp({ create: { width: side * 2, height: side * 2, channels: 3, background: '#3c4d24' } })
    .composite([{ input: Buffer.from(`<svg width="${side}" height="${side}"><rect width="100%" height="100%" fill="#4b4520"/></svg>`), left: side, top: side }, { input: painted }]).png().toBuffer();
  return (await masked(under, alpha)).webp({ quality: 74, alphaQuality: 70, effort: 6, exact: true }).toBuffer();
})();

// The village, in its own metres

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const [village, bank] = await Promise.all([io.read(here('./fulford.glb')), io.read(here('./bank.glb'))]);
const nodes = village.getRoot().listNodes().filter((n) => n.getMesh());
const geometry = (node) => {
  const [p] = node.getMesh().listPrimitives(), g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(p.getAttribute('POSITION').getArray(), 3));
  return g.setIndex(new T.BufferAttribute(p.getIndices().getArray(), 1));
};
const { line } = shoreline(geometry(nodes.find((n) => n.getName() === 'Finish rock')));
const extras = nodes.find((n) => n.getExtras().planting).getExtras();
const trees = JSON.parse(extras.planting).filter(([kind]) => /fir|maple|douglas|arbutus/.test(kind)).map(([kind, x, y, z, size]) => [kind, x / 10, y / 10, z / 10, size / 10]);
const cars = JSON.parse(extras.vehicles ?? '[]').map(([, x, , z]) => [x, z]);

// The same centre lines as coast.py.
const morning = [[65, 100], [85, 117], [106, 134], [127, 151], [135, 156], [156, 169], [195, 190]];
const orchard = [[135, 156], [141.5, 144], [151.5, 129], [160, 116.2], [175, 93.8], [196, 62]];
const away = (x, z, path) => {
  let best = 1e9;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = path[i - 1], [c, d] = path[i], u = c - a, v = d - b;
    const t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v), 0, 1);
    best = Math.min(best, Math.hypot(x - a - t * u, z - b - t * v));
  }
  return best;
};
// Metres from the edge of the nearer pavement, negative on it.
const verge = (x, z) => Math.min(away(x, z, morning) - 3.25, away(x, z, orchard) - 3.3);
// Metres inland from the crown of the bank. The headland past it runs on to the south-east.
const inland = (x, z) => x < 153 ? -offshore(line, x, z).out : ((x - 154) * 30 - (z - 195) * 69) / 75.2;

// Ground, whatever stands on it, and the tops of the boulders, on a 10 cm grid.
const cell = 0.1, left = 62, top = 84, cols = 1800, rows = 1500;
const ground = new Float32Array(cols * rows).fill(-Infinity), stone = new Float32Array(cols * rows).fill(-Infinity), solid = new Uint8Array(cols * rows);
const spot = (x, z) => x < left || z < top || x >= left + cols * cell || z >= top + rows * cell ? -1 : Math.floor((z - top) / cell) * cols + Math.floor((x - left) / cell);
function samples(position, order, matrix, visit) {
  const [a, b, c, e, f] = Array.from({ length: 5 }, () => new T.Vector3());
  for (let i = 0; i < order.length; i += 3) {
    [a, b, c].forEach((p, j) => p.fromArray(position, order[i + j] * 3).applyMatrix4(matrix));
    if (Math.max(a.x, b.x, c.x) < left || Math.min(a.x, b.x, c.x) > left + cols * cell || Math.max(a.z, b.z, c.z) < top || Math.min(a.z, b.z, c.z) > top + rows * cell) continue;
    e.subVectors(b, a); f.subVectors(c, a);
    const n = Math.max(1, Math.ceil(e.length() / 0.08)), m = Math.max(1, Math.ceil(f.length() / 0.08));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= m * (1 - u / n); v++) {
      const q = spot(a.x + (e.x * u) / n + (f.x * v) / m, a.z + (e.z * u) / n + (f.z * v) / m);
      if (q >= 0) visit(q, a.y + (e.y * u) / n + (f.y * v) / m);
    }
  }
}
const slope = (x) => 3 + Math.max(0, x - 144) * 0.27;
const still = new T.Matrix4(), xOf = (q) => left + ((q % cols) + 0.5) * cell;
for (const node of nodes) if (/meadow|asphalt|gravel|village roads/i.test(node.getName())) {
  const g = geometry(node);
  samples(g.attributes.position.array, g.index.array, still, (q, y) => {
    const base = slope(xOf(q));
    if (y > base - 0.4 && y < base + 2) ground[q] = Math.max(ground[q], y);
  });
}
for (const node of nodes) if (!/meadow|asphalt|gravel|village roads|rock|ridges/i.test(node.getName())) {
  const g = geometry(node);
  samples(g.attributes.position.array, g.index.array, still, (q, y) => { if (y > ground[q] + 0.12 && y < ground[q] + 3.2) solid[q] = 1; });
}
for (const node of bank.getRoot().listNodes().filter((n) => /^boulder\d$/.test(n.getName()))) {
  const [p] = node.getMesh().listPrimitives(), poses = node.getExtension('EXT_mesh_gpu_instancing');
  const position = new Float32Array(p.getAttribute('POSITION').getCount() * 3), v = [];
  for (let i = 0; i < position.length / 3; i++) position.set(p.getAttribute('POSITION').getElement(i, v), i * 3);
  const [P, Q, S] = ['TRANSLATION', 'ROTATION', 'SCALE'].map((k) => poses.getAttribute(k));
  for (let i = 0; i < P.getCount(); i++) {
    const m = new T.Matrix4().compose(new T.Vector3(...P.getElement(i, [])), new T.Quaternion(...Q.getElement(i, [])), new T.Vector3(...S.getElement(i, [])));
    samples(position, p.getIndices().getArray(), m, (q, y) => { stone[q] = Math.max(stone[q], y); });
  }
}
const high = (x, z) => { const q = spot(x, z); return q < 0 ? -Infinity : Math.max(ground[q], stone[q]); };
const land = (x, z) => { const q = spot(x, z); return q < 0 || ground[q] === -Infinity ? slope(x) : ground[q]; };
function free(x, z, r) {
  for (let u = -r; u <= r + 1e-6; u += Math.max(0.1, r / 3)) for (let v = -r; v <= r + 1e-6; v += Math.max(0.1, r / 3)) {
    const q = spot(x + u, z + v);
    if (q >= 0 && solid[q]) return false;
  }
  return !cars.some(([a, b]) => Math.hypot(x - a, z - b) < 2.7 + r);
}

// Smooth noise in two dimensions, from 0 to 1.
const hash = (i, j, n) => { const v = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x, z, size, n) => {
  const u = x / size, v = z / size, i = Math.floor(u), j = Math.floor(v), s = smoothstep(u - i, 0, 1), t = smoothstep(v - j, 0, 1);
  return lerp(lerp(hash(i, j, n), hash(i + 1, j, n), s), lerp(hash(i, j + 1, n), hash(i + 1, j + 1, n), s), t);
};
const treeCells = new Map();
for (const t of trees) {
  const key = Math.floor(t[1] / 6) + ',' + Math.floor(t[3] / 6);
  treeCells.set(key, [...(treeCells.get(key) ?? []), t]);
}
function trunk(x, z) {
  let best = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
    for (const [, a, , b] of treeCells.get(Math.floor(x / 6) + i + ',' + (Math.floor(z / 6) + j)) ?? []) best = Math.min(best, Math.hypot(x - a, z - b));
  return best;
}
// The stretch: west to the post office, up the hill until the trees hide the ground.
const within = (x, z) => smoothstep(x, 66, 74) * (1 - smoothstep(x, 214, 232)) * smoothstep(z, 90, 104) * (x < 100 ? smoothstep(inland(x, z), 9, 7) || (inland(x, z) < 8 ? 1 : 0) : 1);
const wooded = (x, z) => smoothstep(x + 7 * (noise(x, z, 7, 1) - 0.5), 139, 147);

// What covers the ground at a point: litter, turf and grit, each from 0 to 1.
function cover(x, z) {
  const shore = inland(x, z), edge = verge(x, z), stand = within(x, z);
  if (stand <= 0 || shore < -0.35) return [0, 0, 0, 0];
  const broad = noise(x, z, 5.5, 2), fine = noise(x, z, 1.5, 3), rag = 0.65 * broad + 0.35 * fine, hill = smoothstep(x, 143.2, 144.6);
  const forest = wooded(x, z), under = 1 - smoothstep(trunk(x, z) + 1.6 * (rag - 0.5), 1.1, 3.4);
  // Leaves drift onto the pavement and thin out within a stride.
  const drift = smoothstep(edge + 0.95 * (rag - 0.4), -0.28, 0.75);
  const litter = Math.max(hill, forest, under) * drift * (0.35 + 0.65 * smoothstep(shore, -0.3, 0.6));
  const sunny = Math.max(1 - smoothstep(edge, 1.6, 4.2 + 2 * broad), 1 - smoothstep(shore, 2, 5));
  const turf = smoothstep(edge + 0.6 * (fine - 0.5), 0.35, 1.1) * clamp(hill * (0.72 * sunny + 0.9 * smoothstep(broad, 0.56, 0.78) * (1 - 0.6 * under)), 0, 1) * smoothstep(shore, 0.2, 1);
  const grit = smoothstep(edge + 0.8 * (rag - 0.45), -0.75, -0.12) * (1 - smoothstep(edge + 1.1 * (rag - 0.5), 0.3, 1.35)) * smoothstep(x, 98, 108) * smoothstep(shore, 0.3, 1);
  // Where blades of grass can stand. The turf on the level ground is the model's own.
  const growth = smoothstep(edge + 0.5 * (fine - 0.5), 0.3, 0.9) * smoothstep(shore, 0.1, 0.5) * Math.max(turf, (1 - forest) * (1 - 0.8 * under)) * (free(x, z, 0.35) ? 1 : 0);
  return [litter * stand, turf * stand, grit * stand, growth * stand];
}
// A thin skin over the model's own ground. Three pictures share it and fade at each vertex.
const lay = { position: [], color: [], index: [] };
function skin(pitch, x0, z0, x1, z1, wanted) {
  const ids = new Map();
  const vertex = (i, j) => {
    const key = i + ',' + j;
    if (!ids.has(key)) {
      const x = x0 + i * pitch, z = z0 + j * pitch;
      // Lie on the highest surface close by, so a raised edge of pavement never cuts through.
      let y = land(x, z);
      if (pitch < 1) for (const u of [-0.35, 0, 0.35]) for (const v of [-0.35, 0, 0.35]) y = Math.max(y, Math.min(land(x + u, z + v) - (slope(x + u) - slope(x)), land(x, z) + 0.12));
      ids.set(key, lay.position.length / 3);
      lay.position.push(x, y + 0.018, z);
      const c = cover(x, z);
      lay.color.push(...c.map((v) => Math.round(v * 255)));
    }
    return ids.get(key);
  };
  for (let i = 0; i < Math.round((x1 - x0) / pitch); i++) for (let j = 0; j < Math.round((z1 - z0) / pitch); j++) {
    const x = x0 + (i + 0.5) * pitch, z = z0 + (j + 0.5) * pitch;
    if (!wanted(x, z)) continue;
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]];
    if (!corners.some(([u, v]) => cover(x0 + (i + u) * pitch, z0 + (j + v) * pitch).some((c) => c > 0.01))) continue;
    const [a, b, c, d] = corners.map(([u, v]) => vertex(i + u, j + v));
    lay.index.push(a, c, b, b, c, d);
  }
}
const close = (x, z) => x < 168 && z > 111 && (verge(x, z) < 6 || inland(x, z) < 7 || x < 146);
skin(0.75, 66, 111, 168, 213, close);
// Elsewhere the hill is one plane. Whole coarse squares meet the fine ones without a gap.
skin(3, 144, 90, 234, 213, (x, z) => {
  for (let u = -1.125; u <= 1.2; u += 0.75) for (let v = -1.125; v <= 1.2; v += 0.75) if (close(x + u, z + v)) return x + 1.5 > 168 || z - 1.5 < 111 ? !(x < 168 && z > 111) : false;
  return true;
});
skin(0.75, 144, 111, 168, 213, (x, z) => {
  if (close(x, z)) return false;
  const a = 144 + (Math.floor((x - 144) / 3) + 0.5) * 3, b = 90 + (Math.floor((z - 90) / 3) + 0.5) * 3;
  for (let u = -1.125; u <= 1.2; u += 0.75) for (let v = -1.125; v <= 1.2; v += 0.75) if (close(a + u, b + v)) return true;
  return false;
});

// Placements

const placed = Object.fromEntries(Object.keys(parts).map((k) => [k, []]));
const up = new T.Vector3(0, 1, 0);
const spin = (a) => new T.Quaternion().setFromAxisAngle(up, a);
// Rest a length of wood on two points, one either side of its middle.
function rest(x, z, yaw, long, r) {
  const c = Math.cos(yaw), s = -Math.sin(yaw), n = Math.max(6, Math.round(long / 0.16)), tops = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n - 0.5) * long;
    let h = -Infinity;
    for (const o of [-r, 0, r]) h = Math.max(h, high(x + c * t - s * o, z + s * t + c * o));
    if (h === -Infinity) return;
    tops.push([t, h]);
  }
  let best;
  for (const [t, h] of tops) if (t < 0) for (const [u, k] of tops) if (u > 0) {
    const b = (k - h) / (u - t), a = h - b * t;
    if ((!best || a > best.a) && tops.every(([w, l]) => a + b * w >= l - 0.03)) best = { a, b };
  }
  if (!best) return;
  best.gap = tops.reduce((sum, [t, h]) => sum + best.a + best.b * t - h, 0) / tops.length;
  return best;
}
const logs = [];
function lie(kind, x, z, yaw, long, thick, sink, most) {
  const box = boxes[kind], length = (box.max.x - box.min.x) * long, r = ((box.max.y - box.min.y) / 2) * thick;
  const bed = rest(x, z, yaw, length * 0.92, r * 0.6);
  if (!bed || bed.gap > most || Math.abs(bed.b) > 0.55) return;
  return { gap: bed.gap, put() {
    const q = spin(yaw).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.atan(bed.b)));
    placed[kind].push([[x, bed.a - box.foot * thick - sink * r, z], q.toArray(), [long, thick, thick]]);
    logs.push([x, z, length / 2, yaw]);
  } };
}
const clearOfLogs = (x, z, r) => logs.every(([a, b, h, yaw]) => {
  const u = (x - a) * Math.cos(yaw) - (z - b) * Math.sin(yaw), v = (x - a) * Math.sin(yaw) + (z - b) * Math.cos(yaw);
  return Math.abs(u) > h + r || Math.abs(v) > 0.3 + r;
});
// Winter storms leave logs along the top of the bank and wedge a few lower down.
for (let s = 70; s < 151; s += between(3.1, 5.6)) {
  let best;
  const low = random() < 0.36, kind = random() < 0.6 ? 'drift' : 'log';
  for (let i = 0; i < 260; i++) {
    const x = s + between(-2, 2), base = line.find(([[a], [c]]) => x >= Math.min(a, c) && x < Math.max(a, c) && a > 60);
    if (!base) continue;
    const [[a, , b], [c, , d]] = base, out = low ? between(1.1, 2.3) : between(-0.1, 1.1), heading = Math.atan2(d - b, c - a);
    const z = b + ((d - b) * (x - a)) / (c - a) + out / Math.cos(heading);
    const yaw = -heading + between(-0.3, 0.3) + (random() < 0.5 ? Math.PI : 0);
    if (!clearOfLogs(x, z, 1.1)) continue;
    const thick = between(0.8, 1.5) * (kind === 'log' ? 1.35 : 0.85), long = between(0.8, 1.6);
    const choice = lie(kind, x, z, yaw, long, thick, 0.22, 0.42);
    if (choice && (!best || choice.gap < best.gap)) best = choice;
  }
  best?.put();
}
const scatter = (tries, box, visit) => { for (let i = 0; i < tries; i++) visit(between(box[0], box[2]), between(box[1], box[3])); };
const hillside = [128, 98, 206, 206], whole = [68, 104, 206, 206];
// Windfall in the forest. It lies across the slope and stays off the road.
const fallen = logs.length;
scatter(900, hillside, (x, z) => {
  if (logs.length >= fallen + 15) return;
  const long = between(1.4, 2.7), reach = 1.5 * long;
  const yaw = -Math.PI / 2 + between(-0.7, 0.7), thick = between(1.5, 2.6);
  for (const t of [-reach, -reach / 2, 0, reach / 2, reach]) {
    const u = x + Math.cos(yaw) * t, v = z - Math.sin(yaw) * t;
    if (verge(u, v) < 1.4 || inland(u, v) < 1.5 || wooded(u, v) < 0.6 || !free(u, v, 0.4) || trunk(u, v) < 0.7) return;
  }
  if (logs.slice(fallen).some(([a, b]) => Math.hypot(a - x, b - z) < 8)) return;
  lie('log', x, z, yaw, long, thick, 0.34, 0.3)?.put();
});
scatter(1500, hillside, (x, z) => {
  if (placed.stump.length >= 13 || verge(x, z) < 1.7 || inland(x, z) < 2 || wooded(x, z) < 0.5 || trunk(x, z) < 1.8 || !free(x, z, 1) || !clearOfLogs(x, z, 0.9)) return;
  if (placed.stump.some(([[a, , b]]) => Math.hypot(a - x, b - z) < 7)) return;
  const s = between(0.75, 1.45);
  placed.stump.push([[x, land(x, z) - 0.05 * s, z], spin(random() * 6.283).toArray(), [s, s * between(0.9, 1.7), s]]);
});
scatter(5200, whole, (x, z) => {
  const forest = wooded(x, z), edge = verge(x, z), shore = inland(x, z), near = trunk(x, z);
  if (random() > 0.05 + 0.3 * forest + (near < 3 ? 0.25 : 0) || edge < 0.3 || shore < 0.3 || within(x, z) < 0.5 || !free(x, z, 0.25)) return;
  const kind = 'branch' + 'ab'[Math.floor(random() * 2)], s = between(0.6, 1.35), box = boxes[kind], yaw = random() * 6.283;
  placed[kind].push([[x, land(x, z) - box.min.y * s * 0.45, z], spin(yaw).multiply(new T.Quaternion().setFromEuler(new T.Euler(Math.asin(Math.min(0.26, x > 144 ? 0.26 : 0)) * Math.sin(yaw), 0, 0))).toArray(), [s, s, s]]);
});
scatter(1500, whole, (x, z) => {
  const forest = wooded(x, z), edge = verge(x, z), shore = inland(x, z), broad = noise(x, z, 6, 7);
  if (random() > 0.03 + 0.2 * forest * smoothstep(broad, 0.42, 0.7) || edge < 0.75 || shore < 0.8 || within(x, z) < 0.5 || !free(x, z, 0.6) || !clearOfLogs(x, z, 0.4) || trunk(x, z) < 0.8) return;
  const kind = 'rock' + [9, 11][Math.floor(random() * 2)], s = between(0.22, 0.85) ** 1.2;
  placed[kind].push([[x, land(x, z) - 0.16 * s, z], spin(random() * 6.283).toArray(), [s, s * between(0.75, 1.05), s]]);
});
for (const [kind, x, y, z, tall] of trees) {
  if (kind === 'arbutus' || kind === 'douglas' || tall < 6 || within(x, z) < 0.4 || x > 196 || verge(x, z) < 0.2 || inland(x, z) < 0) continue;
  const r = clamp(tall * (kind === 'maple' ? 0.02 : 0.0125), 0.11, 0.4);
  placed.buttress.push([[x, land(x, z), z], spin(random() * 6.283).toArray(), [r, Math.min(4.6, tall * 0.24), r]]);
}
// Salal holds the crown of the bank and the lit edges of the wood.
const hedge = (x, z) => {
  const forest = wooded(x, z), edge = verge(x, z), shore = inland(x, z), patch = noise(x, z, 6.5, 11) * 0.7 + noise(x, z, 2.2, 12) * 0.3 + (x > 95 ? 0.05 : -0.06);
  if (shore < 0.15 || edge < 1 || within(x, z) < 0.5 || !free(x, z, 0.45) || !clearOfLogs(x, z, 0.15)) return;
  const crest = 1 - smoothstep(shore, 0.8, 2.6), rim = forest * (1 - smoothstep(edge, 2.5, 7));
  // Past the end of each road there is only the wood.
  const end = smoothstep(x, 188, 196) * (z > 180 ? 1 : 0);
  const chance = 0.95 * crest * smoothstep(patch, 0.36, 0.5) + smoothstep(patch, 0.45, 0.62) * ( 0.55 * rim + 0.42 * forest) + 0.5 * end * (away(x, z, [[195, 190], [203, 194]]) < 6 ? 1 : 0);
  if (random() > chance) return;
  const h = between(0.5, 1.15) * (0.75 + 0.5 * patch) * (forest > 0.5 ? 1.1 : 0.85), w = h * between(1.15, 1.6);
  if (placed.salal.some(([[a, , b]]) => Math.hypot(a - x, b - z) < 0.42)) return;
  placed.salal.push([[x, land(x, z) - 0.04, z], spin(random() * 6.283).toArray(), [w, h, w]]);
};
scatter(16000, whole, hedge);
// The crown is a narrow strip, so walk along it as well.
line.forEach(([[a, , b], [c, , d]]) => {
  const long = Math.hypot(c - a, d - b);
  if (a > 60) for (let s = 0; s < long; s += 0.11) {
    const back = between(0.2, 2.1) * between(0.5, 1);
    hedge(a + ((c - a) * s + (d - b) * back) / long, b + ((d - b) * s - (c - a) * back) / long);
  }
});
scatter(9000, hillside, (x, z) => {
  const forest = wooded(x, z), edge = verge(x, z), shore = inland(x, z), patch = noise(x, z, 4, 21) * 0.65 + noise(x, z, 1.6, 22) * 0.35;
  if (random() > forest * smoothstep(patch, 0.44, 0.66) || edge < 0.7 || shore < 1 || !free(x, z, 0.1)) return;
  const s = between(4.2, 7);
  placed.sorrel.push([[x, land(x, z) - 0.01, z], spin(random() * 6.283).toArray(), [s, s, s]]);
});
// Sword ferns and seedlings use shapes the map already has.
placed.fern = [];
placed.sapling = [];
scatter(9500, whole, (x, z) => {
  const forest = wooded(x, z), edge = verge(x, z), shore = inland(x, z), patch = noise(x, z, 5, 31) * 0.6 + noise(x, z, 2, 32) * 0.4, near = trunk(x, z);
  if (random() > (0.25 * forest + 0.75 * forest * smoothstep(patch, 0.38, 0.55) + (near < 2.2 ? 0.16 : 0)) || edge < 0.85 || shore < 0.8 || within(x, z) < 0.5 || near < 0.45 || !free(x, z, 0.5) || !clearOfLogs(x, z, 0)) return;
  if (placed.fern.some(([[a, , b]]) => Math.hypot(a - x, b - z) < 0.7)) return;
  const s = between(0.65, 1.3) * (0.8 + 0.45 * patch);
  placed.fern.push([[x, land(x, z) - 0.02, z], spin(random() * 6.283).toArray(), [s, s * between(0.8, 1.05), s]]);
});
scatter(2600, hillside, (x, z) => {
  if (placed.sapling.length >= 130 || random() > wooded(x, z) || verge(x, z) < 2 || inland(x, z) < 2 || trunk(x, z) < 1.4 || !free(x, z, 0.6) || !clearOfLogs(x, z, 0.4)) return;
  if (placed.sapling.some(([[a, , b]]) => Math.hypot(a - x, b - z) < 2)) return;
  const h = between(0.7, 3.4), w = h * between(0.5, 0.68);
  placed.sapling.push([[x, land(x, z) + h * 0.47, z], spin(random() * 6.283).toArray(), [w, h, w]]);
});
// Rockweed grips the stones the tide covers twice a day, thickest low down.
scatter(60000, [66, 138, 152, 200], (x, z) => {
  const { out, heading } = offshore(line, x, z), q = spot(x, z);
  if (out < 0.8 || out > 5.4 || q < 0) return;
  const y = stone[q];
  if (y === -Infinity || y < -2.2 || y > 0.5 || random() > 1 - smoothstep(y + 0.8 * (noise(x, z, 1.7, 41) - 0.5), -0.4, 0.5)) return;
  if (placed.weed.some(([[a, , b]]) => Math.hypot(a - x, b - z) < 0.24)) return;
  const s = between(0.42, 0.8);
  const tip = new T.Quaternion().setFromAxisAngle(new T.Vector3(Math.cos(heading), 0, Math.sin(heading)), between(0.2, 0.7));
  placed.weed.push([[x, y - 0.015, z], tip.multiply(spin(random() * 6.283)).toArray(), [s, s, s]]);
});

// File

const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTTextureWebP).setRequired(true);
const instancing = doc.createExtension(EXTMeshGPUInstancing).setRequired(true);
const accessor = (type, array, normalized = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array).setNormalized(normalized);
const texture = (name, image) => doc.createTexture(name).setImage(image).setMimeType('image/webp');
const materials = {
  solid: doc.createMaterial('solid').setMetallicFactor(0).setRoughnessFactor(0.92).setBaseColorTexture(texture('solid', colour)).setNormalTexture(texture('relief', relief)),
  leaves: doc.createMaterial('leaves').setMetallicFactor(0).setAlphaMode('MASK').setDoubleSided(true).setBaseColorTexture(texture('leaves', leaves)),
};
const round = (v) => Math.round(v * 256) / 256;
const repeat = (node, poses) => node.setExtension('EXT_mesh_gpu_instancing', instancing.createInstancedMesh()
  .setAttribute('TRANSLATION', accessor('VEC3', new Float32Array(poses.flatMap(([p]) => p.map(round)))))
  .setAttribute('ROTATION', accessor('VEC4', new Int16Array(poses.flatMap(([, q]) => q.map((v) => Math.round(v * 32767)))), true))
  .setAttribute('SCALE', accessor('VEC3', new Float32Array(poses.flatMap(([, , s]) => s.map(round))))));
const fine = (v) => Math.fround(Math.round(v * 2048) / 2048);
for (const [label, steps] of Object.entries(parts)) {
  const leafy = /salal|weed|sorrel/.test(label);
  steps.forEach((shape, far) => {
    const p = doc.createPrimitive().setMaterial(leafy ? materials.leaves : materials.solid).setIndices(accessor('SCALAR', new Uint16Array(shape.index)))
      .setAttribute('POSITION', accessor('VEC3', Float32Array.from(shape.position, fine)))
      .setAttribute('NORMAL', accessor('VEC3', Int8Array.from(shape.normal, (v) => Math.round(v * 127)), true))
      .setAttribute('TEXCOORD_0', accessor('VEC2', Uint16Array.from(shape.uv, (v) => Math.round(clamp(v, 0, 1) * 65535)), true));
    if (leafy) p.setAttribute('COLOR_0', accessor('VEC3', Float32Array.from(shape.color ?? { length: shape.position.length }, (v) => fine(v ?? 1))));
    const node = doc.createNode(far ? `${label}_${far}` : label).setMesh(doc.createMesh(label).addPrimitive(p));
    if (!far) repeat(node, placed[label]);
    scene.addChild(node);
  });
}
const mark = doc.createMesh('mark').addPrimitive(doc.createPrimitive().setIndices(accessor('SCALAR', new Uint16Array([0, 0, 0]))).setAttribute('POSITION', accessor('VEC3', new Float32Array(3))));
for (const kind of ['fern', 'sapling']) scene.addChild(repeat(doc.createNode(kind).setMesh(mark), placed[kind]));
scene.addChild(doc.createNode('lay').setMesh(doc.createMesh('lay').addPrimitive(doc.createPrimitive()
  .setIndices(accessor('SCALAR', lay.position.length / 3 > 65535 ? new Uint32Array(lay.index) : new Uint16Array(lay.index)))
  .setAttribute('POSITION', accessor('VEC3', Float32Array.from(lay.position, round)))
  .setAttribute('COLOR_0', accessor('VEC4', new Uint8Array(lay.color), true)))));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(here('./morningside.glb'), doc);
console.log('placed', Object.entries(placed).map(([k, rows]) => k + ' ' + rows.length).join(', '));
console.log('triangles', Object.entries(parts).map(([k, v]) => k + ' ' + v.map((s) => s.index.length / 3).join('/')).join(', '), 'ground', lay.index.length / 3);
console.log('pictures', colour.length, relief.length, leaves.length, 'file', readFileSync(here('./morningside.glb')).length);
