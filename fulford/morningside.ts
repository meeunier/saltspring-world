import * as T from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishes } from '../gpu/bindings';
import type { Obstacles } from '../obstacles';
import { breeze, cedar, fernMaterial, loadWoodland } from '../planting';
import type { Network } from '../roads/network';
import { verge } from '../street/verge';
import { swordFern } from '../study/native';

// The shore, verge and wood along the first hundred metres of Morningside Road.
// build-morningside.mjs reduced the scans and settled every piece on the ground.

// How far from the eye to use each version, in metres. Past the last, nothing.
const ranges: Record<string, number[]> = {
  log: [28, 420], drift: [28, 420], stump: [20, 160], rock: [16, 90], branch: [9, 42],
  buttress: [75], salal: [26, 420], weed: [70], sorrel: [24], fern: [80], sapling: [240],
};
const casts = /log|drift|stump|rock|salal|sapling/;
const tints: Record<string, string[]> = {
  log: ['#c9d3a4', '#e6dcc8', '#aebf86', '#d6cbb6'],
  drift: ['#ffffff', '#e2ddd2', '#cfcabf', '#f3ead9'],
  salal: ['#ffffff', '#d9e6bf', '#c3d6b4', '#f2efc4'],
  weed: ['#ffffff', '#c9b98d', '#a9a36f'],
  sorrel: ['#ffffff', '#d5e3b4', '#e9edc0'],
  fern: ['#b9c4a2', '#9fae86', '#c4c79a', '#8fa27c'],
  sapling: ['#4d7350', '#5b7d4b', '#446a4e'],
};
const litterUrl = new URL('../street/leaf-litter.webp', import.meta.url).href;
const turfUrl = new URL('../hastings/leafy-grass.webp', import.meta.url).href;
const gritUrl = new URL('../street/asphalt.webp', import.meta.url).href;

// Leaves are lit from either side, like the sword ferns.
function leafFinish(source: T.MeshStandardMaterial) {
  const material = new T.MeshLambertMaterial({ map: source.map, side: T.DoubleSide, alphaTest: 0.38, alphaToCoverage: true, vertexColors: true });
  material.map!.anisotropy = 4;
  material.customProgramCacheKey = () => 'morningside-leaves';
  finishes.set(material, { type: 'fern' });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -1.25*(1.-smoothstep(18.,52.,vViewPosition.z)));')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal*=faceDirection;');
  };
  return material;
}

const wave = (x: number, z: number) =>
  0.5 + 0.25 * Math.sin(x * 0.41 + 1.7 * Math.sin(z * 0.23)) + 0.25 * Math.sin(z * 0.57 - 1.3 * Math.sin(x * 0.31));

// Three photographs the streets already use, one over another. Each fades out
// at its own vertices, so gravel and leaves break up the edge of the pavement.
function groundLayers(lay: T.Mesh, refresh: () => void) {
  const position = lay.geometry.getAttribute('position'), mix = lay.geometry.getAttribute('color');
  const loader = new T.TextureLoader();
  const layer = (channel: number, url: string, size: number, turn: number, colour: (x: number, z: number) => [number, number, number], srgb = true) => {
    const geometry = new T.BufferGeometry().setAttribute('position', position);
    const normal = new Float32Array(position.count * 3), uv = new Float32Array(position.count * 2), tone = new Float32Array(position.count * 4);
    const c = Math.cos(turn) / size, s = Math.sin(turn) / size;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      uv.set([x * c - z * s, x * s + z * c], i * 2);
      tone.set([...colour(x, z), mix.getComponent(i, channel)], i * 4);
      // The hill climbs 27 cm in each metre from x = 144.
      normal.set(x > 144 ? [-0.2607, 0.9654, 0] : [0, 1, 0], i * 3);
    }
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3)).setAttribute('uv', new T.BufferAttribute(uv, 2)).setAttribute('color', new T.BufferAttribute(tone, 4));
    // Leave out every face where this one is absent.
    const order = lay.geometry.index!, index: number[] = [];
    for (let i = 0; i < order.count; i += 3) {
      const face = [0, 1, 2].map((j) => order.getX(i + j));
      if (face.some((v) => tone[v * 4 + 3] > 0.01)) index.push(...face);
    }
    geometry.setIndex(index);
    const material = new T.MeshStandardMaterial({
      vertexColors: true, roughness: 0.95, transparent: true, depthWrite: false, visible: false,
      polygonOffset: true, polygonOffsetFactor: -1 - channel, polygonOffsetUnits: -2 - 2 * channel,
    });
    loader.load(url, (map) => {
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = 8;
      if (srgb) map.colorSpace = T.SRGBColorSpace;
      material.map = map;
      material.visible = material.needsUpdate = true;
      refresh();
    });
    const mesh = new T.Mesh(geometry, material);
    // The bike reads the ground from the village and skips anything called bank.
    mesh.name = 'bank lay ' + channel;
    mesh.receiveShadow = true;
    mesh.renderOrder = -3 + channel;
    return mesh;
  };
  return [
    layer(0, litterUrl, 2.9, 0.4, (x, z) => {
      // Moss greens the hollows and brown needles lie between.
      const k = wave(x, z), moss = T.MathUtils.smoothstep(wave(z * 0.8 + 9, x * 0.7), 0.45, 0.85);
      return [T.MathUtils.lerp(0.3, 0.17, moss) * (0.8 + 0.4 * k), T.MathUtils.lerp(0.33, 0.36, moss) * (0.8 + 0.4 * k), T.MathUtils.lerp(0.34, 0.13, moss)];
    }),
    layer(1, turfUrl, 2.1, 1.1, (x, z) => { const k = wave(z * 0.6, x * 0.6); return [0.34 + 0.2 * k, 0.62, 0.26 + 0.12 * k]; }),
    layer(2, gritUrl, 1.1, 0.8, (x, z) => { const k = 0.8 + 0.4 * wave(x * 2.1, z * 1.9); return [0.33 * k, 0.305 * k, 0.26 * k]; }, false),
  ];
}

