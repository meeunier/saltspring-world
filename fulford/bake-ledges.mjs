import { writeFileSync } from 'node:fs';
import { MeshoptEncoder as encoder, MeshoptSimplifier as simplifier } from 'meshoptimizer';
import { buildBank } from './ledge-field.ts';
await Promise.all([encoder.ready, simplifier.ready]);
const { indices, positions, light } = buildBank();
for (const [name, target] of [
  ['near', 185000],
  ['far', 23500],
]) {
  const [faces, error] = simplifier.simplifyWithAttributes(
    indices,
    positions,
    3,
    light,
    2,
    [0.00065, 0.00032],
    null,
    target * 3,
    0.01,
    ['Prune'],
  );
  const [map, count] = encoder.reorderMesh(faces, true, true);
  // Signed 5 mm coordinates and two baked visibility channels per vertex.
  const vertices = new Int16Array(count * 4);
  const bytes = new Uint8Array(vertices.buffer);
  for (let i = 0; i < map.length; i++) {
    const j = map[i];
    if (j >= count) continue;
    for (let k = 0; k < 3; k++) vertices[4 * j + k] = Math.round(positions[3 * i + k] * 200);
    for (let k = 0; k < 2; k++) bytes[8 * j + 6 + k] = Math.round(light[i * 2 + k] * 255);
  }
  const v = encoder.encodeVertexBuffer(bytes, count, 8);
  const f = encoder.encodeIndexBuffer(
    new Uint8Array(faces.buffer, faces.byteOffset, faces.byteLength),
    faces.length,
    4,
  );
  const file = Buffer.concat([new Uint8Array(new Uint32Array([count, faces.length, v.length]).buffer), v, f]);
  writeFileSync(new URL('./ledge-' + name + '.bin', import.meta.url), file);
  console.log(name, count, faces.length / 3, error, file.length);
}
