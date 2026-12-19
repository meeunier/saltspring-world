import * as T from 'three';
import { finishes } from './gpu/bindings.ts';

const { smoothstep } = T.MathUtils;
function randomStream() {
  let n = 371;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Tangential streaks break up the undercoat and short hairs between tufts.
function grain() {
  const size = 512,
    bytes = new Uint8Array(size * size * 4),
    rand = randomStream();
  for (let y = 0; y < size; y++) {
    let c = 0.5;
    for (let x = 0; x < size; x++) {
      c = c * 0.79 + rand() * 0.21;
      const tone = T.MathUtils.clamp(191 + 480 * (c - 0.5) + 55 * (rand() - 0.5), 64, 255);
      const i = (y * size + x) * 4;
      bytes[i] = bytes[i + 1] = bytes[i + 2] = tone;
      bytes[i + 3] = 255;
    }
  }
  const map = new T.DataTexture(bytes, size, size);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.wrapT = map.wrapS = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

const dark = new T.Color('#3c302a'),
  brown = new T.Color('#624838'),
  buff = new T.Color('#c7a988'),
  cream = new T.Color('#e4d1b6');
function patch(x: number, y: number, a: number, b: number) {
  return Math.exp(-((x * x) / (a * a) + (y * y) / (b * b)));
}

// Paint in bind space so the cheek markings follow the skull and jaw.
function pigment(p: T.Vector3, c: T.Color) {
  const x = p.x * 1000,
    y = p.y * 1000,
    z = Math.abs(p.z) * 1000;
  const throat = smoothstep(x, 140, 355) * (1 - smoothstep(y, 130, 175));
  const cheek = patch(x - 413, y - 173, 77, 39) * smoothstep(z, 26, 63);
  const muzzle = smoothstep(x, 435, 489) * (1 - smoothstep(y, 185, 208));
  const brow = patch(x - 417, y - 231, 28, 9) * smoothstep(z, 35, 63);
  const mask = patch(x - 431, y - 216, 24, 13) * smoothstep(z, 27, 54);
  const ear = patch(x - 348, y - 228, 10, 13) * smoothstep(z, 63, 77);
  const mouth = smoothstep(x, 430, 455) * patch(x - 474, y - 151 - 0.035 * (x - 476), 51, 5);
  c.copy(dark).lerp(brown, 0.28 + 0.47 * smoothstep(x, 130, 420));
  c.lerp(buff, 0.53 * throat + 0.59 * cheek + 0.17 * brow).lerp(cream, muzzle * 0.55);
  c.multiplyScalar(
    (1 - 0.85 * mask) *
      (1 - 0.84 * ear) *
      (1 - 0.995 * Math.min(1, 1.59 * mouth)) *
      (0.45 + 0.55 * smoothstep(y, 18, 87)),
  );
  const nostril = smoothstep(x, 483, 495) * (1 - smoothstep(z, 23, 33)) * smoothstep(y, 166, 180);
  c.multiplyScalar(1 - 0.99 * nostril);
  return (1 - nostril) * (1 - 0.98 * mask) * (1 - 0.8 * mouth) * (1 - 0.93 * ear);
}

// A fibre reflects in a band across its axis. Carry the direction through
// the same skinning transform as the root so the glint turns with the coat.
function wetHair() {
  const material = new T.MeshStandardMaterial({ vertexColors: true });
  const wet = { value: 0 };
  finishes.set(material, { type: 'otter-hair', wet });
  material.userData.wet = wet;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wet = wet;
    shader.vertexShader =
      'attribute vec4 fibre; varying vec4 vFibre;\n' +
      shader.vertexShader.replace(
        '#include <skinnormal_vertex>',
        `
      #include <skinnormal_vertex>
      vFibre=vec4(normalize(normalMatrix*mat3(skinMatrix)*fibre.xyz),fibre.w);`,
      );
    shader.fragmentShader =
      'uniform float wet; varying vec4 vFibre;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #if NUM_DIR_LIGHTS > 0
      vec3 viewDir=normalize(vViewPosition);
      vec3 halfDir=normalize(viewDir+directionalLights[0].direction);
      float along=dot(halfDir,vFibre.xyz);
      float gloss=exp(-115.*along*along)*pow(max(0.,dot(normal,halfDir)),7.);
      float facing=clamp(dot(viewDir,normal),0.,1.);
      float rim=pow(1.-facing,3.)*max(0.,(vec4(normal,0.)*viewMatrix).y+.15);
      float tip=wet*vFibre.w;
      outgoingLight+=tip*(directionalLights[0].color*gloss*.12+vec3(.15,.22,.30)*rim*min(1.,directionalLights[0].color.r*.45));
      #endif
      #include <opaque_fragment>`,
      );
  };
  return material;
}

