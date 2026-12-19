import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { encodeTerrainDelta } from './codec.ts';

const grid = fileURLToPath(new URL('../terrain.bin', import.meta.url));
const source = fileURLToPath(new URL('./source.ts', import.meta.url));

export function compressedTerrainPlugin() {
  return {
    name: 'saltspring-compressed-terrain',
    apply: 'build',
    load(id) {
      if (id !== source) return;
      this.addWatchFile(grid);
      const delta = encodeTerrainDelta(Uint8Array.from(readFileSync(grid)).buffer);
      const ref = this.emitFile({ type: 'asset', name: 'terrain.bin', source: gzipSync(delta, { level: 9 }) });
      return `export const terrainUrl = import.meta.ROLLUP_FILE_URL_${ref};
              export const terrainCompressed = true;`;
    },
  };
}
