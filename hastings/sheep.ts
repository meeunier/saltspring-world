import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadWoodland } from '../planting';
import { sunlight } from './pasture';
import { pastureGrass } from './grass';
import { createFlock } from './flock';

type Animal = ReturnType<typeof createFlock>['sheep'][number];
type Height = (x: number, z: number) => number;

async function loadSheep() {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  return new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(new URL('./sheep.glb', import.meta.url).href);
}

function rig(model: GLTF, animal: Animal, index: number) {
  const root = clone(model.scene);
  const body = root.getObjectByName('sheep') as T.SkinnedMesh;
  body.receiveShadow = true;
  const material = (body.material as T.MeshStandardMaterial).clone();
  material.color.set(['#f5ede6', '#dcd6cf', '#e2e7e6', '#f4e2ce'][index % 4]);
  body.material = material;
  const mixer = new T.AnimationMixer(root);
  const action = (name: string) =>
    mixer.clipAction(T.AnimationClip.findByName(model.animations, name)!).play();
  const walk = action('walk'),
    idle = action('idle'),
    graze = action('graze');
  idle.time = graze.time = index * 0.73;
  walk.paused = true;
  return {
    root,
    pose(dt: number) {
      // The source walk covers one metre per second at the authored scale.
      walk.time = animal.stride % walk.getClip().duration;
      walk.weight = animal.walk;
      graze.weight = animal.graze * (1 - animal.walk);
      idle.weight = 1 - walk.weight - graze.weight;
      mixer.update(dt * animal.pace);
    },
  };
}

// Soft contact under the fleece. The island sun's cached shadow map is
// static between camera changes, so moving animals must stay out of it.
function contactMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, 'rgba(18,24,11,.72)');
  shade.addColorStop(0.49, 'rgba(21,28,14,.47)');
  shade.addColorStop(1, 'rgba(21,28,14,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  return new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

export function meadow(
  scene: T.Scene,
  { axis, meshHeight: height, surface }: { axis: Int16Array; meshHeight: Height; surface: T.Material },
  renderer: T.WebGLRenderer,
  invalidate: () => void,
) {
  const { sheep, advance } = createFlock();
  const field = new T.Group();
  scene.add(field);
  const animals = new T.Scene();
  field.add(animals);
  let cast: ReturnType<typeof sunlight> | undefined;
  let tufts: ReturnType<typeof pastureGrass> | undefined;
  const sphere = new T.SphereGeometry(1, 8, 6);
  function batch(geometry: T.BufferGeometry, material: T.Material, count = sheep.length) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    field.add(mesh);
    return mesh;
  }
  // Inexpensive silhouettes also cover slow or failed loads.
  const fleece = batch(sphere, new T.MeshLambertMaterial({ color: '#e8dfcd' }));
  const face = batch(sphere, new T.MeshLambertMaterial({ color: '#342e2a' }));
  const legs = batch(new T.CylinderGeometry(0.034, 0.025, 0.38, 5), face.material, sheep.length * 4);
  const shadows = batch(new T.PlaneGeometry(1.12, 1.55).rotateX(-Math.PI / 2), contactMaterial());
  shadows.userData.ignorePick = true;
  const stock = sheep.map((animal) => {
    const root = new T.Group();
    root.scale.setScalar(animal.scale);
    animals.add(root);
    return { animal, root, detail: undefined as ReturnType<typeof rig> | undefined };
  });
  const view = new T.Frustum(),
    projection = new T.Matrix4();
  const pasture = new T.Sphere(new T.Vector3(-93, 16, -373), 36);
  const normal = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  const pose = new T.Object3D();
  let previous = 0,
    loading = false,
    retry = 0;
  let model: GLTF | undefined;
  return (camera: T.PerspectiveCamera, seconds: number, sun: T.Vector3, phase: number, offscreen?: import('../scene').Frame['offscreen']) => {
    const dt = Math.min(0.15, seconds - previous);
    previous = seconds;
    view.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const distance = camera.position.distanceTo(pasture.center);
    const near = distance < 42;
    // Grass extends beyond the flock. Let its individual batches cull up close.
    field.visible = near || (distance < 620 + pasture.radius && view.intersectsSphere(pasture));
    if (!field.visible) return;
    if (!model && !loading && distance < 55 + pasture.radius && performance.now() >= retry) {
      loading = true;
      void loadSheep()
        .then((result) => {
          model = result;
          invalidate();
        })
        .catch(() => {
          loading = false;
          retry = performance.now() + 30_000;
        });
    }
    if (dt > 0) advance(dt);
    if (near && !tufts) {
      loadWoodland(invalidate);
      tufts = pastureGrass(height);
      field.add(tufts.group);
      new T.TextureLoader().load(new URL('./leafy-grass.webp', import.meta.url).href, (map) => {
        map.colorSpace = T.SRGBColorSpace;
        map.wrapS = map.wrapT = T.RepeatWrapping;
        map.anisotropy = 8;
        surface.userData.pasture.value = map;
        invalidate();
      });
    }
    if (tufts) tufts.group.visible = near;
    let far = 0;
    stock.forEach((item, i) => {
      const { animal, root } = item;
      const { x, z, yaw } = animal;
      root.position.set(x, height(x, z), z);
      normal.set(height(x - 0.5, z) - height(x + 0.5, z), 1, height(x, z - 0.5) - height(x, z + 0.5));
      root.quaternion.setFromUnitVectors(up, normal.normalize());
      root.rotateY(yaw);
      root.updateMatrix();
      shadows.setMatrixAt(i, root.matrix);
      const close = model && camera.position.distanceToSquared(root.position) < 42 ** 2;
      if (model && close && !item.detail) {
        item.detail = rig(model, animal, i);
        root.add(item.detail.root);
      }
      root.visible = !!close;
      if (close) {
        item.detail!.pose(dt);
      } else {
        pose.position.set(0, 0.51, 0);
        pose.scale.set(0.26, 0.29, 0.51);
        pose.updateMatrix();
        fleece.setMatrixAt(far, pose.matrix.premultiply(root.matrix));
        pose.position.set(0, 0.69 - animal.graze * 0.5, 0.51);
        pose.scale.set(0.12, 0.15, 0.16);
        pose.updateMatrix();
        face.setMatrixAt(far, pose.matrix.premultiply(root.matrix));
        pose.scale.setScalar(1);
        for (let leg = 0; leg < 4; leg++) {
          const swing = Math.sin(animal.stride * 7.54 + leg * 1.57) * animal.walk * 0.42;
          pose.position.set(leg % 2 ? 0.1 : -0.1, 0.19, (leg < 2 ? 0.26 : -0.3) + 0.19 * swing);
          pose.rotation.x = -swing;
          pose.updateMatrix();
          legs.setMatrixAt(far * 4 + leg, pose.matrix.premultiply(root.matrix));
        }
        pose.rotation.x = 0;
        far++;
      }
    });
    if (near && far < sheep.length) {
      if (!cast) {
        cast = sunlight(animals, axis, height);
        cast.mesh.userData.ignorePick = true;
        field.add(cast.mesh);
      }
      const shadow = cast;
      if (!offscreen?.(gpu => shadow.update(gpu, sun, phase, distance)))
        shadow.update(renderer, sun, phase, distance);
    }
    if (cast) cast.mesh.visible = near && far < sheep.length;
    if (near) tufts?.update(seconds, distance, cast?.mesh.visible ? cast : undefined);
    face.count = fleece.count = far;
    legs.count = far * 4;
    for (const mesh of [shadows, face, fleece, legs]) mesh.instanceMatrix.needsUpdate = true;
  };
}
