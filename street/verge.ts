import * as T from 'three';
import { insideFront } from '../downtown/layout.ts';
import type { Obstacles } from '../obstacles.ts';
import { projection, service, type Network } from '../roads/network.ts';
import { habitat } from '../vegetation/habitat.ts';
import { fernMaterial, loadWoodland, shrub } from '../planting.ts';
import { swordFern } from '../study/native.ts';

// Real blades around a visitor at street level: mown lawns, rough verges along
// the pavement and ferns under the trees. One square of ground at a time is
// planted as the visitor moves, always the same way for the same square.
type Height = (x: number, z: number) => number;
const few = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const square = 5, reach = few ? 17 : 26, tufts = few ? 130 : 190;
const coverPerCell = 5;

function tuft(seed: number, blades: number) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [];
  for (let i = 0; i < blades; i++) {
    const turn = i * 2.4 + random(), x = Math.cos(turn), z = Math.sin(turn);
    const root = 0.05 + random() * 0.5, bend = 0.08 + random() * 0.4;
    const width = 0.011 + random() * 0.012, height = 0.55 + random() * 0.5, tone = 0.7 + random() * 0.5;
    const straw = random() < 0.16, base = position.length / 3;
    for (const t of [0, 0.5, 1]) {
      const out = root + bend * t * t, w = width * (1 - t * 0.4);
      for (const side of t === 1 ? [0] : [-1, 1]) {
        position.push(out * x - side * w * z, t * height - 0.05, out * z + side * w * x);
        normal.push(0.35 * x, 1, 0.35 * z);
        const light = (0.34 + 0.95 * t) * tone;
        color.push(light * (straw ? 1.75 : 1), light * (straw ? 1.25 : 1), light * (straw ? 1.2 : 1));
      }
    }
    index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const shape = new T.BufferGeometry();
  shape.setIndex(index);
  shape.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  shape.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  return shape;
}

