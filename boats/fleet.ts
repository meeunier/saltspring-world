import { BoatLod, boatDither, type BoatView, type DetailSlot, type Level } from './lod.ts';
import * as T from 'three';
import { boatLoader } from './load.ts';
import { fleet, type Design } from '@boat-catalog/map-fleet';
import { brush } from '../pigment.ts';
import type { Mooring } from './field.ts';

// One draw per design and distance. Only the topsides and canvas change
// between instances. Keep the package's baked colours on all other fittings.
const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
paint.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'attribute float _finish; attribute vec3 cover;\n' +
    shader.vertexShader.replace(
      '#include <color_vertex>',
      `
      vColor = vec4(_finish > 1.5 ? cover : _finish > 0.5 ? instanceColor : color, 1.);
    `,
    );
};
brush(paint, 'detail');
paint.customProgramCacheKey = () => 'boat-catalog';
boatDither(paint);

// The overview is required for the first frame. Keep a JS decoder available
// for browsers where WebAssembly is disabled or blocked by policy.
async function decoder() {
  try {
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    if (MeshoptDecoder.supported) {
      await MeshoptDecoder.ready;
      return MeshoptDecoder;
    }
  } catch {
    // A browser may expose WebAssembly but reject module compilation.
  }
  // The reference decoder ships in meshoptimizer without a package export.
  const { MeshoptDecoder } = await import('../node_modules/meshoptimizer/meshopt_decoder_reference.js');
  return MeshoptDecoder;
}

export async function loadModels(url: string, signal?: AbortSignal) {
  const meshopt = await decoder();
  const { scene } = await boatLoader(signal).setMeshoptDecoder(meshopt).loadAsync(url);
  scene.updateMatrixWorld();
  const models = new Map<string, T.BufferGeometry>();
  scene.traverse((part) => {
    if (!(part instanceof T.Mesh)) return;
    const shape = part.geometry;
    const pos = shape.getAttribute('position');
    const metres = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) metres.setXYZ(i, pos.getX(i), pos.getY(i), pos.getZ(i));
    shape.setAttribute('position', metres);
    shape.applyMatrix4(part.matrixWorld);
    shape.computeVertexNormals();
    models.set(part.name, shape);
  });
  return models;
}

type Wave = (x: number, z: number) => number;
type Site = Pick<Mooring, 'x' | 'z' | 'hull' | 'cover' | 'yaw'>;
export type Placement = Site & { key: Design };
export function fleetInstances(source: T.BufferGeometry, capacity: number) {
  const shape = new T.BufferGeometry().setIndex(source.index);
  for (const name of ['position', 'normal', 'color', '_finish'])
    shape.setAttribute(name, source.getAttribute(name));
  const cover = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  shape.setAttribute('cover', cover);
  const coverage = new T.InstancedBufferAttribute(new Float32Array(capacity), 1);
  shape.setAttribute('coverage', coverage);
  const mesh = new T.InstancedMesh(shape, paint, capacity);
  mesh.visible = false;
  return { mesh, cover, coverage };
}

