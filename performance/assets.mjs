import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';

// Snapshot the exact files the browser will receive. Never follow a link out of dist.
export function snapshot(dir) {
  const files = new Map();
  const hash = createHash('sha256');
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    if (!entry.isFile()) throw Error('Unexpected build entry: ' + entry.name);
    const path = join(entry.parentPath, entry.name);
    const key = '/' + relative(dir, path).split(sep).join('/');
    files.set(key, readFileSync(path));
  }
  if (!files.has('/index.html')) throw Error('Missing built map');
  for (const key of [...files.keys()].sort()) {
    const bytes = files.get(key);
    hash.update(JSON.stringify([key, bytes.length])).update(bytes);
  }
  return { files, digest: hash.digest('hex') };
}

export function model(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 ||
      bytes.readUInt32LE(8) !== bytes.length || bytes.toString('ascii', 16, 20) !== 'JSON')
    throw Error('Invalid GLB header');
  const end = 20 + bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, end));
  const primitives = gltf.meshes.flatMap(mesh => mesh.primitives);
  let triangles = 0;
  for (const p of primitives) {
    const count = gltf.accessors[p.indices ?? p.attributes.POSITION].count;
    if ((p.mode ?? 4) !== 4 || !Number.isSafeInteger(count) || count <= 0 || count % 3)
      throw Error('Expected triangle list');
    triangles += count / 3;
  }
  const images = (gltf.images ?? []).map(image => {
    const view = gltf.bufferViews[image.bufferView];
    if (image.uri || view.buffer !== 0) throw Error('Expected embedded image');
    const start = end + 8 + (view.byteOffset ?? 0);
    return bytes.subarray(start, start + view.byteLength);
  });
  return { triangles, primitives: primitives.length, images };
}

export async function inventory({ files }) {
  const total = { bytes: 0, jsGzip: 0, entryGzip: 0, triangles: 0, primitives: 0, pixels: 0 };
  const assets = {};
  const html = files.get('/index.html').toString();
  const entry = new Set(['/index.html']);
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const path = tag.match(/(?:src|href)="(\/[^"]+)"/)?.[1];
    if (path && /\.(js|css)$/.test(path)) entry.add(path);
  }
  if (![...entry].some(path => path.endsWith('.js'))) throw Error('Missing entry script');
  for (const path of entry) total.entryGzip += gzipSync(files.get(path)).length;
  for (const [path, bytes] of files) {
    try {
      total.bytes += bytes.length;
      if (path.endsWith('.js')) total.jsGzip += gzipSync(bytes).length;
      const asset = assets[path] = { bytes: bytes.length };
      let images = /\.(webp|png|jpe?g|avif)$/i.test(path) ? [bytes] : [];
      if (path.endsWith('.glb')) {
        const mesh = model(bytes);
        total.triangles += asset.triangles = mesh.triangles;
        total.primitives += asset.primitives = mesh.primitives;
        images = mesh.images;
      }
      for (const image of images) {
        const { width, height } = await sharp(image).metadata();
        asset.maxSide = Math.max(asset.maxSide ?? 0, width, height);
        asset.pixels = (asset.pixels ?? 0) + width * height;
        total.pixels += width * height;
      }
    } catch (error) {
      throw Error(path + ': ' + error.message);
    }
  }
  return { total, assets };
}
