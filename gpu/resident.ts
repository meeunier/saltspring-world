import * as T from 'three/webgpu';
import { attribute, Fn, normalLocal, positionGeometry, storage, transformNormal, varying } from 'three/tsl';

type Record = {
  base: number;
  group: number;
  world: T.Matrix4;
  geometry: T.BufferGeometry;
  poses: T.InstancedBufferAttribute;
  colours: T.InstancedBufferAttribute;
};

// One immutable table per scene. A draw supplies one uint per visible instance.
// Keep the original model space for the pigment shader. A floating dock, for
// example, changes one parent transform without rewriting every plank.
export class ResidentModels {
  readonly material = new T.MeshLambertNodeMaterial();
  readonly local: T.Node<'vec3'>;
  private records = new WeakMap<T.InstancedMesh, Record>();
  private poses: T.StorageBufferAttribute;
  private colours: T.StorageBufferAttribute;
  private parents: T.StorageBufferAttribute;

  private source: T.Material;
  private capacities = new WeakMap<T.BufferGeometry, number>();

  constructor(scene: T.Object3D, material: T.Material) {
    this.source = material;
    const sources: T.InstancedMesh[] = [];
    let count = 0;
    scene.traverse((mesh) => {
      if (
        mesh instanceof T.InstancedMesh &&
        mesh.material === material &&
        mesh.instanceColor &&
        !mesh.instanceMatrix.version &&
        !mesh.instanceColor.version &&
        mesh.instanceColor.count === mesh.instanceMatrix.count &&
        mesh.instanceMatrix.count > 0
      ) {
        sources.push(mesh);
        this.capacities.set(
          mesh.geometry,
          (this.capacities.get(mesh.geometry) ?? 0) + mesh.instanceMatrix.count,
        );
        count += mesh.instanceMatrix.count;
      }
    });
    const poses = (this.poses = new T.StorageBufferAttribute(Math.max(count, 1), 16));
    const colours = (this.colours = new T.StorageBufferAttribute(Math.max(count, 1), 4));
    const parents = (this.parents = new T.StorageBufferAttribute(Math.max(sources.length, 1), 16));
    let base = 0;
    sources.forEach((source, group) => {
      const tint = source.instanceColor!;
      this.records.set(source, {
        base,
        group,
        geometry: source.geometry,
        world: source.matrixWorld.clone(),
        poses: source.instanceMatrix,
        colours: tint,
      });
      poses.array.set(source.instanceMatrix.array, base * 16);
      for (let i = 0; i < tint.count; i++)
        colours.setXYZW(base + i, tint.getX(i), tint.getY(i), tint.getZ(i), group);
      parents.array.set(source.matrixWorld.elements, group * 16);
      base += tint.count;
    });

    const slot = attribute('modelSlot', 'uint');
    const pose = storage(poses, 'mat4', poses.count).toReadOnly().element(slot);
    const colour = storage(colours, 'vec4', colours.count).toReadOnly().element(slot);
    const parent = storage(parents, 'mat4', parents.count).toReadOnly().element(colour.w.toUint());
    const local = pose.mul(positionGeometry).xyz;
    this.local = varying(local);
    this.material.colorNode = varying(colour.rgb);
    this.material.positionNode = Fn(() => {
      normalLocal.assign(transformNormal(transformNormal(normalLocal, pose), parent));
      return parent.mul(local).xyz;
    })();
  }

  draw(source: T.InstancedMesh) {
    return new ModelDraw(source, this.material, this.capacities.get(source.geometry)!);
  }

  lookup(source: T.InstancedMesh) {
    const record = this.records.get(source);
    if (
      !record ||
      source.material !== this.source ||
      source.geometry !== record.geometry ||
      source.count > record.poses.count ||
      record.poses !== source.instanceMatrix ||
      record.colours !== source.instanceColor ||
      source.instanceMatrix.version ||
      source.instanceColor!.version
    )
      return;
    if (!record.world.equals(source.matrixWorld)) {
      record.world.copy(source.matrixWorld);
      this.parents.array.set(record.world.elements, record.group * 16);
      this.parents.needsUpdate = true;
    }
    return record.base;
  }