const coats = new WeakMap<T.BufferGeometry, T.BufferGeometry>();
function paint(g: T.BufferGeometry, nose: T.SkinnedMesh) {
  const base = g.attributes.position,
    point = new T.Vector3(),
    color = new T.Color();
  const colors = new T.BufferAttribute(new Float32Array(base.count * 3), 3);
  const coords = new T.BufferAttribute(new Float32Array(base.count * 2), 2);

  for (let i = 0; i < base.count; i++) {
    point.fromBufferAttribute(base, i);
    pigment(point, color);
    colors.setXYZ(i, color.r, color.g, color.b);
    coords.setXY(
      i,
      point.x * 2.85,
      (point.y + Math.abs(point.z) * 0.62 + Math.sin(point.x * 35) * 0.0035) * 3.1,
    );
  }
  g.setAttribute('color', colors);
  g.setAttribute('uv', coords);
  const leather = nose.geometry.attributes.position;
  const uv = new T.BufferAttribute(new Float32Array(leather.count * 2), 2);
  const tone = new T.BufferAttribute(new Float32Array(leather.count * 3), 3);
  for (let i = 0; i < leather.count; i++) {
    const x = leather.getX(i),
      y = leather.getY(i),
      z = leather.getZ(i);
    uv.setXY(i, z * 5, (x + y) * 3);
    const opening = patch(Math.abs(z) - 0.015, y - 0.186, 0.009, 0.006);
    const light = (1 - 0.98 * opening) * (0.19 + 0.81 * smoothstep(x + 0.66 * (y - 0.185), 0.493, 0.512));
    tone.setXYZ(i, 0.044 * light, 0.034 * light, 0.032 * light);
  }
  nose.geometry.setAttribute('uv', uv);
  nose.geometry.setAttribute('color', tone);
}
let coatGrain: T.DataTexture | undefined;
export function coat(skin: T.SkinnedMesh, nose: T.SkinnedMesh, toneScale = 1) {
  const g = skin.geometry;
  if (!g.hasAttribute('color')) paint(g, nose);
  const map = (coatGrain ??= grain());
  const noseMaterial = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.66,
    map,
    bumpMap: map,
    bumpScale: 0.001,
  });
  // Attenuate specular reflections inside the nasal cavity as well as the albedo.
  noseMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight *= smoothstep(0., .015, vColor.r);\n#include <opaque_fragment>',
    );
  };
  finishes.set(noseMaterial, { type: 'otter-nose' });
  nose.material = noseMaterial;
  const under = new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.86,
    bumpMap: map,
    bumpScale: 0.0007,
  });
  skin.material = under;
  let tufts: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
  return (wet: number, close: boolean) => {
    under.color.setScalar((0.9 - 0.56 * wet) * toneScale);
    under.roughness = 0.89 - 0.37 * wet;
    if (close && !tufts) {
      let geometry = coats.get(g);
      if (!geometry) {
        geometry = groom(skin);
        coats.set(g, geometry);
      }
      tufts = new T.SkinnedMesh(geometry, wetHair());
      tufts.name = 'Guard hairs';
      tufts.bind(skin.skeleton, skin.bindMatrix);
      tufts.boundingSphere = new T.Sphere(new T.Vector3(), 1.2);
      skin.parent!.add(tufts);
    }
    if (!tufts) return;
    tufts.visible = close;
    if (!close) return;
    tufts.material.userData.wet.value = wet;
    tufts.material.color.setScalar((1.07 - 0.28 * wet) * toneScale);
    tufts.material.roughness = 0.81 - 0.44 * wet;
    tufts.morphTargetInfluences![0] = wet;
  };
}

