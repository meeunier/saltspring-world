import { officeSite, iceSite } from '../waterfront/office';
import * as T from 'three';
import { swordFern } from './native';
import { fernMaterial, loadWoodland } from '../planting';
import { Model } from '../model';
import { site } from '../hastings/layout';

// Local soil, penumbra and fine planting, independent of the town's random seed.
export function coastalDetail(
  scene: T.Scene,
  ground: (x: number, z: number) => number,
  bank: (x: number) => number,
) {
  const patch = document.createElement('canvas');
  patch.width = patch.height = 1024;
  const pen = patch.getContext('2d')!;
  pen.scale(4, 4);
  pen.translate(150, 340);
  pen.fillStyle = 'white';
  pen.fillRect(-150, -340, 256, 256);
  const shade = (x: number, z: number, w: number, d: number, angle = 0, strength = 0.68) => {
    pen.save();
    pen.translate(x, z);
    pen.rotate(-angle);
    pen.scale(w, d);
    const grad = pen.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    grad.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    pen.fillStyle = grad;
    pen.fillRect(-1, -1, 2, 2);
    pen.restore();
  };
  let seed = 17837;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const coast = new T.Group();
  const stones = new T.IcosahedronGeometry(0.5, 1);
  const a = stones.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    const lump = 1 + 0.089 * Math.cos(15 * x + 4 * y) + 0.124 * Math.sin(11 * z + 8 * y);
    a.setXYZ(i, x * lump, y * lump + 0.09 * x, z * lump);
  }
  stones.computeVertexNormals();
  const coastMat = new T.MeshStandardMaterial({ roughness: 0.9 });
  const rocks = new T.InstancedMesh(stones, coastMat, 546);
  const brush = new Model(),
    stone = new T.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const x = -107 + rand() * 45;
    const z = bank(x) + 0.45 + rand() ** 1.3 * 5.91,
      y = ground(x, z);
    const r = i < 144 ? 0.45 + rand() * 0.79 : 0.065 + rand() ** 2 * 0.5;
    stone.position.set(x, y - 0.08 * r, z);
    stone.scale.set(1.39 * r, r * (0.65 + rand() * 0.37), r);
    stone.rotation.set(-0.5 + rand() * 0.84, rand() * 6, rand() * 0.72);
    stone.updateMatrix();
    rocks.setMatrixAt(i, stone.matrix);
    const wet = T.MathUtils.smoothstep(y, 0.15, 3.65);
    rocks.setColorAt(
      i,
      new T.Color(['#837868', '#988776', '#534f46', '#a99e8a', '#6e6456'][i % 5]).multiplyScalar(
        0.38 + wet * 0.63,
      ),
    );
    shade(x, z, r * 1.22, r * 0.9, stone.rotation.y, 0.86);
    if (y > 2.95 && i % 3 === 1)
      brush.grass(x, y + 0.12, z, 0.76, 0.33 + rand() * 0.29, 0.65, '#a4a26d', rand() * 6);
  }
  rocks.receiveShadow = rocks.castShadow = true;
  coast.add(rocks);
  for (let i = 0; i < 236; i++) {
    const x = -84.6 + rand() * 20.8,
      z = bank(x) - rand() * 2.21 - 0.2,
      y = ground(x, z);
    const h = 0.18 + rand() * 0.45;
    brush.grass(x, y + h * 0.42, z, h * 1.48, h, h * 1.34, i % 3 ? '#90905b' : '#80662e', rand() * 6);
    if (i % 6 === 0) brush.shrub(x, y + 0.18, z, 0.93, h * 1.8, 0.81, '#465f33', i);
    shade(x, z, 0.97, 0.86, 0, 0.51);
  }
  // Soften the retaining bank below the pub and break up the bare apron.
  for (let i = 0; i < 102; i++) {
    const u = -9.4 + rand() * 17.8,
      v = 10.15 + rand() * 1.77;
    const x = -79.2 + u * 0.734 + v * 0.679,
      z = -173.6 + v * 0.734 - u * 0.679;
    if (x < -81 || x > -65) continue;
    const y = ground(x, z);
    brush.shrub(x, y + 0.13, z, 0.99, 0.39 + 0.49 * rand(), 1.22, i % 3 ? '#35552b' : '#69752a', i);
    shade(x, z, 1.24, 0.91);
    if (i % 4 === 0) brush.flower(x, y + 0.53, z, 0.16, 0.19, 0.16, '#fce5b9', i);
  }
  shade(officeSite.x, officeSite.z, 3.85, 3.98, officeSite.yaw, 0.88);
  shade(iceSite.x, iceSite.z, 1.14, 0.87, iceSite.yaw, 0.81);
  shade(-88, -150, 12, 6, 0.675, 0.84);
  shade(-73, -166, 14, 6, 0.747, 0.8);
  for (const p of [site.manor, site.verandah, site.barn, site.farm, site.office, site.post]) {
    shade(p.x, p.z, p.w * 0.87, p.d * 0.88, p.yaw, 0.97);
  }
  const manor = new Model();
  const { x: mx, z: mz, yaw } = site.manor;
  for (let i = 0; i < 415; i++) {
    const u = rand() * 21.6 - 10.8;
    if (Math.abs(u) < 1.64) continue;
    const v =
      (u < 1
        ? 8 + Math.cos(((u + 10.8) * 0.17) / 0.208) * 0.64
        : 10.61 + Math.sin(((u + 10.8) * 0.18) / 0.208) * 0.51) +
      rand() * 0.88 -
      0.67;
    const x = mx + u * Math.cos(yaw) + v * Math.sin(yaw),
      z = mz + v * Math.cos(yaw) - u * Math.sin(yaw),
      y = ground(x, z);
    const h = 0.29 + rand() * 0.46;
    manor.grass(x, y + h * 0.5, z, 0.51, h, 0.53, i % 2 ? '#394f25' : '#586938', rand() * 6);
    if (i % 2)
      manor.flower(
        x,
        y + h,
        z,
        0.162,
        0.18,
        0.18,
        ['#c93531', '#ffc657', '#f2e1d7', '#f88962', '#994488'][i % 5],
        i,
      );
    shade(x, z, 0.65, 0.57, 0, 0.31);
  }
  for (const u of [-9, -5.9, -3, 3.4, 5.57, 9.62]) {
    const x = mx + u * Math.cos(yaw) + 6.71 * Math.sin(yaw),
      z = mz + 6.71 * Math.cos(yaw) - u * Math.sin(yaw);
    shade(x, z, 2.3, 1.95, yaw, 0.93);
  }
  // Climbing roses against the plaster. Each trellis has its own branching stems.
  for (const foot of [-8.5, -2.85, 2.64, 8.21]) {
    for (let j = 0; j < 121; j++) {
      const v = j / 121,
        u = foot + 0.16 * Math.sin(v * 8 + foot) + 0.36 * v * Math.sin(j * 1.11) + rand() * 0.24 - 0.12;
      const z = 5.68 + rand() * 0.13;
      const x = mx + u * Math.cos(yaw) + z * Math.sin(yaw),
        s = mz + z * Math.cos(yaw) - u * Math.sin(yaw);
      const h = 12.19 + v * 3.68;
      manor.shrub(x, h, s, 0.231, 0.241, 0.22, j % 3 ? '#285433' : '#52723c', j);
      if (j % 6 === 2)
        manor.flower(x + 0.054, h + 0.081, s + 0.11, 0.13, 0.144, 0.149, j % 4 ? '#e39889' : '#fff1ca', j);
    }
  }
  const estate = new T.Group();
  const fern = swordFern();
  function drift(group: T.Group, centres: number[][]) {
    const ferns = new T.InstancedMesh(fern, fernMaterial, centres.length * 6);
    ferns.userData.groundCover = true;
    ferns.receiveShadow = true;
    const pose = new T.Object3D();
    let index = 0;
    for (const [cx, cz, r] of centres)
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + cx,
          d = 0.34 + rand() * 1.35;
        const x = cx + Math.sin(a) * d,
          z = cz + Math.cos(a) * d;
        const size = r * (0.74 + rand() * 0.59);
        pose.position.set(x, ground(x, z), z);
        pose.rotation.y = a;
        pose.scale.set(size, size * 0.85, size);
        pose.updateMatrix();
        ferns.setMatrixAt(index++, pose.matrix);
        shade(x, z, 0.78 * size, 0.78 * size, 0, 0.67);
      }
    group.add(ferns);
  }
  drift(coast, [
    [-64, -171, 1.32],
    [-66, -168, 1.03],
    [-68, -165, 0.98],
    [-76.5, -157.6, 0.82],
    [-62, -184, 1.5],
  ]);
  const border = (u: number, v: number) => [
    mx + u * Math.cos(yaw) + v * Math.sin(yaw),
    mz + v * Math.cos(yaw) - u * Math.sin(yaw),
    0.96,
  ];
  drift(estate, [
    border(-7.6, 7.1),
    border(6.42, 8),
    [-10, -155, 1.01],
    [-17, -168, 1.22],
    [-8, -182, 1.33],
    [21, -194, 1.3],
    [25, -172, 1.07],
  ]);
  brush.bake(coast);
  manor.bake(estate);
  scene.add(estate, coast);
  const contacts = new T.CanvasTexture(patch);
  contacts.flipY = false;
  return {
    contacts,
    coastMat,
    update(eye: T.Vector3, invalidate: () => void, textures = true) {
      if (textures && (eye.distanceToSquared(coastCentre) < 185 ** 2 || eye.distanceToSquared(manorCentre) < 185 ** 2))
        loadWoodland(invalidate);
      coast.visible = eye.distanceToSquared(coastCentre) < 112 ** 2;
      estate.visible = eye.distanceToSquared(manorCentre) < 92 ** 2;
    },
  };
}
const coastCentre = new T.Vector3(-84, 4, -150),
  manorCentre = new T.Vector3(12, 12, -165);
