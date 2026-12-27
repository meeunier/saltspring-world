import * as T from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishes } from '../gpu/bindings';
import { bloom, fernMaterial, grass, shrub } from '../planting';
import { swordFern } from '../study/native';
import { offshore, shoreline } from './shore';

const plants = { grass, shrub, bloom, fern: { geometry: swordFern(), material: fernMaterial } };
type Kind = keyof typeof plants;
const palette = {
  grass: ['#6d7a45', '#8a8a52', '#59693c', '#a3965c'],
  shrub: ['#4c6635', '#5d7439', '#6b7f43', '#4a5c36'],
  bloom: ['#e2c06c', '#d9d3b4'],
  fern: ['#ffffff'],
};

function stoneFinish(source: T.MeshStandardMaterial, tide: { value: number }) {
  // Normal in red and green, roughness in blue, like the wharf planks.
  const material = new T.MeshStandardMaterial({ map: source.map, normalMap: source.normalMap });
  // Green points up the image. glTF images run down.
  material.normalScale.set(1, -1);
  material.map!.anisotropy = 4;
  material.defines = { ...material.defines, USE_PACKED_NORMALMAP: '' };
  material.customProgramCacheKey = () => 'fulford-bank';
  finishes.set(material, { type: 'bank', tide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tide = tide;
    shader.vertexShader = 'varying float bankHeight;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nbankHeight=(modelMatrix*instanceMatrix*vec4(transformed,1.)).y;',
    );
    shader.fragmentShader = 'uniform float tide; varying float bankHeight;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        // Weed and black lichen reach the highest tide. The film of water follows this one.
        float ragged=bankHeight+(diffuseColor.g-.2)*1.6;
        float bare=smoothstep(-.3,1.15,ragged), dry=smoothstep(.08,.5,ragged-tide);
        #include <color_fragment>
        diffuseColor.rgb*=mix(vec3(.43,.47,.33),vec3(1.),bare)*mix(.6,1.,dry);`)
      .replace('#include <roughnessmap_fragment>',
        'float roughnessFactor=mix(.4,texture2D(normalMap,vNormalMapUv).b,dry);');
  };
  return material;
}

// Each scan has three versions. How far from the eye to use each, in metres.
const ranges = [15, 48, Infinity];

// Swap the faceted stones around the harbour for the scans that build-bank.mjs
// settled on the same shore. The village keeps its own until these are ready.
export async function loadBank(loader: GLTFLoader, village: T.Object3D, refresh: () => void) {
  const { scene } = await loader.loadAsync(new URL('./bank.glb', import.meta.url).href);
  const rock = village.getObjectByName('Finish_rock') as T.Mesh<T.BufferGeometry, T.Material>;
  const { slope, line } = shoreline(rock.geometry);
  const near = new T.Group();
  near.name = 'bank';
  const tide = { value: 0 };

  // Behind the stones, the original slope and a core that carries it below low water.
  const bare = new T.BufferGeometry();
  for (const key of ['position', 'color']) bare.setAttribute(key, rock.geometry.getAttribute(key));
  bare.setIndex(slope);
  const core = scene.getObjectByName('core') as T.Mesh;
  for (const mesh of [new T.Mesh(bare, rock.material), new T.Mesh(core.geometry, rock.material)]) {
    mesh.name = 'bank ground';
    mesh.receiveShadow = true;
    near.add(mesh);
  }

  const sources = ['boulder3', 'boulder4', 'boulder5', 'boulder6'].map((name) => scene.getObjectByName(name) as T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>);
  // The bare headland to the west has none.
  const extent = new T.Box3(), at = new T.Vector3();
  for (const { instanceMatrix: { array } } of sources)
    for (let i = 12; i < array.length; i += 16) extent.expandByPoint(at.fromArray(array, i));
  const reach = extent.getBoundingSphere(new T.Sphere());
  reach.radius += 2;
  const finish = stoneFinish(sources[0].material, tide);
  const tint = new T.Color();
  const heaps = sources.map((source) => {
    const versions = [source, ...[1, 2].map((n) => scene.getObjectByName(source.name + '_' + n) as T.Mesh)];
    const tints = new Float32Array(source.count * 3);
    for (let i = 0; i < source.count; i++) {
      // Mostly light and dark, with a little warm and cool.
      const a = (i * 0.61803) % 1, b = (i * 0.75488) % 1;
      tint.setRGB(1 + 0.05 * (b - 0.5), 1, 1 - 0.12 * (b - 0.5)).multiplyScalar(0.78 + 0.42 * a).toArray(tints, i * 3);
    }
    const meshes = versions.map(({ geometry }) => {
      const mesh = new T.InstancedMesh(geometry, finish, source.count);
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(tints.length), 3);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.boundingSphere = reach;
      near.add(mesh);
      return mesh;
    });
    return { poses: source.instanceMatrix.array, tints, meshes };
  });

  for (const [kind, { geometry, material }] of Object.entries(plants) as [Kind, { geometry: T.BufferGeometry; material: T.Material }][]) {
    const { count, instanceMatrix } = scene.getObjectByName(kind) as T.InstancedMesh;
    const mesh = new T.InstancedMesh(geometry, material, count), shades = palette[kind];
    mesh.instanceMatrix = instanceMatrix;
    for (let i = 0; i < count; i++)
      mesh.setColorAt(i, tint.set(shades[(i * 7) % shades.length]).multiplyScalar(0.8 + (i % 11) * 0.036));
    mesh.castShadow = kind === 'shrub';
    mesh.receiveShadow = true;
    // Shrubs stand in for the old hedge at any distance. The rest is too small to see far off.
    mesh.name = 'bank ' + kind;
    (kind === 'shrub' ? village : near).add(mesh);
  }
  // This replaces the even row that coast.py set along the crown.
  const matrix = new T.Matrix4();
  for (const kind of ['grass', 'shrub']) {
    const mesh = village.getObjectByName(kind) as T.InstancedMesh;
    let kept = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const { out } = offshore(line, matrix.elements[12], matrix.elements[14]);
      if (out > -1.55 && out < 1) continue;
      mesh.setMatrixAt(kept, matrix);
      mesh.getColorAt(i, tint);
      mesh.setColorAt(kept++, tint);
    }
    mesh.count = kept;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
  village.add(near);

  const from = new T.Vector3(Infinity);
  near.visible = false;
  return (eye: T.Vector3, level: number) => {
    tide.value = level;
    // From higher up the two banks look alike, and the original draws far less.
    const close = eye.distanceTo(reach.center) < reach.radius + (near.visible ? 170 : 160);
    if (close !== near.visible) {
      near.visible = close;
      rock.visible = !close;
      refresh();
    }
    if (!close || eye.distanceTo(from) < 2.5) return;
    from.copy(eye);
    for (const { poses, tints, meshes } of heaps) {
      for (const mesh of meshes) mesh.count = 0;
      for (let i = 0; i < tints.length / 3; i++) {
        const k = i * 16, distance = Math.hypot(poses[k + 12] - eye.x, poses[k + 13] - eye.y, poses[k + 14] - eye.z);
        const mesh = meshes[ranges.findIndex((range) => distance < range)], n = mesh.count++;
        for (let j = 0; j < 16; j++) mesh.instanceMatrix.array[n * 16 + j] = poses[k + j];
        for (let j = 0; j < 3; j++) mesh.instanceColor!.array[n * 3 + j] = tints[i * 3 + j];
      }
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }
  };
}
