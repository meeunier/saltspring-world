// Export the same instanced, metre-scale geometry used by the live tour.
import { rolldown } from 'rolldown';
import { writeFile, unlink } from 'node:fs/promises';
import * as T from 'three';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const bundle = await rolldown({ input: 'scene.mjs', platform: 'node', external: /^three/ });
const file = '.scene-static.mjs';
await bundle.write({ file, format: 'es' });
await bundle.close();
// Sign textures and sprigs remain dynamic. Only geometry is needed here.
const pen = new Proxy({}, { get: () => () => pen });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
try {
  const { build } = await import('./' + file);
  const scene = new T.Scene();
  build(scene);
  scene.updateMatrixWorld(true);
  const groups = {};
  for (const root of scene.children) {
    if (['Barn lawn', 'Scooter parking', 'Upper Ganges Road parking'].includes(root.name)) continue;
    const boxes = [];
    for (const mesh of root.children) {
      if (!mesh.isInstancedMesh || !mesh.geometry.userData.structure) continue;
      for (let i = 0; i < mesh.count; i++) {
        const m = new T.Matrix4(),
          c = new T.Color();
        mesh.getMatrixAt(i, m);
        mesh.getColorAt(i, c);
        boxes.push([m.premultiply(mesh.matrixWorld).toArray(), c.getHexString()]);
      }
    }
    if (boxes.length) groups[root.name] = boxes;
  }
  console.log(JSON.stringify(groups));
} finally {
  await unlink(file);
}