  dispose() {
    this.material.dispose();
    this.poses.dispose();
    this.colours.dispose();
    this.parents.dispose();
  }
}

// Separate visible lists for each lens, with identical storage bindings.
export class ModelDraw {
  private shape = new T.InstancedBufferGeometry();
  readonly mesh: T.Mesh;
  private slots: T.InstancedBufferAttribute;
  private length = 0;
  private firstChange = Infinity;
  private spheres = new WeakMap<T.InstancedMesh, Float32Array>();

  constructor(source: T.InstancedMesh, material: T.Material, capacity: number) {
    this.slots = new T.InstancedBufferAttribute(new Uint32Array(capacity), 1);
    this.shape.setIndex(source.geometry.index);
    for (const [key, value] of Object.entries(source.geometry.attributes))
      this.shape.setAttribute(key, value);
    this.shape.setAttribute('modelSlot', this.slots);
    this.mesh = new T.Mesh(this.shape, material);
    this.mesh.receiveShadow = source.receiveShadow;
    this.mesh.frustumCulled = false;
  }

  add(source: T.InstancedMesh, base: number, frustum: T.Frustum) {
    let bounds = this.spheres.get(source);
    if (!bounds) {
      if (!source.geometry.boundingSphere) source.geometry.computeBoundingSphere();
      const sphere = new T.Sphere(),
        pose = new T.Matrix4();
      bounds = new Float32Array(source.instanceMatrix.count * 4);
      for (let i = 0; i < source.instanceMatrix.count; i++) {
        source.getMatrixAt(i, pose);
        sphere.copy(source.geometry.boundingSphere!).applyMatrix4(pose);
        sphere.center.toArray(bounds, i * 4);
        bounds[i * 4 + 3] = sphere.radius + 0.1;
      }
      this.spheres.set(source, bounds);
    }
    // Transform six clip planes once per group instead of transforming
    // every sphere from its building's local frame on every camera move.
    const e = source.matrixWorld.elements;
    const planes = this.planes;
    for (let j = 0; j < 6; j++) {
      const plane = frustum.planes[j],
        { x, y, z } = plane.normal;
      const a = x * e[0] + y * e[1] + z * e[2];
      const b = x * e[4] + y * e[5] + z * e[6];
      const c = x * e[8] + y * e[9] + z * e[10];
      const d = x * e[12] + y * e[13] + z * e[14] + plane.constant;
      const scale = 1 / Math.sqrt(a * a + b * b + c * c);
      planes[j * 4] = a * scale;
      planes[j * 4 + 1] = b * scale;
      planes[j * 4 + 2] = c * scale;
      planes[j * 4 + 3] = d * scale;
    }
    const slots = this.slots.array;
    outer: for (let i = 0; i < source.count; i++) {
      const k = 4 * i;
      for (let j = 0; j < 24; j += 4) {
        if (
          planes[j] * bounds[k] +
            planes[j + 1] * bounds[k + 1] +
            planes[j + 2] * bounds[k + 2] +
            planes[j + 3] <
          -bounds[k + 3]
        )
          continue outer;
      }
      if (slots[this.length] !== base + i) {
        this.firstChange = Math.min(this.firstChange, this.length);
        slots[this.length] = base + i;
      }
      this.length++;
    }
  }
  private planes = new Float64Array(24);

  flush() {
    this.shape.instanceCount = this.length;
    if (this.firstChange < this.length) {
      const start = Math.min(this.firstChange, this.slots.updateRanges[0]?.start ?? Infinity);
      this.slots.clearUpdateRanges();
      this.slots.addUpdateRange(start, this.length - start);
      this.slots.needsUpdate = true;
    }
    this.firstChange = Infinity;
    this.length = 0;
    return this.shape.instanceCount;
  }

  dispose() {
    this.shape.dispose();
  }
}
