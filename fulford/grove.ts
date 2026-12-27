import * as T from 'three';
import { habitat } from '../vegetation/habitat';
import { fir, maple } from '../foliage';
import {
  arbutusBark,
  bloom,
  broadleaf,
  cedar,
  firBark,
  fernMaterial,
  grass,
  loadWoodland,
  nativeArbutus,
  nativeFir,
  shrub,
} from '../planting';
import { nativeTree, swordFern } from '../study/native';

type Kind = 'fir' | 'maple' | 'douglas' | 'arbutus' | 'grass' | 'crimson' | 'shrub' | 'bloom';
type Plant = [Kind, number, number, number, number];
const palette = {
  fir: ['#2e5343', '#3a674b', '#436049', '#244d43', '#465d37'],
  douglas: ['#3e6047', '#304f3c'],
  maple: ['#788c4a', '#9f8741', '#678044', '#7d9346'],
  arbutus: ['#62803e', '#718837'],
  crimson: ['#9d2920', '#85212b', '#782333'],
  shrub: ['#587335', '#729047', '#59673b', '#4d6c3d'],
  grass: ['#728249', '#a59c5d', '#947d3f'],
  bloom: ['#ffbd54', '#ed7954', '#fcdec1', '#c64453'],
};

// The GLB stores roots and heights in decimetres. Keep branches in shared
// instanced buffers so the outlying forest costs eight triangles per tree.
export function plantHarbour(root: T.Object3D, refresh: () => void, ground: (x: number, z: number) => number) {
  const records: Plant[] = JSON.parse(root.getObjectByName('Village_streetscape')!.userData.planting);
  // Continue the planted hillside over the join with the contour mesh.
  // Keep the hand-placed trees and all of the street clearings intact.
  let seed = 313;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 23500; i++) {
    const x = random() * 1860 - 930, z = random() * 1650 - 830;
    const distance = Math.max(-415-x, x-538, -343-z, z-366);
    if (distance < -12 || random() < T.MathUtils.smoothstep(distance, 0, 480)) continue;
    const h = ground(x,z);
    if (h < 4) continue;
    const site = habitat(x, z, ground);
    const mix = random(), size = 145 + random() * 165;
    // Use the same two random draws even where rock breaks up the canopy.
    if ((site === 'rock' || site === 'open') && mix < 0.32) continue;
    const broad = mix > (site === 'damp' ? 0.7 : site === 'upland' ? 0.93 : 0.81);
    records.push([broad ? 'maple' : 'fir', x*10, (h-2)*10, z*10, size]);
  }
  const group = new T.Group();
  group.name = 'Fulford woodland';
  const douglas = nativeTree('douglas', 191);
  const arbutus = nativeTree('arbutus', 472);
  const shapes = {
    fir,
    maple,
    cedar,
    broadleaf,
    grass,
    shrub,
    bloom,
    douglas: { ...douglas, material: nativeFir },
    arbutus: { ...arbutus, material: nativeArbutus },
  };
  const close = new T.Group();
  const distant = new T.Group();
  const batches = new Map<keyof typeof shapes, Plant[]>();
  for (const record of records) {
    const [kind, x, , z] = record;
    const near = Math.hypot(x - 810, z - 910) < 765;
    const key =
      kind === 'crimson'
        ? 'shrub'
        : near && kind === 'fir'
          ? 'cedar'
          : near && kind === 'maple'
            ? 'broadleaf'
            : kind;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(record);
  }
  for (const [key, plants] of batches) {
    const { geometry, material } = shapes[key];
    const mesh = new T.InstancedMesh(geometry, material, plants.length);
    mesh.name = key;
    const pose = new T.Object3D();
    plants.forEach(([kind, x, y, z, size], i) => {
      const h = size / 10;
      const width = h * (kind === 'fir' || kind === 'douglas' ? 0.47 : kind === 'maple' ? 0.8 : 1.04);
      pose.scale.set(width, h, width);
      pose.position.set(x / 10, y / 10 + h * 0.5, z / 10);
      pose.rotation.y = x * 1.71 + z * 0.31;
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      const shades = palette[kind];
      mesh.setColorAt(i, new T.Color(shades[i % shades.length]));
    });
    mesh.castShadow = key !== 'grass' && key !== 'bloom';
    mesh.receiveShadow = key !== 'fir' && key !== 'maple';
    if (key === 'douglas' || key === 'arbutus') {
      const trunk = new T.InstancedMesh(shapes[key].wood, key === 'douglas' ? firBark : arbutusBark, 0);
      trunk.instanceMatrix = mesh.instanceMatrix;
      trunk.count = plants.length;
      trunk.castShadow = trunk.receiveShadow = true;
      mesh.add(trunk);
    }
    if (key === 'cedar' || key === 'broadleaf') {
      // Reuse the transforms for simpler crowns in the overview.
      const far = key === 'cedar' ? fir : maple;
      const stand = new T.InstancedMesh(far.geometry, far.material, 0);
      stand.instanceMatrix = mesh.instanceMatrix;
      stand.instanceColor = mesh.instanceColor;
      stand.count = mesh.count;
      stand.castShadow = true;
      distant.add(stand);
      close.add(mesh);
    } else if (key === 'grass' || key === 'bloom') close.add(mesh);
    else group.add(mesh);
  }
  // Grow sword ferns in the lee of the brambles, clear of the traffic lane.
  const roots = records.filter(
    ([kind, x, , z], i) => kind === 'shrub' && z > 400 && z < 775 && x < 885 && i % 5 === 0,
  );
  const ferns = new T.InstancedMesh(swordFern(), fernMaterial, roots.length);
  const pose = new T.Object3D();
  roots.forEach(([, x, y, z], i) => {
    pose.position.set(x / 10, y / 10 + 0.09, z / 10);
    pose.rotation.y = i * 2.4;
    pose.scale.setScalar(0.72 + (i % 5) * 0.09);
    pose.updateMatrix();
    ferns.setMatrixAt(i, pose.matrix);
  });
  ferns.receiveShadow = true;
  close.add(ferns);
  group.add(close, distant);
  root.add(group);
  return (eye: T.Vector3) => {
    const near = Math.hypot(eye.x - 82, eye.y - 4, eye.z - 85) < (close.visible ? 170 : 155);
    if (near === close.visible && near !== distant.visible) return;
    if (near) loadWoodland(refresh);
    close.visible = near;
    distant.visible = !near;
    refresh();
  };
}