// Grow bundles in the rest pose. Each fibre uses the root's joint weights.
// The wet morph draws the tips into clumps and compresses them against the skin.
function groom(skin: T.SkinnedMesh) {
  const g = skin.geometry,
    index = g.index!,
    { position, normal, skinIndex, skinWeight } = g.attributes;
  const random = randomStream(),
    geometry = new T.BufferGeometry();
  const max = 126000 * 3;
  const attr = (size = 3) => new T.BufferAttribute(new Float32Array(max * size), size);
  const vertices = attr(),
    wet = attr(),
    normals = attr(),
    colors = attr();
  const fibre = new T.BufferAttribute(new Int8Array(max * 4), 4, true);
  const bones = new T.BufferAttribute(new Uint8Array(max * 4), 4),
    weights = attr(4);
  const p = new T.Vector3(),
    n = new T.Vector3(),
    axis = new T.Vector3(),
    side = new T.Vector3(),
    tmp = new T.Vector3();
  const root = new T.Vector3(),
    tip = new T.Vector3(),
    tint = new T.Color();
  let count = 0;
  function strand(k: number, q: T.Vector3, n: T.Vector3, t: number, b: number) {
    vertices.setXYZ(k, q.x, q.y, q.z);
    normals.setXYZ(k, n.x, n.y, n.z);
    colors.setXYZ(k, tint.r * t, tint.g * t, tint.b * t);
    fibre.setXYZW(k, axis.x, axis.y, axis.z, Math.min(1, t * 0.65));
    bones.setXYZW(k, skinIndex.getX(b), skinIndex.getY(b), skinIndex.getZ(b), skinIndex.getW(b));
    weights.setXYZW(k, skinWeight.getX(b), skinWeight.getY(b), skinWeight.getZ(b), skinWeight.getW(b));
  }
  for (let i = 0; i < index.count && count < max - 18; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2);
    p.fromBufferAttribute(position, a);
    const face = smoothstep(p.x, 0.29, 0.42);
    const area =
      tmp
        .fromBufferAttribute(position, b)
        .sub(p)
        .cross(axis.fromBufferAttribute(position, c).sub(p))
        .length() * 0.5;
    const groups = Math.floor(random() + area * (27800 + 102000 * face));
    for (let j = 0; j < groups && count < max - 18; j++) {
      let u = random(),
        v = random();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const sample = (out: T.Vector3, src: typeof position) =>
        out
          .fromBufferAttribute(src, a)
          .multiplyScalar(1 - u - v)
          .addScaledVector(tmp.fromBufferAttribute(src, b), u)
          .addScaledVector(tmp.fromBufferAttribute(src, c), v);
      sample(p, position);
      sample(n, normal).normalize();
      const mask = pigment(p, tint);
      if (mask < 0.31 || p.y < 0.012) continue;
      const jaw = smoothstep(p.x, 0.36, 0.45) * (1 - smoothstep(p.y, 0.175, 0.22));
      const limbs = (1 - smoothstep(p.y, 0.055, 0.13)) * smoothstep(p.x, -0.36, -0.28);
      const long = (0.011 + random() * 0.011) * (1 - 0.36 * face) * (1 - 0.51 * limbs) * mask;
      axis.set(
        -1 + 0.87 * limbs,
        -0.16 - 0.82 * limbs - 0.52 * jaw + 0.19 * Math.sin(88 * p.y + 39 * p.x),
        p.z * jaw * 8,
      );
      axis.addScaledVector(n, -axis.dot(n)).normalize();
      side.crossVectors(axis, n).normalize();
      const direction = (random() - 0.5) * 0.46,
        shade = (0.39 + random() ** 2 * 1.56) * (random() < 0.04 ? 2.4 : 1);
      // The lighter flattened tips lie together above narrow dark channels.
      const clump =
        0.5 + 0.5 * Math.sin(920 * (p.y + Math.abs(p.z) * 0.61 - 0.19 * p.x) + 1.8 * Math.sin(p.x * 83));
      const joint = u > v && u > 1 - u - v ? b : v > 1 - u - v ? c : a;
      for (let h = 0; h < 4; h++) {
        const spread = (random() - 0.5) * 0.0045;
        root.copy(p).addScaledVector(side, spread).addScaledVector(n, 0.00015);
        const len = long * (0.66 + 0.53 * random()),
          w = (0.00021 + random() * 0.00037) * (1 - 0.29 * face);
        const l = shade * (0.7 + random() * 0.58) * (0.66 + 0.68 * clump);
        tmp
          .copy(n)
          .addScaledVector(side, spread * 185 + clump * 0.34 - 0.17)
          .normalize();
        strand(count, tip.copy(root).addScaledVector(side, -w), tmp, l * 0.54, joint);
        strand(count + 1, tip.copy(root).addScaledVector(side, w), tmp, l * 0.54, joint);
        tip
          .copy(root)
          .addScaledVector(axis, len)
          .addScaledVector(n, len * (0.21 + 0.21 * random()))
          .addScaledVector(side, len * direction + spread * 0.35);
        strand(count + 2, tip, tmp, l * 1.82, joint);
        tip
          .copy(p)
          .addScaledVector(axis, long)
          .addScaledVector(n, long * (0.085 + 0.11 * face + 0.155 * clump))
          .addScaledVector(side, long * direction + spread * 0.053);
        wet.setXYZ(
          count + 2,
          tip.x - vertices.getX(count + 2),
          tip.y - vertices.getY(count + 2),
          tip.z - vertices.getZ(count + 2),
        );
        count += 3;
      }
    }
  }
  for (const [name, data] of Object.entries({
    fibre,
    position: vertices,
    normal: normals,
    color: colors,
    skinIndex: bones,
    skinWeight: weights,
  })) {
    geometry.setAttribute(
      name,
      new T.BufferAttribute(data.array.subarray(0, count * data.itemSize), data.itemSize, data.normalized),
    );
  }
  // Three skins the tangent automatically in the WebGPU vertex pass.
  geometry.setAttribute('tangent', geometry.getAttribute('fibre'));
  geometry.morphAttributes.position = [new T.BufferAttribute(wet.array.subarray(0, count * 3), 3)];
  geometry.morphTargetsRelative = true;
  return geometry;
}
