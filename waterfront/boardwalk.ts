import * as T from 'three';
import { fronts, local } from '../downtown/layout.ts';
import { streetMaterials } from '../downtown/street-materials.ts';
import type { Model } from '../model.ts';

// The rear elevation faces the water. Its local X points towards the bend.
const shop = fronts.find(f => f.style === 'hardware')!;
function terrace(x: number, z: number) {
  const p = local(shop, -5.89 - x, -36.56 - z);
  return new T.Vector2(p.x, p.z);
}
const half = 23.61 / 2;
export const boardwalkPath = [new T.Vector2(38, 398), new T.Vector2(78, 399), terrace(half, 5.58)];
const [shore, bend, landing] = boardwalkPath;

// Cross sections in metres. Extend both sides of the turn to the same mitre.
// At the other end, cut the last course parallel to the edge of the terrace.
const normal = (a: T.Vector2, b: T.Vector2) => new T.Vector2(b.y - a.y, a.x - b.x).normalize();
const first = normal(shore, bend), second = normal(bend, landing);
const mitre = first.clone().add(second).divideScalar(1 + first.dot(second));
const edge = terrace(half, 6.58).sub(landing);
function side(offset: number) {
  return [first, mitre, edge].map((n, i) => boardwalkPath[i].clone().addScaledVector(n, offset));
}

// Match the cap of the existing cable rail outside Dragonfly.
const level = 4.17;
const cap = level + 1.121 + 0.093 / 2;
const spanCount = boardwalkPath.length - 1;

// Use the same village batches as the neighbouring wharf for the framing.
// Wide caps, two horizontal rails and through bolts follow Ganges timber railings.
export function boardwalkFrame(model: Model) {
  for (let i = 0; i < spanCount; i++) {
    const a = boardwalkPath[i], b = boardwalkPath[i + 1];
    const dir = b.clone().sub(a).normalize();
    const overrun = Math.abs(mitre.dot(dir)) * 2;
    const start = i === 0 ? a : a.clone().addScaledVector(dir, -overrun);
    const end = i === 0 ? b.clone().addScaledVector(dir, overrun) : b;
    model.beam(start.toArray(), end.toArray(), 3.79, 3.85, 0.67, '#604730');
    for (const k of [-1, 1]) {
      const line = side(1.81 * k), left = line[i], right = line[i + 1];
      const length = left.distanceTo(right), bays = Math.ceil(length / 2.55);
      const yaw = Math.atan2(right.x - left.x, right.y - left.y);
      const beam = (y: number, w: number, h: number, color: string) =>
        model.beam(left.toArray(), right.toArray(), y, w, h, color);
      beam(3.89, 0.31, 0.49, '#805839');
      const fascia = side(k * 1.965);
      model.beam(fascia[i].toArray(), fascia[i + 1].toArray(), 4.077, 0.069, 0.186, '#926846');
      beam(cap - 0.047, 0.226, 0.094, '#b19069');
      for (const y of [4.47, 4.85]) beam(y, 0.084, 0.138, '#956941');
      // Fill the return beside the shed, leaving the whole walkway clear.
      if (i === spanCount - 1) {
        const finish = terrace(half, k === 1 ? 7.68 : 0.1);
        model.beam(right.toArray(), finish.toArray(), cap - 0.049, 0.177, 0.09, '#b19069');
        for (const y of [4.47, 4.85]) model.beam(right.toArray(), finish.toArray(), y, 0.084, 0.138, '#956941');
        if (k === -1) {
          for (const z of [0.15, 1.96]) {
            const post = terrace(half, z);
            model.box(post.x, 4.69, post.y, 0.157, 1.11, 0.157, '#735139', shop.angle);
          }
        }
      }
      for (let j = i; j <= bays; j++) {
        const p = left.clone().lerp(right, j / bays);
        model.box(p.x, 4.65, p.y, 0.157, 1.19, 0.157, '#735139', yaw);
        model.box(p.x, cap - 0.132, p.y, 0.208, 0.078, 0.194, '#583f31', yaw);
        if (!(j % 2) || j === bays) {
          model.post(p.x, -0.67, p.y, 0.355, 9.4, '#4d4033');
          model.post(p.x, 3.61, p.y, 0.368, 0.11, '#353c38');
        }
        for (const y of [4.47, 4.85]) {
          const u = p.x - k * Math.cos(yaw) * 0.082, v = p.y + k * Math.sin(yaw) * 0.082;
          model.box(u, y, v, 0.015, 0.058, 0.058, '#3d3930', yaw);
          model.box(u, y, v, 0.034, 0.027, 0.027, '#aaa590', yaw);
        }
      }
    }
  }
}

