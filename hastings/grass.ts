import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { crops } from './layout.ts';
import type { sunlight } from './pasture';

type Height = (x: number, z: number) => number;

// A curved blade has a shaded root, a folded middle and a sunlit tip.
function blades(random: () => number, count: number, widthScale = 1) {
  const points: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a);
    const root = random() * 0.36,
      bend = 0.08 + random() * 0.37;
    const width = (0.013 + random() * 0.015) * widthScale,
      h = 0.55 + random() * 0.52 - root * 0.36;
    const base = points.length / 3;
    const shade = 0.62 + random() * 0.55;
    for (const t of [0, 0.55, 1]) {
      const reach = root + bend * t * t;
      const w = width * (1 - t * 0.45);
      for (const side of t === 1 ? [0] : [-1, 1]) {
        points.push(reach * x - side * w * z, t * h - 0.09, reach * z + side * w * x);
        normals.push(0.31 * x, 1, 0.31 * z);
        colors.push((0.18 + 1.48 * t) * shade, (0.24 + 1.12 * t) * shade, (0.2 + 0.74 * t) * shade);
      }
    }
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return geometry;
}

// A loose ring of five petals and a warm centre on a thin stem.
// Tufts and flowers share the wind, lighting and shadow shader.
function flower() {
  const points: number[] = [],
    colors: number[] = [];
  function point(x: number, y: number, z: number, r: number, g: number, b: number) {
    points.push(x, y, z);
    colors.push(r, g, b);
  }
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    const x = Math.cos(a) * 0.5,
      z = Math.sin(a) * 0.5;
    point(0, 0.92, 0, 1, 0.62, 0.09);
    point(x - 0.55 * z, 0.99, z + 0.55 * x, 1, 1, 1);
    point(x + 0.55 * z, 1, z - 0.55 * x, 1, 1, 1);
  }
  point(-0.06, -0.06, 0, 0.07, 0.23, 0.035);
  point(0.06, -0.06, 0, 0.07, 0.23, 0.035);
  point(0, 0.94, 0, 0.17, 0.34, 0.1);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Leave room for the two planted strips drawn in estatePaths, including
// the spread of the tallest blades beyond their roots.
function inMeadow(x: number, z: number) {
  const c = Math.cos(crops.angle),
    s = Math.sin(crops.angle);
  const along = (x - crops.x) * c + (z - crops.z) * s;
  const across = (z - crops.z) * c - (x - crops.x) * s;
  return x > -124 && z > -414 && z < -343 && (across < -14 || along < -40);
}

