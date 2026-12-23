import * as T from 'three';
import { standInLayer } from './spot-share.ts';

const drawn = 1;

type Member = {
  mesh: T.Mesh | T.InstancedMesh;
  geometry: T.BufferGeometry;
  material: T.Material;
  count: number;
  // The nearest the eye may come before a stand of trees changes model.
  stand?: { centre: T.Vector3; near: number };
  groups: T.Object3D[];
  depth?: T.Material;
};
type Cluster = { members: Member[]; merged?: T.Mesh; active: boolean };

const matrix = new T.Matrix4(), tint = new T.Color();
function merge(members: Member[]) {
  const [first] = members, source = first.mesh;
  let mesh: T.Mesh;
  if (source instanceof T.InstancedMesh) {
    const total = members.reduce((n, m) => n + m.count, 0);
    const stands = new T.InstancedMesh(first.geometry, first.material, total);
    let i = 0;
    for (const { mesh, count } of members) {
      const from = mesh as T.InstancedMesh;
      for (let k = 0; k < count; k++, i++) {
        from.getMatrixAt(k, matrix);
        stands.setMatrixAt(i, matrix);
        if (!from.instanceColor) continue;
        from.getColorAt(k, tint);
        stands.setColorAt(i, tint);
      }
    }
    stands.computeBoundingSphere();
    mesh = stands;
  } else {
    // Terrain tiles share one set of vertices, so only their indices are joined.
    const tiles = members.map((m) => m.geometry);
    const shape = new T.BufferGeometry();
    for (const [name, attribute] of Object.entries(first.geometry.attributes)) shape.setAttribute(name, attribute);
    const index = new Uint32Array(tiles.reduce((n, t) => n + t.index!.count, 0));
    const sphere = new T.Sphere().makeEmpty();
    let at = 0;
    for (const tile of tiles) {
      index.set(tile.index!.array, at);
      at += tile.index!.count;
      sphere.union(tile.boundingSphere!);
    }
    shape.setIndex(new T.BufferAttribute(index, 1));
    shape.boundingSphere = sphere;
    mesh = new T.Mesh(shape, first.material);
  }
  mesh.castShadow = source.castShadow;
  mesh.receiveShadow = source.receiveShadow;
  mesh.renderOrder = source.renderOrder;
  mesh.customDepthMaterial = first.depth;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'Distant cluster';
  mesh.userData.ignorePick = true;
  return mesh;
}

// The far side of the harbour is hundreds of small batches, split so that they
// can be culled and refined on approach. Once every batch in a region shows its
// simplest version, draw the region in one go. The triangles, colours and order
// of refinement do not change. Members move to a layer that cameras do not see.
export function clusters(root: T.Object3D) {
  root.updateWorldMatrix(true, true);
  const regions = new Map<string, Cluster>();
  const centre = new T.Vector3(), identity = new T.Matrix4();
  const settled = (o: T.Object3D) => o.matrixWorld.elements.every((v, i) => Math.abs(v - identity.elements[i]) < 1e-5);
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || Array.isArray(mesh.material) || mesh.children.length || mesh.layers.mask !== drawn) return;
    const { coarse, counts, reliefTile, closeUp } = mesh.userData;
    const instanced = mesh instanceof T.InstancedMesh;
    // Pigment is laid down in local coordinates, so only join parts that are
    // already placed in the world.
    if (closeUp || mesh.material.transparent || !mesh.frustumCulled || !settled(mesh)) return;
    if (instanced ? !(mesh.parent instanceof T.LOD || mesh.userData.tree || counts || mesh.userData.rigidBatch) : !(reliefTile && coarse)) return;
    const groups: T.Object3D[] = [];
    for (let o = mesh.parent; o && o !== root; o = o.parent) {
      if (o.userData.tideAnchored || o.userData.movingBoat) return;
      if (!(o instanceof T.LOD)) groups.push(o);
    }
    // None of these ever move. Three would recompute them all every frame.
    for (const o of mesh.parent instanceof T.LOD ? [mesh.parent, ...mesh.parent.children] : [mesh]) o.matrixAutoUpdate = false;
    const member: Member = {
      mesh, groups,
      geometry: coarse ?? mesh.geometry,
      material: mesh.material,
      count: instanced ? (counts ? counts[2] : mesh.count) : 0,
      depth: mesh.customDepthMaterial,
    };
    // Small fittings disappear altogether, one batch at a time.
    if (instanced && !member.count) return;
    let span = 1455;
    if (mesh.parent instanceof T.LOD) {
      const level = mesh.parent.levels.find((l) => l.object === mesh)!;
      // The close model gives way to this one.
      if (!level.distance) return;
      member.stand = { centre: mesh.parent.getWorldPosition(new T.Vector3()), near: level.distance * (1 + level.hysteresis) };
      span = 436;
    }
    if (instanced) {
      if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      centre.copy(mesh.boundingSphere!.center);
    } else {
      centre.copy(mesh.geometry.boundingSphere!.center);
      span = 760;
    }
    const key = [member.geometry.index && !instanced ? 'land' : member.geometry.uuid, member.material.uuid, member.depth?.uuid,
      mesh.castShadow, mesh.receiveShadow, mesh.renderOrder, !!(instanced && mesh.instanceColor),
      Math.floor(centre.x / span), Math.floor(centre.z / span)].join();
    if (!regions.has(key)) regions.set(key, { members: [], active: false });
    regions.get(key)!.members.push(member);
  });
  const list = [...regions.values()].filter((c) => c.members.length > 1);

  function simplest({ mesh, geometry, material, count, stand, groups }: Member, eye: T.Vector3, zoom: number) {
    if (mesh.material !== material || mesh.geometry !== geometry) return false;
    if (mesh instanceof T.InstancedMesh && mesh.count !== count) return false;
    if (stand ? stand.centre.distanceTo(eye) / zoom <= stand.near : !mesh.visible) return false;
    return groups.every((g) => g.visible);
  }
  // Copying instances takes a moment, so join one region a frame.
  return (eye: T.Vector3, zoom = 1) => {
    let built = false;
    for (const cluster of list) {
      let active = cluster.members.every((m) => simplest(m, eye, zoom));
      if (active && !cluster.merged) {
        if (built) active = false;
        else {
          built = true;
          root.add((cluster.merged = merge(cluster.members)));
        }
      }
      if (active === cluster.active) continue;
      cluster.active = cluster.merged!.visible = active;
      for (const { mesh } of cluster.members) mesh.layers.set(active ? standInLayer : 0);
    }
  };
}
