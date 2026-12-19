import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';

// Run from a clean checkout. Check actual contents as well as file names.
const files = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter(Boolean);
const approved = JSON.parse(readFileSync('map-assets.json', 'utf8'));
const digest = data => createHash('sha256').update(data).digest('hex');
async function image(bytes, file) {
  const meta = await sharp(bytes).metadata();
  assert.ok(!meta.exif && !meta.xmp && !meta.iptc, 'Remove embedded metadata from ' + file);
}
for (const file of files) {
  const data = readFileSync(file);
  if (!Object.hasOwn(approved, file)) {
    assert.ok(!file.startsWith('public/') &&
      /(?:\.(?:ts|mjs|md|html|css|json|txt|yml|py)|\/LICENSE|^LICENSE|^\.github\/CODEOWNERS|^\.nvmrc|^\.gitignore)$/.test(file) &&
      !data.includes(0), 'Review before including ' + file);
    continue;
  }
  assert.equal(digest(data), approved[file], 'Review the contents and rights for ' + file);
  if (/\.(?:webp|jpg|png)$/.test(file)) await image(data, file);
  if (file.endsWith('.glb')) {
    const n = data.readUInt32LE(12);
    const json = JSON.parse(data.toString('utf8', 20, 20 + n));
    for (const texture of json.images ?? []) {
      assert.ok(!texture.uri, file);
      const {byteOffset = 0, byteLength} = json.bufferViews[texture.bufferView];
      const start = 28 + n + byteOffset;
      await image(data.subarray(start, start + byteLength), file);
    }
  }
}
for (const file of Object.keys(approved)) assert.ok(files.includes(file), 'Obsolete asset entry ' + file);
console.log('Verified', Object.keys(approved).length, 'map files.');