function hash(i: number, j: number) {
  let seed = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0;
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function verge(
  scene: T.Object3D,
  invalidate: () => void,
  blades: boolean,
  terrain: { surface: T.Material; meshHeight: Height; obstacles: Obstacles; streets: Network },
  // What grows away from the village, if anything. The village reads its own canvas.
  cover?: (x: number, z: number) => 'woods' | 'grass' | undefined,
) {
  const { meshHeight, obstacles, streets } = terrain;
  // Squares that can come within reach of the eye. Bare ones take no slot.
  let needsWoodland = false;
  const cells = new Map<string, { i: number; j: number; slot: number }>();
  const far = Math.ceil(reach / square), within = reach / square + 1.3;
  const ring: [number, number][] = [];
  for (let i = -far; i <= far; i++) for (let j = -far; j <= far; j++) if (Math.hypot(i, j) < within) ring.push([i, j]);
  ring.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const slots = ring.length, used = new Uint8Array(slots);
  let paint: { data: Uint8ClampedArray; size: number } | undefined;
  const time = { value: 0 }, eyeAt = { value: new T.Vector3() };
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.customProgramCacheKey = () => 'verge-grass';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { breeze: time, eyeAt });
    shader.vertexShader = 'uniform float breeze; uniform vec3 eyeAt;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      // Sink the outer blades into the turf instead of ending in a line.
      float standing=1.-smoothstep(${(reach * 0.62).toFixed(1)},${(reach * 0.96).toFixed(1)},distance(root.xz,eyeAt.xz));
      transformed.y=transformed.y*standing-.06*(1.-standing);
      float gust=sin(dot(root.xz,vec2(1.1,.6))-breeze*1.7)+.4*sin(dot(root.xz,vec2(3.7,-2.9))-breeze*3.1);
      transformed.xz+=vec2(.09,.05)*(1.+gust)*pow(max(position.y,0.),2.);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal*=faceDirection;');
  };
  const group = new T.Group();
  group.name = 'Street verge';
  group.userData.ignorePick = true;
  const grass = new T.InstancedMesh(tuft(61, 9), material, blades ? slots * tufts : 0);
  const undergrowth = new T.InstancedMesh(swordFern(), fernMaterial, slots * coverPerCell);
  const brush = new T.InstancedMesh(shrub.geometry, shrub.material, slots * coverPerCell);
  const gone = new T.Matrix4().makeScale(0, 0, 0);
  for (const mesh of [grass, undergrowth, brush]) {
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.userData.ignorePick = mesh.userData.groundCover = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, gone);
    if (blades || mesh !== grass) group.add(mesh);
  }
  if (blades) grass.setColorAt(0, new T.Color());
  const frond = new T.Color('#8f9a80');
  for (let i = 0; i < undergrowth.count; i++) undergrowth.setColorAt(i, frond);
  const salal = new T.Color('#476833'), grape = new T.Color('#657b37');
  const moss = new T.Color('#798442'), lichen = new T.Color('#9caa84');
  brush.setColorAt(0, salal);
  group.visible = false;
  scene.add(group);

  // The village canvas in town.ts covers 1,700 m from (-680, -830).
  function bare(x: number, z: number) {
    if (cover) return !cover(x, z);
    if (!paint) {
      const canvas = (terrain.surface as T.MeshLambertMaterial).map!.image as HTMLCanvasElement;
      paint = { data: canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data, size: canvas.width };
    }
    const i = Math.floor(((x + 680) * paint.size) / 1700), j = Math.floor(((z + 830) * paint.size) / 1700);
    if (i < 0 || j < 0 || i >= paint.size || j >= paint.size) return false;
    const k = (j * paint.size + i) * 4;
    return paint.data[k + 3] > 90 && paint.data[k + 1] <= paint.data[k] + 6;
  }
  const pose = new T.Object3D(), tint = new T.Color();
  const lawn = new T.Color('#5d7a31'), rough = new T.Color('#6f7d3a'), dry = new T.Color('#a0935a'), shade = new T.Color('#41592c');
  // Returns false for a square of pavement, water or floor.
  function plant(slot: number, ci: number, cj: number) {
    const random = hash(ci, cj);
    const cx = (ci + 0.5) * square, cz = (cj + 0.5) * square;
    const site = habitat(cx, cz, meshHeight);
    const rocky = site === 'rock', sunny = site === 'open';
    if (rocky) needsWoodland = true;
    let planted = 0, grown = 0;
    // Skip roofs, decks and water outright.
    for (let i = 0; i < tufts; i++) {
      const x = cx + (random() - 0.5) * square, z = cz + (random() - 0.5) * square;
      const size = random(), hue = random(), turn = random() * 6.283;
      if (!blades && (hue <= 0.93 || grown === coverPerCell)) continue;
      const y = meshHeight(x, z);
      if (y < 1.9 || bare(x, z)) continue;
      if (Math.hypot((x + 92) * 1.12, (z + 373) * 0.88) < 34) continue; // The flock's own pasture.
      // The modelled junction and its planting beds lie above the terrain.
      if (x > -82 && x < 26 && z > 405 && z < 502) continue;
      if (z > 280 && insideFront(x, z, 2.5)) continue;
      let edge = 9;
      for (const s of streets.nearby(x, z)) {
        if (s[6] <= 0) continue;
        const d = projection(s, x, z) - (s[6] > service && x > -236 && x < 134 && z > 155 && z < 646 ? 1.7 : 0);
        edge = Math.min(edge, d);
      }
      if (edge < 0.42 + size * 0.5) continue;
      if (obstacles.supportHeight(x, z, y, 1.4) > y + 0.03) continue;
      const wild = 1 - T.MathUtils.smoothstep(edge, 1.4, 3.4);
      const town = cover ? cover(x, z) === 'grass' : Math.hypot(x, z) < 340 || (x > -440 && x < 240 && z > -240 && z < 720);
      const patch = Math.sin(x * 0.31 + 2 * Math.sin(z * 0.17)) * Math.sin(z * 0.27 - x * 0.09);
      const tall = (cover ? 0.07 : 0) + (town ? 0.075 + 0.05 * size + wild * (0.08 + 0.2 * size) : 0.12 + 0.24 * size);
      if (!town && hue < 0.45) continue;
      pose.position.set(x, y, z);
      pose.rotation.set(0, turn, 0);
      if (blades) {
        const w = 0.24 + size * 0.16 + tall * 0.5;
        pose.scale.set(w, tall, w);
        pose.updateMatrix();
        const at = slot * tufts + planted++;
        grass.setMatrixAt(at, pose.matrix);
        tint.copy(town ? lawn : shade).lerp(rough, wild * 0.8).lerp(dry, T.MathUtils.smoothstep(patch + hue * 0.7, 0.5, 1.5) * 0.75);
        if (!town && (rocky || sunny)) tint.lerp(dry, 0.65);
        grass.setColorAt(at, tint.multiplyScalar(0.78 + hue * 0.36));
      }
      if (!town && grown < coverPerCell && hue > 0.93 && edge > 1.6) {
        // Keep a shared limit across both meshes. Clumps follow the same
        // terrain on both renderers, independent of the optional grass.
        if (sunny && patch < 0.42) continue;
        const at = slot * coverPerCell + grown++;
        const fern = site === 'damp' ? patch > -0.52 : site === 'upland' && patch > 0.68;
        if (fern) {
          needsWoodland = true;
          pose.scale.setScalar(0.73 + size * 0.49 + patch * 0.19);
          pose.updateMatrix();
          undergrowth.setMatrixAt(at, pose.matrix);
          brush.setMatrixAt(at, gone);
        } else {
          // Broad glossy salal patches alternate with lower Oregon grape.
          // Flatten the leaf sprays into moss and lichen on exposed ledges.
          const low = patch < -0.1;
          const h = rocky ? 0.09 : (low ? 0.32 : 0.57) * (0.65 + size);
          const w = 0.69 + size * 0.83;
          pose.scale.set(w, h, w);
          pose.position.y += 0.39 * h;
          pose.updateMatrix();
          brush.setMatrixAt(at, pose.matrix);
          brush.setColorAt(at, rocky ? low ? lichen : moss : low ? grape : salal);
          undergrowth.setMatrixAt(at, gone);
        }
      }
    }
    if (!planted && !grown) return false;
    if (blades) for (let i = planted; i < tufts; i++) grass.setMatrixAt(slot * tufts + i, gone);
    clearCover(slot, grown);
    touch(slot);
    return true;
  }
  function touch(slot: number) {
    if (blades) {
      grass.instanceMatrix.addUpdateRange(slot * tufts * 16, tufts * 16);
      grass.instanceColor!.addUpdateRange(slot * tufts * 3, tufts * 3);
      grass.instanceMatrix.needsUpdate = grass.instanceColor!.needsUpdate = true;
    }
    for (const mesh of [undergrowth, brush]) {
      mesh.instanceMatrix.addUpdateRange(slot * coverPerCell * 16, coverPerCell * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
    brush.instanceColor!.addUpdateRange(slot * coverPerCell * 3, coverPerCell * 3);
    brush.instanceColor!.needsUpdate = true;
  }
  function clearCover(slot: number, start: number) {
    for (let i = start; i < coverPerCell; i++) {
      undergrowth.setMatrixAt(slot * coverPerCell + i, gone);
      brush.setMatrixAt(slot * coverPerCell + i, gone);
    }
  }
  function clear(slot: number) {
    if (blades) for (let i = 0; i < tufts; i++) grass.setMatrixAt(slot * tufts + i, gone);
    clearCover(slot, 0);
    used[slot] = 0;
    touch(slot);
  }
  let ci = NaN, cj = NaN, next = 0;
  return function update(eye: T.Vector3, seconds: number, allowTextures: boolean) {
    const near = eye.y - meshHeight(eye.x, eye.z) < 14;
    group.visible = near;
    if (!near) return;
    time.value = seconds;
    eyeAt.value.copy(eye);
    const i = Math.floor(eye.x / square), j = Math.floor(eye.z / square);
    if (i !== ci || j !== cj) {
      ci = i;
      cj = j;
      next = 0;
      for (const [id, cell] of cells) {
        if (Math.hypot(cell.i - ci, cell.j - cj) < within) continue;
        cells.delete(id);
        if (cell.slot >= 0) clear(cell.slot);
      }
    }
    // Plant the nearest squares first, a few at a time.
    const until = performance.now() + 2.5;
    // Retry after movement or boat loading, even if all cells are ready.
    if (needsWoodland && allowTextures) {
      loadWoodland(invalidate);
      needsWoodland = false;
    }
    if (next >= ring.length) return;
    while (next < ring.length) {
      const [di, dj] = ring[next++], id = ci + di + ',' + (cj + dj);
      if (cells.has(id)) continue;
      const slot = used.indexOf(0), grown = slot >= 0 && plant(slot, ci + di, cj + dj);
      if (grown) used[slot] = 1;
      cells.set(id, { i: ci + di, j: cj + dj, slot: grown ? slot : -1 });
      if (performance.now() > until) break;
    }
    // Low slots fill first, so paved streets draw very little.
    const count = used.lastIndexOf(1) + 1;
    if (blades) grass.count = count * tufts;
    brush.count = undergrowth.count = count * coverPerCell;
    return next < ring.length || (needsWoodland && allowTextures);
  };
}
