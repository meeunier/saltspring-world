import { brush } from './pigment';
import { nativeTree } from './study/native';
import {
  alder, oak, redcedar,
  nativeFir,
  nativeArbutus,
  arbutusBark,
  firBark,
  cedar,
  broadleaf,
  shrub,
  bloom,
  grass,
} from './planting';
import { fir, maple } from './foliage';
import * as T from 'three';

let specimens: ReturnType<typeof nativeTree>[] | undefined;
function treeModels() {
  return specimens ??= [
    nativeTree('douglas', 191),
    nativeTree('douglas', 784),
    nativeTree('arbutus', 472),
    nativeTree('arbutus', 918),
  ];
}
let seed = 1981;
export function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
export const pick = <A>(items: A[]) => items[Math.floor(random() * items.length)];
export type Point = [number, number];
const cube = new T.BoxGeometry();
cube.userData.structure = true;
const pole = new T.CylinderGeometry(0.5, 0.5, 1, 8);
const stone = new T.DodecahedronGeometry(0.5);
export const surfaces = brush(new T.MeshLambertMaterial(), 'detail');
export const bulbs = new T.MeshBasicMaterial();
const fabric = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.91,
});
const pose = new T.Object3D();
// Instance colours are read only until copied into the GPU attribute.
const palette = new Map<string, T.Color>();