export function pastureGrass(height: Height) {
  const group = new T.Group();
  let seed = 941;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const noise = new ImprovedNoise();
  const pose = new T.Object3D();
  const tint = new T.Color();
  const time = { value: 0 };
  const growth = { value: 1 };
  const shadowStrength = { value: 0 };
  const shadow = { value: null as T.Texture | null };
  const projection = { value: new T.Matrix4() };
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  finishes.set(material, { type: 'pasture', time, growth, shadowStrength, shadow, projection });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.meadowTime = time;
    shader.uniforms.growth = growth;
    shader.uniforms.shadowStrength = shadowStrength;
    shader.uniforms.flockShadow = shadow;
    shader.uniforms.sunView = projection;
    shader.vertexShader =
      `
      uniform float meadowTime, growth, shadowStrength;
      uniform sampler2D flockShadow;
      uniform mat4 sunView;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float gust = sin(dot(root.xz,vec2(1.23,.58)) - meadowTime*1.6)
                 + .35*sin(dot(root.xz,vec2(4.,-3.)) - meadowTime*2.6);
      // Undo the tuft yaw so neighbouring tips bend together in world space.
      vec3 sway = vec3(.10,0.,.045) * (1.+gust) * pow(max(position.y,0.),2.);
      float height = instanceMatrix[1].y;
      float widthSquared = dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
      transformed += transpose(mat3(instanceMatrix)) * sway * height / widthSquared;
      transformed.y -= 1.1*(1.-growth);
      vec2 uvSun = .5 + .5 * (sunView * vec4(root,1.)).xy;
      vColor *= 1. - shadowStrength * texture2D(flockShadow, uvSun).r;
    `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;',
    );
  };
  function batch(geometry: T.BufferGeometry, count: number) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.count = 0;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function plant(mesh: T.InstancedMesh, x: number, z: number, w: number, h: number, color: T.Color) {
    pose.scale.set(w, h, w);
    pose.position.set(x, height(x, z), z);
    pose.rotation.y = random() * Math.PI * 2;
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.setColorAt(mesh.count, color);
    mesh.count++;
  }

  const dryGrass = new T.Color('#9a9052');
  // Concentrate the finest blades where the sheep graze. The local seed
  // keeps placement stable without shifting the island's other vegetation.
  const grass = batch(blades(random, 11), 22000);
  for (let i = 0; i < grass.instanceMatrix.count; i++) {
    const a = random() * 2 * Math.PI;
    const r = i < 15200 ? 10 * random() ** 0.71 : 5 + random() * 26;
    const x = -87 + r * Math.cos(a),
      z = -373 + r * Math.sin(a);
    if (!inMeadow(x, z)) continue;
    const patch = noise.noise(x * 0.46, z * 0.46, 1.6) + noise.noise(x * 1.7, z * 1.7, 5) * 0.47;
    const dry = noise.noise(x * 0.28, z * 0.28, 3.8) + random() * 0.38;
    const far = T.MathUtils.smoothstep(r, 5, 17);
    const h = (0.08 + random() ** 2 * 0.086) * Math.max(0.32, 0.88 + patch * 0.87 + far * 1.14);
    const w = (0.17 + random() * 0.12) * (1 + far * 2.75);
    tint.set('#4e7139').lerp(dryGrass, T.MathUtils.smoothstep(dry, 0.19, 1.02));
    tint.multiplyScalar(0.66 + random() * 0.62);
    plant(grass, x, z, w, h, tint);
  }
  const flowers = batch(flower(), 2000);
  for (let patch = 0; patch < 100; patch++) {
    const a = random() * Math.PI * 2,
      r = 1 + random() * 13;
    const cx = -87 + r * Math.cos(a),
      cz = -373 + r * Math.sin(a);
    const white = random() < 0.67;
    for (let i = 0; i < 20; i++) {
      const angle = random() * 6.28,
        d = 0.8 * random() ** 1.5;
      const x = cx + d * Math.sin(angle),
        z = cz + d * Math.cos(angle);
      const size = 0.017 + random() * 0.019;
      tint.set(white ? '#e0dbc8' : '#f6b32f');
      plant(flowers, x, z, size, 0.104 + random() * 0.087, tint);
    }
  }
  // Taller, sparser grass on the ungrazed margins, including the gaps
  // between the wood and the cultivated strips.
  const edge = batch(blades(random, 5, 0.61), 9000);
  for (let i = 0; i < edge.instanceMatrix.count; i++) {
    const x = -118 + random() * 91,
      z = -411 + random() * 65;
    if (!inMeadow(x, z) || Math.hypot(x + 87, z + 373) < 13) continue;
    const patch = noise.noise(x * 0.18, z * 0.18, 3);
    tint.set('#637639').lerp(dryGrass, T.MathUtils.smoothstep(patch, -0.16, 0.62));
    plant(edge, x, z, 1 + random() * 0.38, 0.18 + patch * 0.15 + random() * 0.21, tint);
  }
  return {
    group,
    update(seconds: number, distance: number, cast?: ReturnType<typeof sunlight>) {
      time.value = seconds;
      growth.value = 1 - T.MathUtils.smoothstep(distance, 26, 42);
      shadowStrength.value = cast?.mesh.material.opacity ?? 0;
      shadow.value = cast?.mask ?? null;
      if (cast) projection.value = cast.projection;
    },
  };
}
