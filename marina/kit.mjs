// A small geometry kit for the streamed marina fittings. Units are metres.
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP, KHRMaterialsUnlit, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as T from 'three';

// Deterministic, so a rebuild with the same inputs gives the same file.
export function noise(n) {
  let x = Math.imul(Math.floor(n * 1000) ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const colour = new T.Color(), p = new T.Vector3(), n = new T.Vector3(), up = new T.Vector3(0, 1, 0);

// A box with a visible bevel. The bevel catches light where a sharp edge cannot.
function bevelled(w, h, d, c, taper = 1) {
  const half = [w / 2, h / 2, d / 2], xyz = [];
  const face = (...points) => {
    const [a, b, e] = points.map((q) => new T.Vector3(...q));
    const flip = b.clone().sub(a).cross(e.clone().sub(a)).dot(a.clone().add(b).add(e)) < 0;
    for (let i = 1; i + 1 < points.length; i++) xyz.push(...(flip ? [points[0], points[i + 1], points[i]] : [points[0], points[i], points[i + 1]]).flat());
  };
  const at = (axis, s, u, v) => {
    const q = [0, 0, 0], j = (axis + 1) % 3, k = (axis + 2) % 3;
    q[axis] = s * half[axis];
    q[j] = u * (half[j] - c);
    q[k] = v * (half[k] - c);
    return q;
  };
  for (let a = 0; a < 3; a++)
    for (const s of [-1, 1]) {
      face(at(a, s, -1, -1), at(a, s, 1, -1), at(a, s, 1, 1), at(a, s, -1, 1));
      for (const t of [-1, 1]) {
        const b = (a + 1) % 3;
        face(at(a, s, t, -1), at(a, s, t, 1), at(b, t, 1, s), at(b, t, -1, s));
      }
    }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face(at(0, x, y, z), at(1, y, z, x), at(2, z, x, y));
  for (let i = 0; i < xyz.length; i += 3) {
    const f = T.MathUtils.lerp(taper, 1, xyz[i + 1] / h + 0.5);
    xyz[i] *= f;
    xyz[i + 2] *= f;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((xyz.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

export class Kit {
  parts = new Map();
  frame = new T.Matrix4();
  node = 'world';
  constructor(signs) {
    this.signs = signs;
  }
  into(node, draw) {
    const before = this.node;
    this.node = node;
    draw();
    this.node = before;
  }
  at(x, y, z, yaw, draw) {
    const before = this.frame;
    this.frame = before.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    draw();
    this.frame = before;
  }
  // `soot` darkens the lowest part of an object where it meets the ground.
  put(material, g, hex, { x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, soot, uv } = {}) {
    const key = `${this.node}/${material}`;
    if (!this.parts.has(key)) this.parts.set(key, { xyz: [], nor: [], uv: [], rgb: [], index: [] });
    const out = this.parts.get(key), base = out.xyz.length / 3;
    const local = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ')), new T.Vector3(1, 1, 1));
    const world = this.frame.clone().multiply(local), turn = new T.Matrix3().getNormalMatrix(world);
    const { position, normal, uv: given } = g.attributes;
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new T.Vector3()), long = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z';
    const offset = noise(base + out.index.length);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      if (uv) out.uv.push(...uv(p, n, given.getX(i), given.getY(i)));
      else if (material === 'dockPlanks') {
        const [a, b] = long === 'x' ? [p.x, ay > az ? p.z : p.y] : long === 'y' ? [p.y, ax > az ? p.z : p.x] : [p.z, ay > ax ? p.x : p.y];
        // Stay inside one board of the texture, away from its gaps.
        out.uv.push(0.05 + 0.2 * Math.floor(offset * 5) + Math.max(-0.035, Math.min(0.1, (b + 0.08) * 0.55)), offset * 7 + a / 1.5);
      } else {
        const tile = 0.65;
        out.uv.push((ax > ay && ax > az ? p.z : p.x) / tile, (ay > ax && ay > az ? p.z : p.y) / tile);
      }
      colour.set(hex ?? '#ffffff');
      p.applyMatrix4(world);
      if (soot !== undefined) colour.multiplyScalar(0.5 + 0.5 * T.MathUtils.smoothstep(p.y - soot, 0, 0.5));
      n.applyMatrix3(turn).normalize();
      out.xyz.push(p.x, p.y, p.z);
      out.nor.push(...n.toArray().map((v) => Math.round(v * 127)));
      out.rgb.push(...colour.toArray().map((v) => Math.round(Math.min(1, v) * 255)));
    }
    const index = g.index?.array ?? Array.from({ length: position.count }, (_, i) => i);
    for (const i of index) out.index.push(base + i);
  }
  box(material, x, y, z, w, h, d, hex, o) {
    this.put(material, new T.BoxGeometry(w, h, d), hex, { x, y, z, ...o });
  }
  slab(material, x, y, z, w, h, d, hex, { bevel = 0.012, taper, ...o } = {}) {
    this.put(material, bevelled(w, h, d, bevel, taper), hex, { x, y, z, ...o });
  }
  cyl(material, x, y, z, top, bottom, h, hex, { seg = 12, open = false, ...o } = {}) {
    this.put(material, new T.CylinderGeometry(top, bottom, h, seg, 1, open), hex, { x, y, z, ...o });
  }
  ball(material, x, y, z, w, h, d, hex, { seg = 10, ...o } = {}) {
    this.put(material, new T.SphereGeometry(0.5, seg, Math.ceil(seg * 0.7)).scale(w, h, d), hex, { x, y, z, ...o });
  }
  ring(material, x, y, z, r, tube, hex, { seg = 18, sides = 6, arc, ...o } = {}) {
    this.put(material, new T.TorusGeometry(r, tube, sides, seg, arc), hex, { x, y, z, ...o });
  }
  rod(material, a, b, r, hex, seg = 6) {
    const from = new T.Vector3(...a), span = new T.Vector3(...b).sub(from), h = span.length();
    const g = new T.CylinderGeometry(r, r, h, seg, 1, true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, span.clone().normalize()));
    this.put(material, g, hex, from.addScaledVector(span, 0.5));
  }
  hose(material, points, r, hex, { steps = points.length * 4, sides = 6, soot } = {}) {
    const path = new T.CatmullRomCurve3(points.map((q) => new T.Vector3(...q)));
    this.put(material, new T.TubeGeometry(path, steps, r, sides), hex, { soot });
  }
  // A printed panel. Its height follows the artwork.
  sign(name, x, y, z, w, yaw = 0, o = {}) {
    const art = this.signs[name];
    if (!art) throw Error('No sign ' + name);
    const { u, v, du, dv, ratio } = art;
    this.put(o.lit ? 'neon' : 'signs', new T.PlaneGeometry(w, w * ratio), null, { x, y, z, yaw, ...o, uv: (_p, _n, a, b) => [u + a * du, v + (1 - b) * dv] });
    return w * ratio;
  }
  // Folded leaves scattered over an ellipsoid. No alpha texture is needed.
  leaves(x, y, z, w, h, d, count, length, shades, { seed = 1, droop = 0.4, flat = false } = {}) {
    const g = new T.BufferGeometry();
    g.setAttribute('normal', new T.Float32BufferAttribute([-0.4, 0, 0.9, 0, 0, 1, 0, 0, 1, 0.4, 0, 0.9], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(8, 2));
    for (let i = 0; i < count; i++) {
      const s = seed * 97 + i * 1.37, a = i * 2.39996, t = 1 - ((i + 0.5) / count) * 1.35, r = Math.sqrt(Math.max(0, 1 - t * t));
      const depth = 0.72 + 0.3 * noise(s), size = length * (0.65 + 0.7 * noise(s + 0.2)), wide = size * 0.24;
      g.setAttribute('position', new T.Float32BufferAttribute([-wide, size * 0.5, 0.012, 0, 0, 0, 0, size, -size * 0.18, wide, size * 0.5, 0.012], 3));
      g.setIndex([0, 1, 2, 1, 3, 2]);
      const shade = new T.Color(shades[Math.floor(noise(s + 0.4) * shades.length)]).multiplyScalar(0.62 + 0.5 * Math.max(0, t) * depth);
      this.put('leaf', g, shade, {
        x: x + (w / 2) * r * Math.cos(a) * depth,
        y: y + (h / 2) * (flat ? noise(s + 0.7) * 2 - 1 : t) * depth,
        z: z + (d / 2) * r * Math.sin(a) * depth,
        yaw: Math.PI / 2 - a + (noise(s + 0.5) - 0.5) * 1.1,
        pitch: droop + (1 - t) * 0.75 + noise(s + 0.6) * 0.5,
        roll: (noise(s + 0.8) - 0.5) * 0.8,
      });
    }
  }

  async write(file, materials, images) {
    await MeshoptEncoder.ready;
    const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
    const accessor = (type, array, normalized = false) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(array).setNormalized(normalized);
    const made = {}, textures = {};
    for (const [name, { image, unlit, twoSided, cutout, rough = 0.8, metal = 0 }] of Object.entries(materials)) {
      const m = (made[name] = doc.createMaterial(name).setRoughnessFactor(rough).setMetallicFactor(metal).setDoubleSided(!!twoSided));
      if (image) {
        doc.createExtension(EXTTextureWebP).setRequired(true);
        m.setBaseColorTexture(textures[image] ??= doc.createTexture(image).setImage(images[image]).setMimeType('image/webp'));
        m.getBaseColorTextureInfo().setWrapS(10497).setWrapT(10497);
      }
      if (cutout) m.setAlphaMode('MASK').setAlphaCutoff(cutout);
      if (unlit) m.setExtension('KHR_materials_unlit', doc.createExtension(KHRMaterialsUnlit).createUnlit());
    }
    // Each node stores positions in 16 bits: at most 2.5 mm steps across the marina.
    const nodes = {}, spans = {}, counts = {};
    let triangles = 0;
    for (const [key, { xyz }] of this.parts) {
      const span = (spans[key.split('/')[0]] ??= { low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9] });
      xyz.forEach((v, i) => {
        span.low[i % 3] = Math.min(span.low[i % 3], v);
        span.high[i % 3] = Math.max(span.high[i % 3], v);
      });
    }
    doc.createExtension(KHRMeshQuantization).setRequired(true);
    for (const [key, { xyz, nor, uv, rgb, index }] of this.parts) {
      const [node, material] = key.split('/');
      const art = materials[material]?.image === 'signs';
      if (!made[material]) throw Error('No material ' + material);
      const { low, high } = spans[node], size = Math.max(...high.map((v, i) => v - low[i]));
      if (!nodes[node]) {
        nodes[node] = doc.createNode(node).setMesh(doc.createMesh(node)).setTranslation(low).setScale([size, size, size]);
        scene.addChild(nodes[node]);
      }
      // Pad byte vectors to four bytes, as meshopt requires.
      const padded = (values, fill) => values.flatMap((v, i) => (i % 3 === 2 ? [v, fill] : [v]));
      const part = doc.createPrimitive().setMaterial(made[material])
        .setAttribute('POSITION', accessor('VEC3', new Uint16Array(xyz.map((v, i) => Math.round(((v - low[i % 3]) / size) * 65535))), true))
        .setAttribute('NORMAL', accessor('VEC3', new Int8Array(nor), true))
        .setIndices(accessor('SCALAR', xyz.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index)));
      if (!['leaf', 'enamel', 'matte', 'glow'].includes(material)) part.setAttribute('TEXCOORD_0', art ? accessor('VEC2', new Uint16Array(uv.map((v) => Math.round(v * 65535))), true) : accessor('VEC2', new Float32Array(uv.map((v) => Math.round(v * 2048) / 2048))));
      if (!art) part.setAttribute('COLOR_0', accessor('VEC4', new Uint8Array(padded(rgb, 255)), true));
      nodes[node].getMesh().addPrimitive(part);
      triangles += index.length / 3;
      counts[key] = index.length / 3;
    }
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    const io = new NodeIO().registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMaterialsUnlit, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
    await io.write(file, doc);
    return { triangles, primitives: this.parts.size, counts };
  }
}
