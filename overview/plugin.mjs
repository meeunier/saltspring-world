import { harbourField, islandField } from '../lighting/fields.mjs';
import { elevation } from '../elevation.ts';
import { decodeGrid } from '../terrain/grid.ts';
import { skyline } from './relief.mjs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { compileFunction } from 'node:vm';
import sharp from 'sharp';
import { isOverview } from './codec.ts';
import { rolldown } from 'rolldown';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(name, import.meta.url));

// Isolate the scenery generator and its random seed from the Vite process.
// Only the detailed renderer loads the GLBs. Baking uses their berth records.
async function generateOverview(compact) {
  const build = await rolldown({
    input: file('./bake.mjs'),
    platform: 'node',
    transform: { define: { 'import.meta.url': JSON.stringify(import.meta.url) } },
    plugins: [
      {
        name: 'overview-input',
        resolveId(id) {
          if (id.endsWith('.glb?inline')) return '\0unused';
        },
        load(id) {
          if (id === '\0unused') return "export default ''";
        },
      },
    ],
  });
  try {
    const { output } = await build.generate({ format: 'cjs', codeSplitting: false });
    const code = output[0].code;
    const module = { exports: {} };
    compileFunction(code, ['module', 'exports', 'Path2D', 'document'])(module, module.exports, Path2D, {
      createElement: () => createCanvas(1, 1),
    });
    const { bake } = module.exports;
    return await bake(
      Uint8Array.from(readFileSync(file('../terrain.bin'))).buffer,
      {
        ...JSON.parse(readFileSync(file('../ganges-osm.json'))),
        survey: JSON.parse(readFileSync(file('../ganges-survey.json'))),
        stalls: JSON.parse(readFileSync(file('../ganges-parking.json'))),
      },
      compact,
    );
  } finally {
    await build.close();
  }
}

export async function packOverview(compact = false) {
  const { parts, paint } = await generateOverview(compact);
  const map = await sharp(paint)
    .flatten({ background: '#78934d' })
    .resize(compact ? 512 : 1024)
    .webp({ quality: compact ? 41 : 55 })
    .toBuffer();
  const data = parts.map((values) => {
    if (values.some((value) => !Number.isInteger(value) || value < -32768 || value > 32767))
      throw Error('Harbour mesh exceeds signed 16-bit range');
    return Buffer.from(Int16Array.from(values).buffer);
  });
  return gzipSync(
    Buffer.concat([Buffer.from(Uint32Array.from(data.map((a) => a.length)).buffer), ...data, map]),
    { level: 9 },
  );
}

export async function bakeLight() {
  // The opening view thins the forest. Bake shadows from the full tree set.
  const { lighting } = await generateOverview(false);
  const grid = decodeGrid(Uint8Array.from(gunzipSync(readFileSync(file('../island/relief.bin')))).buffer);
  const sample = elevation(grid.axis, grid.heights);
  const field = islandField((x, z) =>
    x < grid.axis[0] || z < grid.axis[0] || x > grid.axis.at(-1) || z > grid.axis.at(-1) ? -15 : sample(x, z),
  );
  const raw = { width: 1024, height: 1024 };
  const harbour = harbourField(lighting);
  // WebP encoders may discard colour behind transparent pixels.
  for (let i = 3; i < harbour.length; i += 4) harbour[i] = 255 - Math.round(harbour[i] * 0.8);
  return Promise.all([
    sharp(harbour, { raw: { ...raw, channels: 4 } })
      .webp({ quality: 87, alphaQuality: 85, effort: 3 })
      .toBuffer(),
    sharp(field, { raw: { ...raw, channels: 3 } })
      .webp({ quality: 87, alphaQuality: 85, effort: 3 })
      .toBuffer(),
  ]);
}

