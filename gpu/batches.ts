import * as T from 'three/webgpu';

type Conversion = (mesh: T.Mesh, source: T.Material) => T.Material | T.InstancedMesh<T.BufferGeometry, T.Material>;
type Item = Parameters<T.StandardDrawingPipeline['pushRenderItem']>;
const identity = new T.Matrix4();

// The detailed scene has hundreds of separately culled tiles. The camera,
// mirror and shadow camera see different sets. Keep the original objects for
// picking, animation, WebGL and shadows, and combine only visible opaque draws.
class TileBatch {
  private readonly shape = new T.BufferGeometry();
  readonly mesh: T.Mesh;
  private tiles: T.BufferGeometry[] = [];
  private length = 0;
  private dirty = true;
  private size = 0;

  constructor(source: T.Mesh) {
    this.mesh = new T.Mesh(this.shape, source.material);
    for (const [key, attribute] of Object.entries(source.geometry.attributes))
      this.shape.setAttribute(key, attribute);
    this.mesh.receiveShadow = source.receiveShadow;
    this.mesh.frustumCulled = false;
  }

  add(tile: T.BufferGeometry) {
    if (this.tiles[this.length] !== tile) this.dirty = true;
    this.tiles[this.length++] = tile;
    this.size += Math.min(tile.drawRange.count, tile.index!.count - tile.drawRange.start);
  }

  flush() {
    if (this.dirty || this.tiles.length !== this.length) {
      this.tiles.length = this.length;
      let index = this.shape.index;
      if (!index || index.count < this.size) {
        index?.dispose();
        index = new T.BufferAttribute(new Uint32Array(T.MathUtils.ceilPowerOfTwo(this.size)), 1);
        this.shape.setIndex(index);
      }
      let offset = 0;
      for (const tile of this.tiles) {
        const { start, count } = tile.drawRange;
        const data = tile.index!.array.subarray(start, start + count);
        index.array.set(data, offset);
        offset += data.length;
      }
      this.shape.setDrawRange(0, offset);
      index.clearUpdateRanges();
      index.addUpdateRange(0, offset);
      index.needsUpdate = true;
      this.dirty = false;
    }
    this.size = this.length = 0;
  }
}

// Preserve the LOD prefix and original instance order. Only combine rigid
// models with identity world transforms and identical shaders. Moving boats,
// wind, individual tree specimens and per-instance shader attributes stay
// on their original path.
class InstanceBatch {
  private sources: T.InstancedMesh[] = [];
  private counts: number[] = [];
  private size = 0;
  private length = 0;
  private dirty = true;
  private revision = -1;
  private mesh?: T.InstancedMesh;
  private bounds = new WeakMap<T.InstancedMesh, Float32Array>();

  add(source: T.InstancedMesh) {
    const i = this.length++;
    if (this.sources[i] !== source || this.counts[i] !== source.count) this.dirty = true;
    this.sources[i] = source;
    this.counts[i] = source.count;
    this.size += source.count;
  }

  // A sphere around each rigid instance also encloses its rotated corners.
  // Billboards turn in the vertex shader, so bound both axes in any direction.
  private spheres(source: T.InstancedMesh) {
    let data = this.bounds.get(source);
    if (data) return data;
    const shape = source.geometry;
    if (!shape.boundingSphere) shape.computeBoundingSphere();
    const base = shape.boundingSphere!;
    const pose = new T.Matrix4(),
      sphere = new T.Sphere();
    const count = source.instanceMatrix.count;
    data = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      source.getMatrixAt(i, pose);
      sphere.copy(base).applyMatrix4(pose);
      sphere.center.toArray(data, i * 4);
      data[i * 4 + 3] = sphere.radius + 0.1;
    }
    this.bounds.set(source, data);
    return data;
  }

  flush(selection: Selection) {
    const first = this.sources[0];
    if (!this.mesh || this.mesh.instanceMatrix.count < this.size) {
      this.mesh?.dispose();
      const capacity = T.MathUtils.ceilPowerOfTwo(this.size);
      const mesh = new T.InstancedMesh(first.geometry, first.material, 0);
      mesh.instanceMatrix = new T.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      mesh.receiveShadow = first.receiveShadow;
      mesh.frustumCulled = false;
      this.mesh = mesh;
      this.dirty = true;
    }
    const mesh = this.mesh;
    if (this.dirty || this.sources.length !== this.length || this.revision !== selection.revision) {
      this.sources.length = this.length;
      this.revision = selection.revision;
      const poses = mesh.instanceMatrix,
        colours = mesh.instanceColor!;
      let offset = 0;
      for (const source of this.sources) {
        const src = source.instanceMatrix.array,
          rgb = source.instanceColor!.array;
        const data = this.spheres(source);
        let start = -1;
        for (let i = 0; i <= source.count; i++) {
          const k = i * 4;
          let visible = i < source.count;
          if (visible) {
            const padding = selection.margin(data, k);
            for (let j = 0; j < 6; j++) {
              const plane = selection.planes[j],
                n = plane.normal;
              if (
                n.x * data[k] + n.y * data[k + 1] + n.z * data[k + 2] + plane.constant <
                -data[k + 3] - padding
              ) {
                visible = false;
                break;
              }
            }
          }
          if (visible) {
            if (start < 0) start = i;
          } else if (start >= 0) {
            poses.array.set(src.subarray(start * 16, i * 16), offset * 16);
            colours.array.set(rgb.subarray(start * 3, i * 3), offset * 3);
            offset += i - start;
            start = -1;
          }
        }
      }
      mesh.count = offset;
      if (offset)
        for (const attribute of [poses, colours]) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, offset * attribute.itemSize);
          attribute.needsUpdate = true;
        }
      this.dirty = false;
    }
    this.length = this.size = 0;
    return mesh;
  }
  dispose() {
    this.mesh?.dispose();
  }
}

