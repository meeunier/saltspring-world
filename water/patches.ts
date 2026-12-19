import * as T from 'three/webgpu';
import { attribute, storage, uint, vertexIndex } from 'three/tsl';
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
  // One indexed block per patch, reading the original Float32 coordinates.
  // Recomputing the nonlinear grid spacing on GPU can introduce seams.
  const patch = new T.PlaneGeometry(2, 2, block, block);
  const shape = new T.InstancedBufferGeometry().setIndex(patch.index);
  for (const [key, value] of Object.entries(patch.attributes)) shape.setAttribute(key, value);
  shape.boundingSphere = grid.boundingSphere;
  const starts = new T.InstancedBufferAttribute(new Uint32Array((width * height) / (block * block)), 1);
  shape.setAttribute('patchStart', starts);
  shape.instanceCount = 0;
  const p = grid.getAttribute('position');
  const coordinates = new T.StorageBufferAttribute(p.count, 2);
  for (let i = 0; i < p.count; i++) coordinates.setXY(i, p.getX(i), p.getY(i));
  const row = vertexIndex.div(uint(block + 1));
  const offset = vertexIndex.add(row.mul(uint(width - block)));
  const address = attribute('patchStart', 'uint').add(offset);
  const position = storage(coordinates, 'vec2', p.count).toReadOnly().element(address);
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
  const frustum = new T.Frustum();
  function select(camera: T.Camera, level: number) {
    relative
      .makeTranslation(camera.position.x, level, camera.position.z)
      .premultiply(camera.matrixWorldInverse)
      .premultiply(camera.projectionMatrix);
    if (previous.equals(relative)) return shape;
    previous.copy(relative);
    frustum.setFromProjectionMatrix(relative, camera.coordinateSystem, camera.reversedDepth);
    let count = 0,
      changed = false;
    const stride = width / block;
    for (let i = 0; i < boxes.length; i++) {
      if (!frustum.intersectsBox(boxes[i])) continue;
      const first = (Math.floor(i / stride) * (width + 1) + (i % stride)) * block;
      if (starts.array[count] !== first) {
        starts.array[count] = first;
        changed = true;
      }
      count++;
    }
    shape.instanceCount = count;
    if (changed) starts.needsUpdate = true;
    return shape;
  }
  return {
    select,
    position,
    dispose() {
      coordinates.dispose();
      shape.dispose();
    },
  };
}
