import * as T from 'three';

// A static batch is ordered once at construction. Reduce its instance count
// when fittings, window trim and flowers project to less than a pixel.
// Keep the full buffers and collision footprints intact for the next close-up.
export function detailLevel(scene: T.Object3D) {
  scene.updateMatrixWorld();
  const updates: ((eye: T.Vector3) => void)[] = [];
  scene.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return;
    const { coarse, counts } = mesh.userData;
    if (!coarse && !counts) return;
    if (mesh instanceof T.InstancedMesh && !mesh.boundingSphere) mesh.computeBoundingSphere();
    const bounds = (mesh instanceof T.InstancedMesh ? mesh.boundingSphere! : mesh.geometry.boundingSphere)
      .clone()
      .applyMatrix4(mesh.matrixWorld);
    // A sphere around a long pier can extend all the way into the village.
    // Use its full instance box as an additional conservative distance bound.
    let box: T.Box3 | undefined;
    if (mesh instanceof T.InstancedMesh && counts && !mesh.userData.tree) {
      if (!mesh.boundingBox) mesh.computeBoundingBox();
      box = mesh.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
    }
    const full = mesh.geometry;
    updates.push((eye) => {
      const distance = Math.max(bounds.distanceToPoint(eye), box?.distanceToPoint(eye) ?? 0);
      if (coarse) mesh.geometry = distance > mesh.userData.switchAt ? coarse : full;
      if (counts) {
        mesh.count = counts[distance > 410 ? 2 : distance > 155 ? 1 : 0];
        mesh.visible = mesh.count > 0;
      }
    });
  });
  return (eye: T.Vector3) => {
    for (const update of updates) update(eye);
  };
}

// Preserve every vertex around a tile so neighbouring resolutions meet.
// Inside the tile use one patch per four grid intervals, with a fan at
// the outer edges. Original positions, terrain colours and UVs are shared.
export function coarseTile(tile: T.BufferGeometry, row: number, col: number, n: number, heights: Int16Array) {
  const geometry = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(tile.attributes)) geometry.setAttribute(name, attribute);
  geometry.boundingSphere = tile.boundingSphere;
  geometry.boundingBox = tile.boundingBox;
  const indices: number[] = [];
  const endX = Math.min(n - 1, col + 64),
    endZ = Math.min(n - 1, row + 64);
  for (let z = row; z < endZ; z += 4)
    for (let x = col; x < endX; x += 4) {
      const w = Math.min(4, endX - x),
        h = Math.min(4, endZ - z);
      const a = z * n + x,
        b = a + h * n,
        c = b + w,
        d = a + w;
      if (x > col && z > row && x + w < endX && z + h < endZ) {
        if (Math.max(heights[a], heights[b], heights[c], heights[d]) >= -32) indices.push(a, b, d, b, c, d);
        continue;
      }
      const mid = a + Math.floor(h / 2) * n + Math.floor(w / 2);
      const edge = (start: number, step: number, length: number) => {
        for (let i = 0; i < length; i++) indices.push(start + i * step, start + (i + 1) * step, mid);
      };
      if (x === col) edge(a, n, h);
      else indices.push(a, b, mid);
      if (z + h === endZ) edge(b, 1, w);
      else indices.push(b, c, mid);
      if (x + w === endX) edge(c, -n, h);
      else indices.push(c, d, mid);
      if (z === row) edge(d, -1, w);
      else indices.push(d, a, mid);
    }
  geometry.setIndex(indices);
  return geometry;
}