// Keep a small margin around a snapshot of the frustum so a moving launch
// does not require rebuilding the entire forest every frame. The signed
// distance of a centre p can change by at most the plane offset at the eye
// plus |p-eye| times the change in the plane normal. Rebuild before either
// allowance is exceeded. Never apply this margin to the actual clip planes.
const offsetLimit = 1;
const normalLimit = 0.02;
class Selection {
  readonly planes = new T.Frustum().planes;
  private eye = new T.Vector3();
  revision = 0;

  update(frustum: T.Frustum, camera: T.Camera) {
    if (
      this.revision &&
      this.planes.every((plane, i) => {
        const next = frustum.planes[i];
        return (
          plane.normal.distanceToSquared(next.normal) <= normalLimit ** 2 &&
          Math.abs(plane.distanceToPoint(this.eye) - next.distanceToPoint(this.eye)) <= offsetLimit
        );
      })
    )
      return;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.planes.forEach((plane, i) => plane.copy(frustum.planes[i]));
    this.revision++;
  }
  margin(data: Float32Array, k: number) {
    return (
      offsetLimit +
      normalLimit *
        (Math.abs(data[k] - this.eye.x) +
          Math.abs(data[k + 1] - this.eye.y) +
          Math.abs(data[k + 2] - this.eye.z))
    );
  }
}

class ViewBatches {
  readonly selection = new Selection();
  readonly hills = new Map<T.BufferAttribute, TileBatch>();
  readonly models = new Map<string, InstanceBatch>();
  readonly pending = new Map<InstanceBatch | TileBatch, Item>();
}

// Use Three's projection hook so out-of-view materials need no conversion.
// LOD selection happens during projection, before this hook.
export class HarbourPipeline extends T.StandardDrawingPipeline {
  private readonly views = new Map<T.Camera, ViewBatches>();
  private view?: ViewBatches;
  active = false;
  private readonly convert: Conversion;
  constructor(main: T.Camera, mirror: T.Camera, convert: Conversion) {
    super();
    this.convert = convert;
    this.views.set(main, new ViewBatches());
    this.views.set(mirror, new ViewBatches());
  }
  override begin(camera: T.Camera, context: unknown) {
    super.begin(camera, context);
    this.view = this.views.get(camera);
    this.view?.selection.update(this._frustum, camera);
  }
  override pushRenderItem(
    list: Item[0],
    object: Item[1],
    geometry: Item[2],
    material: Item[3],
    order: Item[4],
    z: Item[5],
    group: Item[6],
    clip: Item[7],
  ) {
    if (this.active && object instanceof T.Mesh && !Array.isArray(object.material)) {
      const converted = this.convert(object, material);
      // Async compilation can outlive this projection. Keep the WebGPU
      // attributes on a separate mesh while WebGL still draws the original.
      if (converted instanceof T.InstancedMesh) {
        super.pushRenderItem(list, converted, converted.geometry, converted.material, order, z, group, clip);
        return;
      }
      material = converted;
      const view = this.view;
      if (
        view &&
        !group &&
        !material.transparent &&
        !order &&
        !object.renderOrder &&
        object.matrixWorld.equals(identity)
      ) {
        let batch: TileBatch | InstanceBatch | undefined;
        if (object.userData.reliefTile) {
          const position = geometry.getAttribute('position') as T.BufferAttribute;
          let tiles = view.hills.get(position);
          if (!tiles) view.hills.set(position, (tiles = new TileBatch(object)));
          tiles.add(geometry);
          batch = tiles;
        } else if (
          (geometry.userData.treeBillboard || object.userData.rigidBatch) &&
          object instanceof T.InstancedMesh &&
          object.count &&
          object.instanceColor &&
          object.instanceMatrix.version === 0 &&
          object.instanceColor.version === 0
        ) {
          const key = geometry.id + ':' + material.id + ':' + Number(object.receiveShadow);
          let models = view.models.get(key);
          if (!models) view.models.set(key, (models = new InstanceBatch()));
          models.add(object);
          batch = models;
        }
        if (batch) {
          if (!view.pending.has(batch))
            view.pending.set(batch, [list, object, geometry, material, order, z, group, clip]);
          return;
        }
      }
    }
    super.pushRenderItem(list, object, geometry, material, order, z, group, clip);
  }
  override finishRenderList(list: unknown) {
    if (this.view) {
      for (const [batch, item] of this.view.pending) {
        let mesh: T.Mesh;
        if (batch instanceof TileBatch) {
          batch.flush();
          mesh = batch.mesh;
        } else {
          const instances = batch.flush(this.view.selection);
          if (!instances.count) continue;
          mesh = instances;
        }
        item[1] = mesh;
        item[2] = mesh.geometry;
        super.pushRenderItem(...item);
      }
      this.view.pending.clear();
    }
    super.finishRenderList(list);
  }
  override dispose() {
    for (const view of this.views.values()) {
      for (const batch of view.models.values()) batch.dispose();
      for (const batch of view.hills.values()) batch.mesh.geometry.dispose();
    }
    this.views.clear();
  }
}