export async function loadMorningside(loader: GLTFLoader, village: T.Object3D, refresh: () => void, blades: boolean) {
  const { scene } = await loader.loadAsync(new URL('./morningside.glb', import.meta.url).href);
  const group = new T.Group();
  group.name = 'Morningside shore';
  const lay = scene.getObjectByName('lay') as T.Mesh;
  group.add(...groundLayers(lay, refresh));

  let leaves: T.MeshLambertMaterial | undefined;
  const bounds = new T.Sphere(new T.Vector3(150, 10, 152), 125);
  const tint = new T.Color();
  const stands = (scene.children.filter((o) => o instanceof T.InstancedMesh) as T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>[]).map((source) => {
    const kind = source.name.replace(/\d+$|(?<=branch)[ab]$/, '');
    let shapes = [source.geometry], material: T.Material = source.material;
    for (let far; (far = scene.getObjectByName(source.name + '_' + shapes.length) as T.Mesh | undefined);) shapes.push(far.geometry);
    if (kind === 'fern') { shapes = [swordFern()]; material = fernMaterial; }
    else if (kind === 'sapling') { shapes = [cedar.geometry]; material = cedar.material; }
    else if (/salal|weed|sorrel/.test(kind)) material = leaves ??= leafFinish(source.material);
    const shades = tints[kind] ?? ['#ffffff'], tones = new Float32Array(source.count * 3);
    for (let i = 0; i < source.count; i++)
      tint.set(shades[(i * 5) % shades.length]).multiplyScalar(0.82 + 0.36 * ((i * 0.61803) % 1)).toArray(tones, i * 3);
    const meshes = shapes.map((geometry) => {
      const mesh = new T.InstancedMesh(geometry, material, source.count);
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(tones.length), 3);
      mesh.name = 'bank ' + source.name;
      mesh.castShadow = casts.test(kind);
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.boundingSphere = bounds;
      group.add(mesh);
      return mesh;
    });
    return { poses: source.instanceMatrix.array, tones, meshes, reach: ranges[kind] };
  });

  // Salal takes the place of the broad-leaved hedge along this part of the bank.
  const matrix = new T.Matrix4();
  for (const name of ['shrub', 'bank shrub']) {
    const mesh = village.getObjectByName(name) as T.InstancedMesh | undefined;
    if (!mesh) continue;
    let kept = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const [x, y, z] = [12, 13, 14].map((k) => matrix.elements[k]);
      if (x > 70 && z > 141 + Math.max(0, x - 90) * 0.55 && y < 9) continue;
      mesh.setMatrixAt(kept, matrix);
      mesh.getColorAt(i, tint);
      mesh.setColorAt(kept++, tint);
    }
    mesh.count = kept;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }

  // Blades around a visitor in WebGL, where the ground below says grass can stand.
  const pitch = 0.75, spots = new Map<number, number>();
  const key = (x: number, z: number) => Math.round((x - 66) / pitch) * 1024 + Math.round((z - 111) / pitch);
  const position = lay.geometry.getAttribute('position'), mix = lay.geometry.getAttribute('color');
  for (let i = 0; i < position.count; i++) spots.set(key(position.getX(i), position.getZ(i)), i);
  const height = (x: number, z: number) => {
    const i = spots.get(key(x, z));
    // The ground is level to x = 144. The road has no spots of its own.
    return i === undefined || x > 144 ? 3 + Math.max(0, x - 144) * 0.27 : Math.min(position.getY(i), 3.8);
  };
  const nowhere = { nearby: () => [] } as unknown as Network;
  const open = { supportHeight: (_x: number, _z: number, y: number) => y } as unknown as Obstacles;
  const grass = verge(group, refresh, blades, { surface: lay.material as T.Material, meshHeight: height, obstacles: open, streets: nowhere }, (x, z) => {
    const i = spots.get(key(x, z));
    return i !== undefined && mix.getW(i) > 0.35 + 0.3 * wave(x * 3, z * 3) ? 'grass' : undefined;
  });
  group.traverse((o) => { o.userData.ignorePick = true; });
  village.add(group);
  loadWoodland(refresh);

  const centre = new T.Vector3(122, 4, 158), from = new T.Vector3(Infinity);
  return (eye: T.Vector3) => {
    const distance = eye.distanceTo(centre), near = distance < (group.visible ? 420 : 400);
    if (near !== group.visible) {
      group.visible = near;
      refresh();
    }
    if (!near) return;
    if (grass(eye, breeze.value, true)) refresh();
    if (eye.distanceTo(from) < 2) return;
    from.copy(eye);
    for (const { poses, tones, meshes, reach } of stands) {
      for (const mesh of meshes) mesh.count = 0;
      for (let i = 0; i < tones.length / 3; i++) {
        const k = i * 16, away = Math.hypot(poses[k + 12] - eye.x, poses[k + 13] - eye.y, poses[k + 14] - eye.z);
        const mesh = meshes[reach.findIndex((r) => away < r)];
        if (!mesh) continue;
        const n = mesh.count++;
        for (let j = 0; j < 16; j++) mesh.instanceMatrix.array[n * 16 + j] = poses[k + j];
        for (let j = 0; j < 3; j++) mesh.instanceColor!.array[n * 3 + j] = tones[i * 3 + j];
      }
      for (const mesh of meshes) if (mesh.count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }
  };
}
