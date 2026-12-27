import * as T from 'three';
import { east, south } from '../island/navigation.ts';

type Area = (x: number, z: number) => boolean;

// Collapse the coarse triangles that lie in measured cells.
export function cutGround(root: T.Object3D, gone: Area) {
  const done = new Set<T.BufferAttribute>();
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !mesh.userData.reliefTile) return;
    const fine: T.BufferGeometry = mesh.userData.fine ?? mesh.geometry, index = fine.index!, at = fine.getAttribute('position');
    if (done.has(index)) return;
    done.add(index);
    let cut = false;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (a === b) continue;
      if (!gone((at.getX(a) + at.getX(b) + at.getX(c)) / 3, (at.getZ(a) + at.getZ(b) + at.getZ(c)) / 3)) continue;
      index.setX(i + 1, a);
      index.setX(i + 2, a);
      cut = true;
    }
    if (!cut) return;
    index.needsUpdate = true;
    // The simplified tile would still cover the gap.
    if (mesh.userData.coarse) mesh.userData.coarse.setIndex(index);
  });
}

export function clearTrees(root: T.Object3D, gone: Area) {
  root.updateWorldMatrix(true, true);
  const seen = new Set<T.InstancedBufferAttribute>(), matrix = new T.Matrix4(), at = new T.Vector3();
  const none = new T.Matrix4().makeScale(0, 0, 0);
  root.traverse((mesh) => {
    if (!(mesh instanceof T.InstancedMesh) || seen.has(mesh.instanceMatrix)) return;
    seen.add(mesh.instanceMatrix);
    let cut = false;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      at.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
      if (!gone(at.x, at.z)) continue;
      mesh.setMatrixAt(i, none);
      cut = true;
    }
    if (cut) mesh.instanceMatrix.needsUpdate = true;
  });
}

const edge = 3312 - east;
// Cut the village's western hillside off along a line of the survey grid.
export function trimVillage(village: T.Object3D, gone: Area) {
  village.updateWorldMatrix(true, true);
  const inverse = new T.Matrix4().copy(village.matrixWorld).invert(), local = new T.Matrix4(), p = new T.Vector3();
  const west = (x: number, z: number) => x < edge && z > -372 && z < 20 || gone(x + east, z + south);
  clearTrees(village, (x, z) => west(x - east, z - south));
  village.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh) return;
    const { geometry } = mesh, index = geometry.index, position = geometry.getAttribute('position');
    local.multiplyMatrices(inverse, mesh.matrixWorld);
    const across = new Float32Array(position.count);
    let touches = false;
    for (let i = 0; i < position.count; i++) {
      across[i] = p.fromBufferAttribute(position, i).applyMatrix4(local).x - edge;
      touches ||= across[i] < 0;
    }
    if (!touches) return;
    const names = Object.keys(geometry.attributes), sizes = names.map((n) => geometry.getAttribute(n).itemSize);
    const out: number[][] = names.map(() => []);
    const corner = (a: number, b: number, t: number) => names.forEach((n, k) => {
      const from = geometry.getAttribute(n);
      for (let c = 0; c < sizes[k]; c++) out[k].push(from.getComponent(a, c) * (1 - t) + from.getComponent(b, c) * t);
    });
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
      const ids = [0, 1, 2].map((k) => index ? index.getX(i + k) : i + k), ring: [number, number, number][] = [];
      ids.forEach((a, k) => {
        const b = ids[(k + 1) % 3], u = across[a], v = across[b];
        if (u >= 0) ring.push([a, a, 0]);
        if (u * v < 0) ring.push([a, b, u / (u - v)]);
      });
      for (let k = 2; k < ring.length; k++) for (const c of [ring[0], ring[k - 1], ring[k]]) corner(...c);
    }
    const cut = new T.BufferGeometry();
    names.forEach((n, k) => cut.setAttribute(n, new T.Float32BufferAttribute(out[k], sizes[k])));
    cut.userData = geometry.userData;
    // The aerial copy of the village keeps the original.
    mesh.geometry = cut;
  });
}
