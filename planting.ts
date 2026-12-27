import { finishes } from './gpu/bindings.ts';
import { fir, paintTree } from './foliage';
import * as T from 'three';
import { petals } from './sprigs';

export const breeze = { value: 0 };
const V = T.Vector3;
// Keep the procedural textures as a fallback if a visitor loses connection.
// Each downloaded map contains two different sprays, side by side.
function fallback(kind: 'leaf' | 'fir') {
  const t = paintTree(kind === 'leaf', true);
  t.wrapS = T.RepeatWrapping;
  t.repeat.x = 2;
  return t;
}
const leaves = fallback('leaf');
const goldenAngle = 2.399963;

// Build in a unit box, Y up. Keep a single indexed mesh per plant type so
// the renderer can instance a whole stand, including its woody branches.
type PlantKind = 'fir' | 'maple' | 'shrub' | 'flower';
function plantGeometry(kind: PlantKind, form?: 'redcedar' | 'oak' | 'alder') {
  const fir = kind === 'fir',
    tree = fir || kind === 'maple',
    flower = kind === 'flower';
  const rnd = T.MathUtils.seededRandom;
  rnd(form === 'redcedar' ? 601 : form === 'oak' ? 712 : form === 'alder' ? 229 : fir ? 480 : 139);
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  function point(p: T.Vector3, n: T.Vector3, u: number, v: number, light: number) {
    positions.push(p.x, p.y, p.z);
    normals.push(n.x, n.y, n.z);
    uv.push(u, v);
    colors.push(light, light, light);
  }
  function limb(start: T.Vector3, end: T.Vector3, thickness: number) {
    const dir = end.clone().sub(start).normalize();
    const side = new V(1, 0, 0).cross(dir).normalize();
    const up = side.clone().cross(dir);
    const base = positions.length / 3;
    for (let i = 0; i < 4; i++) {
      const n = side
        .clone()
        .multiplyScalar(Math.cos((i * Math.PI) / 2))
        .addScaledVector(up, Math.sin((i * Math.PI) / 2));
      point(start.clone().addScaledVector(n, thickness), n, 0.25, 0.5, -1);
      point(end.clone().addScaledVector(n, thickness * 0.28), n, 0.25, 0.5, -1);
      const a = base + i * 2,
        b = base + ((i + 1) % 4) * 2;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  // Give each spray a smooth outward light gradient, independent of the
  // orientation of the individual leaves. Darken the shaded branch bases.
  function spray(root: T.Vector3, tip: T.Vector3, side: T.Vector3, tint: number) {
    const i = positions.length / 3;
    const variant = flower ? 0 : rnd() > 0.5 ? 0.5 : 0;
    for (const p of [root, tip]) {
      for (const s of [-1, 1]) {
        const q = p.clone().addScaledVector(side, s);
        const n = new V(q.x, fir ? 0.24 : q.y * 0.93 + 0.08, q.z).normalize();
        const light = fir ? (p === root ? 0.24 : 3.12) : 0.48 + q.y * 0.93 + Math.hypot(q.x, q.z) * 1.62;
        point(
          q,
          n,
          flower ? (s + 1) / 2 : variant + 0.25 + s * 0.245,
          p === root ? 0 : 1,
          Math.max(0.27, light) * tint,
        );
      }
    }
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  }
  const origin = new V(0, -0.5, 0);
  if (tree) limb(origin, new V(0, fir ? 0.47 : 0.24, 0), fir ? 0.021 : 0.022);
  if (fir) {
    // Stagger the whorls. The oldest branches sweep downwards, the
    // youngest shoots rise around the leader. A hanging fan below each
    // bough gives it volume even when seen edge-on from the lawn.
    for (let i = 0; i < 112; i++) {
      // Five staggered branches per tier leave slivers of sky between fans.
      const t = (Math.floor(i / 5) * 5 + (i % 5) * 0.42) / 112,
        a = i * goldenAngle + rnd() * 0.93;
      const radial = new V(Math.cos(a), 0, Math.sin(a));
      const side = new V(-radial.z, 0, radial.x);
      const extent = (0.298 + rnd() * 0.323) * Math.pow(1 - t, 0.76) + 0.015;
      const root = new V(0, -0.26 + 0.745 * t + (rnd() - 0.5) * 0.024 * (1 - t), 0);
      const tip = root.clone().addScaledVector(radial, extent);
      tip.y += extent * (rnd() * 0.16 - 0.245 + 0.21 * t) + 0.016;
      // Western redcedar retains low, hanging fans below the leader.
      if (form === 'redcedar') {
        root.y -= 0.056 * (1 - t);
        tip.y -= 0.21 * extent;
      }
      const light = (0.71 + 0.71 * rnd()) * (0.86 + 0.81 * t);
      const wing = side.clone().multiplyScalar(extent * (0.32 + 0.2 * rnd()));
      wing.y = extent * (rnd() - 0.5) * 0.27;
      // The lower scaffold remains visible from the trail.
      if (i < 54 && i % 3 === 0) limb(root, root.clone().lerp(tip, 0.78), 0.007 * (1 - t));
      spray(root, tip, wing, light);
      if (i % 3 !== 0) {
        const base = root.clone().lerp(tip, 0.13);
        const end = root.clone().lerp(tip, 0.83 + 0.2 * rnd());
        end.addScaledVector(side, extent * (rnd() - 0.5) * 0.43);
        end.y -= extent * (0.04 + 0.09 * rnd());
        side.multiplyScalar(extent * (rnd() - 0.5) * 0.31);
        side.y = extent * (0.165 + 0.155 * rnd());
        spray(base, end, side, light * 0.87);
      }
    }
  } else {
    const branches = tree ? 16 : 1;
    for (let i = 0; i < branches; i++) {
      const a = i * goldenAngle,
        t = i / branches;
      const r = (0.21 + 0.149 * rnd()) * Math.sqrt(1 - t);
      const centre = tree
        ? new V(r * Math.cos(a), -0.04 + t * 0.4 + (rnd() - 0.5) * 0.08, r * Math.sin(a))
        : new V();
      if (form === 'oak') {
        // Broad, low forks with a flatter top than bigleaf maple.
        centre.x *= 1.12;
        centre.z *= 1.12;
        centre.y = 0.09 + centre.y * 0.74;
      } else if (form === 'alder') {
        centre.x *= 0.76;
        centre.z *= 0.76;
        centre.y -= 0.1 * (1 - t);
      }
      if (tree) {
        // Rising maple forks spread into separate clusters above the bole.
        const fork = new V(0, -0.32 + t * 0.41, 0);
        const elbow = fork.clone().lerp(centre, 0.53);
        elbow.y += form === 'oak' ? -0.045 : 0.067;
        limb(fork, elbow, 0.018 * (1 - 0.58 * t));
        limb(elbow, centre, 0.007);
      }
      const count = tree ? 8 : flower ? 4 : 12;
      for (let j = 0; j < count; j++) {
        const u = (j + rnd()) / count,
          b = j * goldenAngle + a + rnd();
        const d = Math.sqrt(1 - (2 * u - 1) ** 2) * (tree ? 0.153 : 0.238);
        const p = centre
          .clone()
          .add(new V(Math.cos(b) * d, (u - 0.44) * (tree ? 0.23 : 0.52), Math.sin(b) * d));
        const size = (tree ? 0.155 : 0.386) * (0.75 + 0.47 * rnd());
        const side = new V(-Math.sin(b), 0, Math.cos(b)).multiplyScalar(size);
        side.y = size * (rnd() - 0.5) * 1.07;
        const tilt = u * 0.88 + rnd() * 2.02 - 0.95;
        const up = new V(
          Math.cos(b) * Math.sin(tilt),
          Math.cos(tilt),
          Math.sin(b) * Math.sin(tilt),
        ).multiplyScalar(size);
        spray(
          p.clone().sub(up),
          p.clone().add(up),
          side,
          ((flower ? 0.74 : 0.85) + 0.89 * rnd()) * (flower ? 1.1 : 1),
        );
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return geometry;
}

function plant(kind: PlantKind) {
  const texture = kind === 'fir' ? fallback('fir') : kind === 'flower' ? petals() : leaves;
  return {
    geometry: plantGeometry(kind),
    material: leafMaterial(texture, kind === 'fir' || kind === 'maple', kind === 'flower'),
  };
}

function leafMaterial(texture: T.Texture, tree = false, flower = false) {
  const material = new T.MeshLambertMaterial({
    map: texture,
    alphaTest: flower ? 0.34 : 0.27,
    alphaToCoverage: true,
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.customProgramCacheKey = () => (tree ? 'tree-canopy' : 'understory');
  finishes.set(material, { type: 'foliage', tree });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `
      #include <color_vertex>
      if(color.r < 0.) vColor.rgb=vec3(.091,.058,.034);
      else vColor.rgb*=mix(vec3(.44,.5,.5),vec3(1.4,1.2,.84),smoothstep(-.42,.45,position.y));
    `,
    );
    if (tree) {
      // Perturb the taper, lean and outline per trunk without cloning meshes.
      shader.uniforms.breeze = breeze;
      shader.vertexShader = 'uniform float breeze;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec2 base = instanceMatrix[3].xz;
        float seed = fract(dot(base,vec2(.3917,.7381)));
        float h = position.y+.5;
        transformed.xz *= .92 + seed*.29 + .13*sin(27.*h + seed*35.);
        float gust = sin(dot(base,vec2(.092,.057))-breeze*1.35);
        transformed.xz += (vec2(seed-.5,.32-seed)*.083 + vec2(.019,.009)*gust)*h*h;
        transformed.y += dot(position.xz, vec2(seed-.5,.31-seed))*.093;
      `,
      );
    }
    shader.fragmentShader = shader.fragmentShader
      // Preserve the gaps between the branchlets when mipmapping. Fade
      // to normal filtering at distance to avoid flicker across the bay.
      .replace(
        '#include <map_fragment>',
        `
        float bias = -2.03*(1.-smoothstep(58.,155.,vViewPosition.z));
        vec4 spray = texture2D(map, vMapUv, bias);
        float tone = max(.0, spray.r - .18);
        spray.rgb *= vec3(.43,.48,.47) + vec3(1.86,1.56,.84)*tone;
        diffuseColor *= spray;
      `,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      // Soft transmitted light through thin backlit leaves.
      #if NUM_DIR_LIGHTS > 0
        float through = max(0.,-dot(normal,directionalLights[0].direction));
        float rim = pow(max(0.,-dot(normalize(vViewPosition), directionalLights[0].direction)),4.);
        outgoingLight += diffuseColor.rgb*directionalLights[0].color*(.012+.083*through+.16*rim);
      #endif
      #include <opaque_fragment>
    `,
      );
  };
  return material;
}

// Variants share the original materials and texture swaps.
export const redcedar = plantGeometry('fir', 'redcedar'),
  oak = plantGeometry('maple', 'oak'),
  alder = plantGeometry('maple', 'alder');
export const cedar = plant('fir'),
  broadleaf = plant('maple'),
  shrub = plant('shrub'),
  bloom = plant('flower');

// The custom trees have a separate trunk. Keep the leaf vertices aligned
// with the ends of branches by skipping the generic canopy deformation.
export const nativeFir = leafMaterial(cedar.material.map!);
export const nativeArbutus = leafMaterial(leaves);
export const firBark = new T.MeshStandardMaterial({
  color: '#775a43',
  roughness: 0.94,
  vertexColors: true,
  normalScale: new T.Vector2(0.8, 0.8),
});
export const arbutusBark = new T.MeshStandardMaterial({
  color: '#c56830',
  roughness: 0.69,
  vertexColors: true,
});
export const fernMaterial = new T.MeshLambertMaterial({
  side: T.DoubleSide,
  alphaTest: 0.3,
  alphaToCoverage: true,
  vertexColors: true,
  visible: false,
});
// Keep fine leaflets legible at the same distance as the surrounding salal.
finishes.set(fernMaterial, {type:'fern'});
fernMaterial.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
    vec4 fern = texture2D(map, vMapUv, -1.25*(1.-smoothstep(18.,52.,vViewPosition.z)));
    diffuseColor *= fern;
  `,
    )
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal*=faceDirection;');
};

// Tufts for the wilder edges of the mown lawn. Opaque tapered triangles
// stay visible edge-on without another texture or an alpha-tested pass.
function blades() {
  const positions: number[] = [],
    colors: number[] = [],
    normals: number[] = [];
  const rand = T.MathUtils.seededRandom;
  rand(734);
  for (let i = 0; i < 13; i++) {
    const a = i * goldenAngle,
      radius = rand() * 0.39;
    const x = Math.cos(a) * radius,
      z = Math.sin(a) * radius;
    const w = 0.017 + rand() * 0.033,
      h = 0.84 + rand() * 0.32 - radius;
    const dx = Math.sin(a) * w,
      dz = Math.cos(a) * w;
    positions.push(x - dx, -0.54, z + dz, x + dx, -0.54, z - dz, x * 1.5 + 0.13, h - 0.5, z * 1.54);
    colors.push(0.28, 0.36, 0.32, 0.32, 0.4, 0.35, 1.5, 1.36, 1.01);
    for (let j = 0; j < 3; j++) normals.push(x, 1, z);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  finishes.set(material, {type:'grass'});
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal*=faceDirection;',
    );
  };
  return { geometry, material };
}
export const grass = blades();

// Swap each map as a unit so all its instances share a single GPU texture.
export async function loadPlants(invalidate: () => void) {
  const loader = new T.TextureLoader();
  async function replace(url: string, plants: T.MeshLambertMaterial[]) {
    try {
      const map = await loader.loadAsync(url);
      const original = plants[0].map;
      for (const plant of plants) plant.map = map;
      original?.dispose();
      invalidate();
    } catch {
      console.warn('Using procedural foliage');
    }
  }
  await Promise.all([
    replace(new URL('./study/fir.webp', import.meta.url).href, [cedar.material, nativeFir]),
    replace(new URL('./study/leaf.webp', import.meta.url).href, [
      shrub.material,
      broadleaf.material,
      nativeArbutus,
    ]),
    replace(new URL('./study/stand.webp', import.meta.url).href, [fir.material]),
  ]);
}

// Request the close-up maps once, only when visiting the two sites.
let requested = false;
export function loadWoodland(invalidate: () => void) {
  if (requested) return;
  requested = true;
  async function texture(
    url: string,
    target: T.MeshStandardMaterial | T.MeshLambertMaterial,
    normal = false,
  ) {
    try {
      const map = await new T.TextureLoader().loadAsync(url);
      if (target !== fernMaterial) map.wrapS = map.wrapT = T.RepeatWrapping;
      if (normal && target instanceof T.MeshStandardMaterial) target.normalMap = map;
      else {
        map.colorSpace = T.SRGBColorSpace;
        target.map = map;
        target.color.set(target === arbutusBark ? 0xbeaba3 : 0xffffff);
        target.visible = true;
      }
      target.needsUpdate = true;
      invalidate();
    } catch {
      console.warn('Woodland texture unavailable', url);
    }
  }
  const fern = import.meta.glob<string>('./study/sword.local.webp', {
    query: '?url', import: 'default', eager: true,
  });
  void texture(fern['./study/sword.local.webp'] ?? new URL('./study/sword.webp', import.meta.url).href, fernMaterial);
  const bark = import.meta.glob<string>('./study/{douglas,douglas-relief}.webp', {
    query: '?url', import: 'default', eager: true,
  });
  if (bark['./study/douglas.webp']) void texture(bark['./study/douglas.webp'], firBark);
  if (bark['./study/douglas-relief.webp']) void texture(bark['./study/douglas-relief.webp'], firBark, true);
  void texture(new URL('./study/arbutus.webp', import.meta.url).href, arbutusBark);
}