// One indexed mesh for the entire walking surface and both handrails. Each
// board samples one of the five strips of the timber tile with a different
// lengthwise offset. Keep the gaps in the map so no light leaks through.
export function boardwalkDeck(level: number) {
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = [];
  function run(a: T.Vector2, b: T.Vector2, c: T.Vector2, d: T.Vector2, count: number, height: number, tint: string) {
    const base = new T.Color(tint);
    for (let i = 0; i < count; i++) {
      const index = positions.length / 3;
      const seed = Math.sin((index + 1) * 43.17);
      const strip = Math.floor((seed * 0.5 + 0.5) * 4.999);
      const tone = base.clone().multiplyScalar(0.94 + 0.11 * Math.sin(index * 0.39));
      for (const j of [0, 1]) {
        const t = (i + j) / count;
        const start = a.clone().lerp(b, t), end = c.clone().lerp(d, t);
        positions.push(start.x, height, start.y, end.x, height, end.y);
        const u = (strip + j) / 5;
        uv.push(u, seed, u, seed + start.distanceTo(end) / 1.8);
        colors.push(...tone.toArray(), ...tone.toArray());
      }
      indices.push(index, index + 2, index + 1, index + 1, index + 2, index + 3);
    }
  }
  const y = level + 0.007;
  const left = side(-2), right = side(2);
  for (let i = 0; i < spanCount; i++) {
    const count = Math.round(boardwalkPath[i].distanceTo(boardwalkPath[i + 1]) / 0.166);
    run(left[i], left[i + 1], right[i], right[i + 1], count, y, '#e3d3c4');
    for (const k of [-1, 1]) {
      const a = side(1.81 * k + 0.113), b = side(1.81 * k - 0.113);
      run(a[i], b[i], a[i + 1], b[i + 1], 1, cap + 0.006, '#e6d3bb');
    }
  }
  run(terrace(half, -0.12), terrace(-half, -0.12), terrace(half, 7.76), terrace(-half, 7.76),
    Math.ceil(2 * half / 0.174), y, '#f4e1cf');
  run(terrace(-11.825, 7.59), terrace(-11.825, 7.77), terrace(11.825, 7.59), terrace(11.825, 7.77),
    1, level + 1.174, '#ead6bc');
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, timber(false));
  mesh.name = 'Mouat’s timber boardwalk';
  mesh.receiveShadow = true;
  return mesh;
}

function timber(painted: boolean) {
  const material = new T.MeshStandardMaterial({
    vertexColors: !painted,
    // At harbour scale the deck and its supporting beams can share a depth value.
    polygonOffset: !painted,
    polygonOffsetUnits: -2,
    // Linear-light average of the plank map, encoded back to sRGB.
    color: painted ? '#ffffff' : '#a99675',
    normalScale: new T.Vector2().setScalar(painted ? 0.5 : 1),
  });
  // Tatami normals use RG, with roughness in B. Three reconstructs normal Z.
  material.defines = { ...material.defines, USE_PACKED_NORMALMAP: '' };
  material.customProgramCacheKey = () => painted ? 'painted-clapboard' : 'boardwalk';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      T.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g', 'texelRoughness.b'));
    if (!painted) return;
    // Clapboard instances are stretched to length along local X. Sample along
    // the fibres in metres, picking a different strip for each course.
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      float row = floor(instanceMatrix[3].y * 8.);
      vec2 grain = vec2((mod(row, 5.) + 0.5 + position.y * 0.94) / 5.,
                         position.x * length(instanceMatrix[0].xyz) / 1.8 + row * 0.37);
      #ifdef USE_MAP
        vMapUv = grain;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = grain;
        vRoughnessMapUv = grain;
      #endif
    `);
    // Retain the painted colours, letting only a little grain show through.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef USE_MAP
        float fibre = texture2D(map, vMapUv).g;
        diffuseColor.rgb *= 0.80 + fibre * 0.38;
      #endif
    `);
  };
  return material;
}

export function boardwalk(
  scene: T.Scene,
  ground: (x: number, z: number) => number,
  refresh: () => void,
  siding: T.BufferGeometry,
) {
  const streets = streetMaterials(scene);
  const paint = timber(true);
  const walls = scene.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh && o.geometry === siding);
  const mesh = boardwalkDeck(Math.max(level, ground(shop.x, shop.z) + 0.07));
  const bounds = new T.Box3().setFromObject(mesh);
  const material = mesh.material;
  const plain = walls[0]?.material;
  // Keep the deck over its darker supporting beams at every distance.
  let nearWalls = false;
  scene.add(mesh);
  let requested = false;
  return (eye: T.Vector3, warm = false) => {
    const distance = bounds.distanceToPoint(eye);
    nearWalls = distance < 150;
    for (const wall of walls) wall.material = nearWalls && paint.map ? paint : plain;
    if (requested || (!warm && distance > 110 && !streets.near(eye))) return;
    requested = true;
    const loader = new T.TextureLoader();
    const color = loader.load(new URL('../marina/dock-planks-color.webp', import.meta.url).href, () => {
      streets.colour(color);
      paint.map = material.map = color;
      paint.needsUpdate = true;
      if (nearWalls) for (const wall of walls) wall.material = paint;
      material.color.set('#ffffff');
      material.needsUpdate = true;
      refresh();
    });
    color.colorSpace = T.SRGBColorSpace;
    const surface = loader.load(new URL('../marina/dock-planks-surface.webp', import.meta.url).href, () => {
      streets.relief(surface);
      paint.roughnessMap = paint.normalMap = surface;
      paint.needsUpdate = true;
      material.roughnessMap = material.normalMap = surface;
      material.needsUpdate = true;
      refresh();
    });
    for (const map of [color, surface]) {
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = 8;
    }
  };
}
