// Rebuild only from the approved map exports. Bake the patina into
// vertex colours so the distant models need neither images nor a decoder.
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMaterialsClearcoat, KHRMaterialsSpecular } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { Color } from 'three';
import { fileURLToPath } from 'node:url';

const io = new NodeIO().registerExtensions([KHRMaterialsClearcoat, KHRMaterialsSpecular]);
const path = (name) => fileURLToPath(new URL(name, import.meta.url));
await MeshoptSimplifier.ready;

function output() {
  const doc = new Document();
  const scene = doc.createScene();
  const buffer = doc.createBuffer();
  const paint = doc.createMaterial().setMetallicFactor(0).setRoughnessFactor(0.85).setDoubleSided(true);
  const attribute = (type, data) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(data);

  async function add(source, name, length, error) {
    const xyz = [],
      rgb = [],
      triangles = [];
    for (const mesh of source.listMeshes()) {
      for (const part of mesh.listPrimitives()) {
        const positions = part.getAttribute('POSITION').getArray();
        const weld = MeshoptSimplifier.generatePositionRemap(positions, 3);
        const indices = Uint32Array.from(part.getIndices().getArray(), (i) => weld[i]);
        const [simplified] = MeshoptSimplifier.simplify(indices, positions, 3, 0, error, [
          'ErrorAbsolute',
          'Permissive',
          'Prune',
        ]);
        const [order, count] = MeshoptSimplifier.compactMesh(simplified);
        const offset = xyz.length / 3;
        for (const i of simplified) triangles.push(offset + i);
        const material = part.getMaterial();
        const color = new Color().fromArray(material.getBaseColorFactor());
        const texture = material.getBaseColorTexture();
        const image =
          texture &&
          (await sharp(texture.getImage()).resize(128).raw().toBuffer({ resolveWithObject: true }));
        const tint = part.getAttribute('COLOR_0');
        const uv = part.getAttribute('TEXCOORD_0');
        for (let i = 0; i < order.length; i++) {
          if (order[i] >= count) continue;
          const at = 3 * (offset + order[i]);
          // Only stern-origin sources need conversion to centred +Z.
          xyz[at] = length ? -positions[3 * i + 2] : positions[3 * i];
          xyz[at + 1] = positions[3 * i + 1];
          xyz[at + 2] = length ? positions[3 * i] - length / 2 : positions[3 * i + 2];
          if (image) {
            const { width, height } = image.info;
            const [u, v] = uv.getElement(i, []);
            const x = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
            const y = Math.min(height - 1, Math.max(0, Math.floor(v * height)));
            color
              .fromArray(image.data, 3 * (x + y * width))
              .multiplyScalar(1 / 255)
              .convertSRGBToLinear();
          }
          const diffuse = 1 - material.getMetallicFactor();
          const baked = color.clone();
          if (tint) baked.multiply(new Color().fromArray(tint.getElement(i, [])));
          baked.multiplyScalar(diffuse * 255).toArray(rgb, at);
        }
      }
    }
    if (xyz.length / 3 > 65535) throw Error('Too many vertices for ' + name);
    const part = doc
      .createPrimitive()
      .setMaterial(paint)
      .setAttribute('POSITION', attribute('VEC3', new Float32Array(xyz)))
      .setAttribute('COLOR_0', attribute('VEC3', new Uint8Array(rgb.map(Math.round))).setNormalized(true))
      .setIndices(attribute('SCALAR', new Uint16Array(triangles)));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(part)));
    console.log(name, error, triangles.length / 3, 'triangles');
  }
  return { add, save: (file) => io.write(path(file), doc) };
}

const overview = output();
for (const { name, length, file = name + '-world.glb', id = name } of [
  { name: 'Cruising sailboat', file: 'cruiser-world.glb', id: 'cruiser', length: 14.454 },
  { name: 'Ketch', length: 31 },
  { name: 'Pilothouse', length: 57 * 0.3048 },
  { name: 'Sloop', file: 'sloop-map.glb', id: 'sloop' },
  { name: 'Motor yacht', file: 'motor-yacht-map.glb', id: 'motor-yacht' },
  { name: 'Expedition yacht', file: 'expedition-map.glb', id: 'expedition' },
  { name: 'Rescue launch', file: 'rescue-launch-map.glb', id: 'rescue-launch' },
]) {
  const source = (await io.read(path(file))).getRoot();
  const mid = output();
  await overview.add(source, name, length, 0.12);
  await mid.add(source, name, length, 0.025);
  await mid.save(id + '.mid.glb');
}
await overview.save('silhouettes.glb');
