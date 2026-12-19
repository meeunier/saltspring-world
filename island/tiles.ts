import * as T from 'three';

// Keep the full index for the wide camera. In the detailed scene, the harbour
// and its mirror usually see only a narrow strip of the outer hills. Partition
// the same triangles once so each camera can cull the rest independently.
export function reliefTiles(land: T.Mesh, width = 2800) {
  land.userData.reliefTile = true;
  const geometry = land.geometry;
  const index = geometry.getIndex()!;
  const positions = geometry.getAttribute('position');
  const point = new T.Vector3();
  const tiles = new Map<string, { indices: number[]; bounds: T.Box3 }>();
  for (let i = 0; i < index.count; i += 3) {
    point.fromBufferAttribute(positions, index.getX(i));
    const key = Math.floor(point.x / width) + ',' + Math.floor(point.z / width);
    let tile = tiles.get(key);
    if (!tile) {
      tile = { indices: [], bounds: new T.Box3() };
      tiles.set(key, tile);
    }
    for (let j = i; j < i + 3; j++) {
      const vertex = index.getX(j);
      tile.indices.push(vertex);
      tile.bounds.expandByPoint(point.fromBufferAttribute(positions, vertex));
    }
  }
  let start = 0;
  for (const { indices, bounds } of tiles.values()) {
    index.array.set(indices, start);
    const part = start === 0 ? geometry : new T.BufferGeometry();
    if (part !== geometry) {
      for (const [key, attrib] of Object.entries(geometry.attributes)) part.setAttribute(key, attrib);
      part.setIndex(index);
      const child = new T.Mesh(part, land.material);
      child.name = land.name;
      child.userData.reliefTile = true;
      land.add(child);
    }
    part.setDrawRange(start, indices.length);
    part.boundingBox = bounds;
    part.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
    start += indices.length;
  }
}