export const evergreens = ['#29554d', '#39674e', '#476a4d', '#284b48', '#3c6046', '#345e49', '#587451'];
export class Model {
  private batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>();
  private windows = new T.BoxGeometry();
  add(
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    yaw = 0,
    pitch = 0,
    roll = 0,
  ) {
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(pitch, yaw, roll, 'YXZ');
    pose.updateMatrix();
    if (!this.batches.has(shape)) this.batches.set(shape, []);
    let tint = palette.get(color);
    if (!tint) palette.set(color, (tint = new T.Color(color)));
    this.batches.get(shape)!.push({ matrix: pose.matrix.clone(), color: tint });
  }
  box(...args: Dimensions) {
    this.add(cube, ...args);
  }
  grass(...args: Dimensions) {
    this.add(grass.geometry, ...args);
  }
  shrub(...args: Dimensions) {
    this.add(shrub.geometry, ...args);
  }
  flower(...args: Dimensions) {
    this.add(bloom.geometry, ...args);
  }
  rock(...args: Dimensions) {
    this.add(stone, ...args);
  }
  light(...args: Dimensions) {
    this.add(this.windows, ...args);
  }
  post(x: number, y: number, z: number, w: number, h: number, color: string) {
    this.add(pole, x, y, z, w, h, w, color);
  }
  beam([x, z]: Point, [u, v]: Point, y: number, width: number, height: number, color: string) {
    this.box(
      (x + u) / 2,
      y,
      (z + v) / 2,
      width,
      height,
      Math.hypot(u - x, v - z),
      color,
      Math.atan2(u - x, v - z),
    );
  }
  tree(
    x: number,
    y: number,
    z: number,
    h: number,
    near: boolean,
    deciduous = false,
    species?: 'arbutus' | 'douglas',
  ) {
    const broad = deciduous || random() < 0.19;
    // Keep the same number of random samples regardless of the local
    // palette so adding detail here never moves trees elsewhere in town.
    const estate = near && x > -148 && x < 103 && z > -413 && z < -111;
    const autumn = estate ? '#9e713a' : '#ba8437';
    const gold = estate ? '#8b8a46' : '#a19349';
    const tint = broad
      ? pick([autumn, '#819152', '#74874b', gold, '#617844', '#8e6738'])
      : pick(evergreens);
    const w = h * (broad ? 0.82 + 0.07 * Math.sin(x * 7 + z) : 0.4 + random() * 0.19);
    const yaw = x * 17 + z;
    if (species) {
      this.specimen(species, x, y, z, h);
      return;
    }
    const crown = near ? (broad ? broadleaf : cedar) : broad ? maple : fir;
    this.add(crown.geometry, x, y + h * 0.5, z, w, h, w, tint, yaw);
  }
  specimen(species: 'arbutus' | 'douglas', x: number, y: number, z: number, h: number, width?: number) {
    const yaw = x * 17 + z;
    const conifer = species === 'douglas';
    const tree = treeModels()[(conifer ? 0 : 2) + (Math.sin(x * 137 + z * 71) > 0 ? 1 : 0)];
    const spread = width ?? h * (conifer ? 0.49 : 0.86);
    const tone = conifer ? (x < 0 ? '#426344' : '#345749') : x < 0 ? '#5d7734' : '#526b37';
    this.add(tree.geometry, x, y + h * 0.5, z, spread, h, spread, tone, yaw);
  }
  // Combine repeated parts from many local shop frames into world-space draws.
  appendTo(target: Model, matrix: T.Matrix4) {
    for (const [shape, instances] of this.batches) {
      const key = shape === this.windows ? target.windows : shape;
      if (!target.batches.has(key)) target.batches.set(key, []);
      const batch = target.batches.get(key)!;
      for (const item of instances) {
        item.matrix.premultiply(matrix);
        batch.push(item);
      }
    }
    this.batches.clear();
  }
  bake(parent: T.Object3D, shadow = true) {
    for (const [shape, instances] of this.batches) {
      const lit = shape === this.windows;
      const specimen = specimens?.find((p) => p.geometry === shape);
      const foliage = specimen
        ? specimen.species === 'douglas'
          ? cedar
          : broadleaf
        : shape === redcedar ? cedar
        : shape === oak || shape === alder ? broadleaf
        : [fir, maple, cedar, broadleaf, shrub, bloom, grass].find((p) => shape === p.geometry);
      const distant = foliage === cedar ? fir : foliage === broadleaf ? maple : null;
      // Cull distant vegetation in blocks instead of drawing the entire forest on every close-up.
      const batches =
        distant || instances.length > 1500
          ? Object.values(
              Object.groupBy(instances, ({ matrix }) => {
                const size = distant || foliage === grass ? 109 : foliage ? 485 : 450;
                return Math.floor(matrix.elements[12] / size) + ',' + Math.floor(matrix.elements[14] / size);
              }),
            )
          : [instances];
      for (const batch of batches) {
        if (!batch) continue;

        const mesh = new T.InstancedMesh(
          shape,
          specimen
            ? foliage === cedar
              ? nativeFir
              : nativeArbutus
            : (foliage?.material ?? (lit ? bulbs : shape.userData.canvas ? fabric : surfaces)),
          batch.length,
        );
        if (foliage === fir || foliage === maple) {
          mesh.userData.coarse = (foliage === fir ? fir : maple).distant;
          mesh.userData.switchAt = 400;
        } else if (!foliage || foliage === shrub || foliage === bloom) {
          if (!shape.boundingBox) shape.computeBoundingBox();
          const size = shape.boundingBox!.getSize(new T.Vector3());
          const scale = new T.Vector3();
          const tiers: (typeof batch)[] = [[], [], []];
          for (const item of batch) {
            scale.setFromMatrixScale(item.matrix).multiply(size);
            const { x, y, z } = scale;
            const wide = Math.max(x, y, z);
            const span = Math.max(Math.min(x, y), Math.min(y, z), Math.min(z, x));
            const tier = wide > 4 || span > 0.65 ? 0 : wide > 1.45 || span > 0.23 ? 1 : 2;
            tiers[tier].push(item);
          }
          if (tiers[0].length < batch.length) {
            mesh.userData.counts = [batch.length, tiers[0].length + tiers[1].length, tiers[0].length];
            let index = 0;
            for (const tier of tiers) for (const item of tier) batch[index++] = item;
          }
        }
        batch.forEach(({ matrix, color }, i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, color);
        });
        if (!foliage && !shape.userData.vehicle && (shape === cube || shape === pole || shape === stone || lit))
          mesh.userData.rigidBatch = true;
        mesh.userData.tree = !!distant || foliage === fir || foliage === maple;
        mesh.userData.groundCover = foliage === grass || foliage === bloom;
        mesh.receiveShadow = shadow && !lit;
        mesh.castShadow = mesh.receiveShadow && foliage !== grass && foliage !== bloom;
        if (specimen) {
          const trunk = new T.InstancedMesh(specimen.wood, foliage === cedar ? firBark : arbutusBark, 0);
          trunk.count = mesh.count;
          trunk.instanceMatrix = mesh.instanceMatrix;
          trunk.receiveShadow = trunk.castShadow = shadow;
          mesh.add(trunk);
        }
        if (distant || foliage === grass) {
          if (distant) mesh.receiveShadow = false;
          // Switch the whole stand together. Both levels share instance buffers.
          mesh.computeBoundingSphere();
          const lod = new T.LOD();
          lod.position.copy(mesh.boundingSphere!.center);
          mesh.position.copy(lod.position).negate();
          lod.addLevel(mesh, 0);
          if (distant) {
            const far = new T.InstancedMesh(distant.geometry, distant.material, 0);
            far.count = mesh.count;
            far.userData.coarse = distant.distant;
            far.userData.switchAt = 400;
            far.position.copy(mesh.position);
            far.instanceMatrix = mesh.instanceMatrix;
            far.instanceColor = mesh.instanceColor;
            far.castShadow = shadow;
            far.receiveShadow = false;
            // Neighbouring stands and species change at different distances.
            // Hysteresis prevents flicker when the camera stops at a boundary.
            lod.addLevel(far, 143 + 15 * Math.sin(lod.position.x + lod.position.z), 0.1);
          } else lod.addLevel(new T.Group(), 160, 0.08);
          parent.add(lod);
        } else parent.add(mesh);
      }
    }
    this.batches.clear();
  }
}
type Dimensions = [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
  yaw?: number,
  pitch?: number,
  roll?: number,
];