// Share decoded buffers across moving and moored batches. Instance colours,
// transforms and dither masks belong to each batch separately.
function batch(parent: T.Group, key: Design, sites: Site[]) {
  const boats = sites.map((site) => ({
    ...site,
    rocking: false,
    matrix: new T.Matrix4().makeRotationY(site.yaw).setPosition(site.x, 0, site.z),
    colour: new T.Color(site.hull),
    cloth: new T.Color(site.cover),
    lod: new BoatLod(),
    mask: [0, 0, 0],
  }));
  const draws: ReturnType<typeof fleetInstances>[] = [];
  function add(shape: T.BufferGeometry, level: Level) {
    const draw = fleetInstances(shape, sites.length);
    draw.mesh.name = fleet[key].name + ['', ' · mid', ' · detail'][level];
    draw.mesh.userData.boatLabel = fleet[key].name;
    draw.mesh.userData.boatDetail = 'Illustrative boat';
    draw.mesh.receiveShadow = level > 0;
    draws[level] = draw;
    parent.add(draw.mesh);
  }

  const rotation = new T.Euler();
  function update(view: BoatView, tide: number, middle: DetailSlot, close: DetailSlot, moving?: T.Vector3, wave?: Wave) {
    let changed = false;
    for (const boat of boats) {
      const { x, z } = moving ?? boat;
      const hull = view.project(x, tide + (moving?.y ?? 0), z, fleet[key].length);
      view.queue.preload(hull, middle, close, view.destination(x, z, fleet[key].length, !!moving));
      boat.lod.update(hull.pixels, !!draws[1], !!draws[2], view.now, view.reduced || !hull.visible);
      if (!moving && hull.visible && (wave || boat.rocking)) {
        // Sample across the waterplane. Retain the berth and yaw, and
        // damp the response so a short wave cannot tip a long hull.
        const { length, beam } = fleet[key];
        const a = length * .29, b = beam * .38;
        const dx = Math.sin(boat.yaw), dz = Math.cos(boat.yaw);
        const fore = wave?.(x + dx * a, z + dz * a) ?? 0;
        const aft = wave?.(x - dx * a, z - dz * a) ?? 0;
        const right = wave?.(x + dz * b, z - dx * b) ?? 0;
        const left = wave?.(x - dz * b, z + dx * b) ?? 0;
        const rocking = !!(fore || aft || right || left);
        if (rocking || boat.rocking) {
          rotation.set(.32 * (aft - fore) / a, boat.yaw, .32 * (right - left) / b, 'YXZ');
          boat.matrix.makeRotationFromEuler(rotation).setPosition(x, (fore + aft + right + left) / 4, z);
          boat.rocking = rocking;
          changed = true;
        }
      }
      for (const level of levels) {
        const weight = hull.visible ? boat.lod.coverage(level) : 0;
        if (boat.mask[level] !== weight) changed = true;
        boat.mask[level] = weight;
      }
    }
    if (!changed) return;
    for (const level of levels) {
      if (!draws[level]) continue;
      const { mesh, cover, coverage } = draws[level];
      mesh.count = 0;
      for (const boat of boats) {
        if (!boat.mask[level]) continue;
        const i = mesh.count++;
        mesh.setMatrixAt(i, boat.matrix);
        mesh.setColorAt(i, boat.colour);
        cover.setXYZ(i, boat.cloth.r, boat.cloth.g, boat.cloth.b);
        coverage.setX(i, boat.mask[level]);
      }
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
      cover.needsUpdate = coverage.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  return { add, update };
}

const levels = [0, 1, 2] as const;

// The launch and the moored trawlers share a single download. The launch's
// batch stays in its moving frame so passage.ts still controls the entire pose.
export function fleetDetail(
  floats: T.Group,
  sites: Placement[],
  launch: T.Group,
  shapes: Map<string, T.BufferGeometry>,
  load = loadModels,
) {
  const updates: ((view: BoatView, wave?: Wave) => void)[] = [];
  for (const key of Object.keys(fleet) as Design[]) {
    const places = sites.filter((p) => p.key === key);
    const moored = places.length ? batch(floats, key, places) : undefined;
    const moving =
      key === 'banks'
        ? batch(launch, key, [{ x: 0, z: 0, yaw: 0, hull: '#faf8eb', cover: '#194467' }])
        : undefined;
    function add(shape: T.BufferGeometry, level: Level) {
      moored?.add(shape, level);
      moving?.add(shape, level);
    }
    function slot(url: string, level: Level) {
      return {
        load: async (signal: AbortSignal) => {
          const shape = (await load(url, signal)).get(key);
          if (!shape) throw Error('Missing boat: ' + key);
          add(shape, level);
        },
      };
    }
    const overview = shapes.get(key);
    if (!overview) throw Error('Missing overview: ' + key);
    add(overview, 0);
    const middle = slot(fleet[key].mid, 1);
    const close = slot(fleet[key].url, 2);
    updates.push((view, wave) => {
      moored?.update(view, floats.position.y, middle, close, undefined, wave);
      moving?.update(view, floats.position.y, middle, close, launch.parent!.position);
    });
  }
  return (view: BoatView, wave?: Wave) => {
    for (const update of updates) update(view, wave);
  };
}
