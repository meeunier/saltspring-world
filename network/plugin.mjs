import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function offlineMap() {
  return {
    name: 'salt-spring-offline-map',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const entry = Object.values(bundle).find(
        (chunk) => chunk.type === 'chunk' && chunk.name === 'main' && chunk.isEntry,
      );
      if (!entry || !dir) throw Error('Missing map entry');
      const paths = Object.keys(bundle)
        .filter((file) => file.startsWith('assets/'))
        .map((path) => '/' + path);
      paths.push('/fulford.glb', '/island.svg');
      const source = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
      const logic =
        source('transfer.mjs').replace('export async function', 'async function') +
        '\n' +
        source('worker.mjs');
      // Even hosts with weak or missing ETags can resume immutable assets.
      // Verify the joined bytes against the model that shipped with this page.
      const digests = {};
      for (const url of paths.filter((path) => path.endsWith('.glb'))) {
        digests[url] = createHash('sha256')
          .update(readFileSync(resolve(dir, url.slice(1))))
          .digest('hex');
      }
      const revision = createHash('sha256')
        .update(readFileSync(resolve(dir, 'index.html')))
        .update(readFileSync(resolve(dir, 'island.svg')))
        .update(JSON.stringify(paths.sort()))
        .update(JSON.stringify(digests))
        .update(logic)
        .digest('hex')
        .slice(0, 20);
      const config = { revision, paths, digests, entry: '/' + entry.fileName };
      writeFileSync(
        resolve(dir, 'world-worker.js'),
        'const {revision,paths,digests,entry}=' + JSON.stringify(config) + ';\n' + logic,
      );
    },
  };
}
