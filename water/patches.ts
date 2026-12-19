import * as T from 'three';
import { components } from './harbour.ts';

// The vertex shader centres this grid on the eye, so its ordinary bounding
// sphere is never enough to reject triangles behind the camera. Test blocks
// against the entire vertical excursion of all waves at maximum exposure.
const excursion = 2 * components.reduce((total, w) => total + w.amplitude, 0) + 0.1;
export function waterPatches(grid: T.BufferGeometry) {
  if (!(grid instanceof T.PlaneGeometry) || !grid.index) return;
  const { widthSegments: width, heightSegments: height } = grid.parameters;
  const block = 16;
  if (width % block || height % block) return;
  const shape = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(grid.attributes)) shape.setAttribute(name, attribute);
  const source = grid.index.array;
  const index = new T.BufferAttribute(new Uint32Array(source.length), 1);
  shape.setIndex(index);
  shape.boundingSphere = grid.boundingSphere;
  const p = grid.getAttribute('position');
  const boxes: T.Box3[] = [];
  for (let row = 0; row < height; row += block) {
    for (let col = 0; col < width; col += block) {
      const a = row * (width + 1) + col,
        b = a + block * (width + 2);
      boxes.push(
        new T.Box3(
          new T.Vector3(p.getX(a), -excursion, -p.getY(a)),
          new T.Vector3(p.getX(b), excursion, -p.getY(b)),
        ),
      );
    }
  }
  const previous = new T.Matrix4(),
    relative = new T.Matrix4();
  const frustum = new T.Frustum(),
    active = new Uint8Array(boxes.length);
  function select(camera: T.Camera, level: number) {
    relative
      .makeTranslation(camera.position.x, level, camera.position.z)
      .premultiply(camera.matrixWorldInverse)
      .premultiply(camera.projectionMatrix);
    if (previous.equals(relative)) return shape;
    previous.copy(relative);
    frustum.setFromProjectionMatrix(relative, camera.coordinateSystem, camera.reversedDepth);
    let dirty = false;
    for (let i = 0; i < boxes.length; i++) {
      const visible = Number(frustum.intersectsBox(boxes[i]));
      if (active[i] !== visible) dirty = true;
      active[i] = visible;
    }
    if (!dirty) return shape;
    // Preserve the original winding and even the row order, compacting only
    // complete runs. Most camera movements reuse the current index buffer.
    let offset = 0;
    for (let row = 0; row < height; row++) {
      const base = Math.floor(row / block) * (width / block);
      let first = -1;
      for (let col = 0; col <= width; col += block) {
        if (col < width && active[base + col / block]) {
          if (first < 0) first = col;
        } else if (first >= 0) {
          index.array.set(source.subarray((row * width + first) * 6, (row * width + col) * 6), offset);
          offset += (col - first) * 6;
          first = -1;
        }
      }
    }
    shape.setDrawRange(0, offset);
    index.clearUpdateRanges();
    if (offset) index.addUpdateRange(0, offset);
    index.needsUpdate = true;
    return shape;
  }
  shape.setDrawRange(0, 0);
  return { select, dispose: () => shape.dispose() };
}