export function overviewPlugin() {
  const lights = file('../lighting/source.ts');
  const source = file('./source.ts');
  return {
    name: 'saltspring-aerial-mesh',
    apply: 'build',
    async load(id) {
      if (id !== source && id !== lights) return;
      this.addWatchFile(file('../ganges-osm.json'));
      this.addWatchFile(file('../ganges-survey.json'));
      this.addWatchFile(file('../ganges-parking.json'));
      this.addWatchFile(file('../terrain.bin'));
      this.addWatchFile(file('../island/relief.bin'));
      if (id === lights) {
        const [harbour, island] = await bakeLight();
        const emit = (name, source) => this.emitFile({ type: 'asset', name, source });
        return `export const localUrl = import.meta.ROLLUP_FILE_URL_${emit('harbour-light.webp', harbour)};
          export const islandUrl = import.meta.ROLLUP_FILE_URL_${emit('island-light.webp', island)};`;
      }
      const ref = this.emitFile({
        type: 'asset',
        name: 'harbour.bin',
        source: await packOverview(true),
      });
      const relief = file('../island/relief.bin');
      const ridge = this.emitFile({
        type: 'asset',
        name: 'skyline.bin',
        source: skyline(readFileSync(relief)),
      });
      return `export const overviewUrl = import.meta.ROLLUP_FILE_URL_${ref};
              export const skylineUrl = import.meta.ROLLUP_FILE_URL_${ridge};`;
    },
    transformIndexHtml(html, { path, bundle }) {
      if (path !== '/index.html' || !bundle) return;
      const asset = Object.values(bundle).find(
        (item) => item.type === 'asset' && item.names.includes('harbour.bin'),
      );
      if (!asset) throw Error('Missing harbour mesh');
      // Deep links skip the aerial mesh. Start the detailed renderer in
      // parallel with the controls instead of waiting for the dynamic import.
      const detail = Object.values(bundle).find(
        (item) => item.type === 'chunk' && item.facadeModuleId === file('../scene.ts'),
      );
      if (!detail) throw Error('Missing detailed scene');
      const full = Object.values(bundle).find(
        (item) => item.type === 'chunk' && item.facadeModuleId === file('./full.ts'),
      );
      if (!full) throw Error('Missing WebGL renderer');
      const renderer = [full.fileName, ...full.imports].map((name) => '/' + name);
      function assetPath(name) {
        const output = Object.values(bundle).find(
          (item) => item.type === 'asset' && item.names.includes(name),
        );
        if (!output) throw Error('Missing ' + name);
        return JSON.stringify('/' + output.fileName);
      }
      const photo = Object.values(bundle).find(
        (item) => item.type === 'chunk' && item.facadeModuleId === file('./photo.ts'),
      );
      if (!photo) throw Error('Missing opening picture');
      const land = Object.values(bundle).find(
        (item) => item.type === 'chunk' && item.facadeModuleId === file('../island/land.ts'),
      );
      if (!land) throw Error('Missing island terrain');
      return [
        ...[land.fileName, ...land.imports.filter((name) => name.includes('normals-'))].map((name) => ({
          tag: 'link',
          attrs: { rel: 'modulepreload', href: '/' + name, crossorigin: '' },
          injectTo: 'head-prepend',
        })),
        {
          tag: 'script',
          injectTo: 'head-prepend',
          children: `
        {
          const aerial = (${isOverview})(location.hash);
          if (aerial) document.documentElement.classList.add('opening-map');
          else for (const href of ${JSON.stringify(renderer)}) {
            const module = document.createElement('link');
            module.rel = 'modulepreload';
            module.crossOrigin = 'anonymous';
            module.href = href;
            document.head.append(module);
          }
          const link = document.createElement('link');
          link.rel = aerial ? 'preload' : 'modulepreload';
          link.href = aerial ? ${JSON.stringify('/' + asset.fileName)} : ${JSON.stringify('/' + detail.fileName)};
          if (aerial) link.as = 'fetch';
          link.crossOrigin = 'anonymous';
          document.head.append(link);
          for (const href of [aerial ? ${assetPath('skyline.bin')} : ${assetPath('relief.bin')}, ${assetPath('fulford-ganges-osm.json')}]) {
            const terrain = document.createElement('link');
            terrain.rel = 'preload';
            terrain.as = 'fetch';
            terrain.crossOrigin = 'anonymous';
            terrain.href = href;
            document.head.append(terrain);
          }
          if (aerial) {
            // Only the small script. It asks for the picture once the controls are here.
            const module = document.createElement('link');
            module.rel = 'modulepreload';
            module.crossOrigin = 'anonymous';
            module.href = ${JSON.stringify('/' + photo.fileName)};
            document.head.append(module);
          }
        }`,
        },
      ];
    },
  };
}
