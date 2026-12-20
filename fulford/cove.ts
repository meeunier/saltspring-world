import * as T from 'three/webgpu';
import { nativeTree, swordFern } from '../study/native';
import {
  bloom,
  grass,
  shrub,
  fernMaterial,
  nativeFir,
  nativeArbutus,
  firBark,
  arbutusBark,
  loadWoodland,
} from '../planting';
import { project } from './ledge-field';
import { east, south } from '../island/navigation';

type Plant = [number, number, number, number, number, string];
export function cove(refresh: () => void) {
  loadWoodland(refresh);
  const group = new T.Group();
  group.position.set(east, 0, south);
  const owned: T.BufferGeometry[] = [];
  const draws: T.InstancedMesh[] = [];
  const pose = new T.Object3D();
  let seed = 48372;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function stand(geometry: T.BufferGeometry, material: T.Material, plants: Plant[], cast = true) {
    const mesh = new T.InstancedMesh(geometry, material, plants.length);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    plants.forEach(([x, y, z, w, h, tint], i) => {
      pose.position.set(x, y, z);
      pose.scale.set(w, h, w);
      pose.rotation.y = x * 4.31 + z * 2.17;
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      if (tint) mesh.setColorAt(i, new T.Color(tint));
    });
    draws.push(mesh);
    group.add(mesh);
    return mesh;
  }
  const trees: Plant[][] = [[], []];
  // Stay on the wooded bank north of the village and outside the road.
  for (let i = 0; i < 2; i++) {
    for (let s = 9 + rand() * 5; s < 158; s += 3.1 + rand() * 5.5) {
      const broad = i === 0 && rand() < 0.38 ? 1 : 0;
      const [x, , z] = project(s, 0, i === 0 ? 0.75 + rand() * 1.3 : -2 - rand() * 3.5);
      const h = broad ? 4.5 + rand() * 4.6 : (i ? 12 : 6) + rand() * 10;
      const y = 2.82 + Math.max(0, -z - 55) * 0.27;
      trees[broad].push([
        x,
        y + h * 0.5 - 0.28,
        z,
        h * (broad ? 0.84 : 0.39 + rand() * 0.16),
        h,
        broad ? '#92a750' : ['#486343', '#476549', '#364f3c', '#577545'][trees[0].length % 4],
      ]);
    }
  }
  for (const [i, plants] of trees.entries()) {
    const tree = nativeTree(i ? 'arbutus' : 'douglas', i ? 591 : 263);
    owned.push(tree.geometry, tree.wood);
    stand(tree.geometry, i ? nativeArbutus : nativeFir, plants);
    stand(
      tree.wood,
      i ? arbutusBark : firBark,
      plants.map(([x, y, z, w, h]) => [x, y, z, w, h, '']),
    );
  }
  const fronds = swordFern();
  owned.push(fronds);
  // Sample the upper ledge directly, including cracks and variations in height.
  let rooted = false;
  const groundCover = new T.Group();
  function fringe(geo: T.BufferGeometry) {
    rooted = true;
    const blades: Plant[] = [],
      ferns: Plant[] = [],
      salal: Plant[] = [],
      flowers: Plant[] = [];
    const p = geo.attributes.position,
      n = geo.attributes.normal;
    const sites: number[] = [];
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 1.48 && n.getY(i) > 0.72 && p.getZ(i) < -10) sites.push(i);
    seed = 915;
    for (let j = 0; j < 4400; j++) {
      const i = sites[Math.floor(rand() * sites.length)];
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const patch = Math.sin(0.65 * x + 0.93 * z) + 0.52 * Math.sin(2.4 * x - 0.3 * z);
      if (y < 2.62 && patch < 0.76) continue;
      if (y > 2.68 && j < 300) {
        const h = 0.46 + rand() * 1.18;
        salal.push([x, y + 0.34 * h, z, h * 1.35, h, patch > 0 ? '#7a902d' : '#455e2d']);
      } else if (y > 2.35 && j < 496) {
        const h = 0.52 + rand() * 0.88;
        ferns.push([x, y - 0.11, z, h, h, '#bbd982']);
      } else {
        const h = 0.14 + rand() * 0.45;
        if (patch > 1.03 && y > 2.38 && j % 3 === 0) {
          flowers.push([x, y + h * 0.72, z, 0.19, 0.24, j % 5 === 0 ? '#e8a94b' : '#fff1bb']);
        }
        blades.push([x, y + h * 0.31, z, h * 1.2, h, patch > 0.55 ? '#b1a654' : '#829847']);
      }
    }
    groundCover.add(
      stand(bloom.geometry, bloom.material, flowers, false),
      stand(grass.geometry, grass.material, blades, false),
      stand(fronds, fernMaterial, ferns, false),
    );
    stand(shrub.geometry, shrub.material, salal);
    group.add(groundCover);
  }
  return {
    group,
    groundCover,
    update(geo: T.BufferGeometry, close: boolean) {
      groundCover.visible = close;
      if (!rooted) fringe(geo);
    },
    dispose() {
      for (const mesh of draws) mesh.dispose();
      for (const g of owned) g.dispose();
    },
  };
}
