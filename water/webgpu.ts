import { ResidentModels } from '../gpu/resident';
import { surfaces } from '../model';
import { east, south } from '../island/navigation';
import { waterPatches } from './patches';
import { HarbourPipeline } from '../gpu/batches';
import type { Illumination } from '../lighting/sky';
import { dockLights } from '../gpu/lamps';
import { windows } from '../gpu/places';
import { scenery, brushNode } from '../gpu/finishes';
import * as T from 'three/webgpu';
import { enamel, fleetPaint, shoreline } from './shore';
import { computeWind } from './compute';
import { skyNodes, wakeNodes, waterNodes } from './nodes';
import { reflectedCamera, reflectionCache } from './mirror';
import type { Frame } from '../scene';
import type { Look } from '../studio/look';

export async function waterRenderer(
  scene: T.Scene,
  gl: import('three').WebGLRenderer,
  gpu: T.WebGPURenderer,
  island: T.Material,
  light: Illumination,
  display: T.DirectRenderPipeline,
  invalidate: () => void,
) {
  const sea = scene.children.find((o) => o.userData.pickSurface === 'water') as T.Mesh<
    T.BufferGeometry,
    T.ShaderMaterial
  >;
  const sun = scene.children.find((o) => o instanceof T.DirectionalLight) as T.DirectionalLight;
  if (!sea.material.uniforms.windMap) return;
  const groveStudy =
    (import.meta.env.DEV || import.meta.env.MODE === 'woodland') && !!document.body.dataset.cove;
  let bank: ReturnType<typeof import('../fulford/ledges').ledges> | undefined;
  let loadingBank = false,
    bankFailed = false,
    disposed = false;
  let plants: ReturnType<typeof import('../fulford/cove').cove> | undefined;
  let previousPlants = false;
  const wind = await computeWind(gpu);
  const surface = sea.geometry;
  const patches = waterPatches(surface);
  const target = new T.RenderTarget(896, 576, { type: T.HalfFloatType });
  const projection = new T.Matrix4();
  // Keep the launch in registration on every tracking frame while reusing
  // the world-projected shoreline. The overlay is only used on the open-water
  // Grand Banks route. Other boats can pass behind piles and need full depth.
  const moving = new T.RenderTarget(896, 576, { type: T.HalfFloatType });
  const movingProjection = new T.Matrix4();
  const launch = scene.getObjectByName('Grand Banks passage');
  const wake = scene.getObjectByName('Grand Banks wake');
  const layer = 1;
  const lamps = scene.children.filter((o) => o instanceof T.Light);
  let split = false;
  const camera = new T.PerspectiveCamera(),
    reflected = new T.PerspectiveCamera();
  const refresh = reflectionCache();
  // Share one shadow pass across the water and lit materials. Keep the WebGL
  // depth texture separate so a lost device can fall back on the same frame.
  const originalShadow = sun.shadow;
  const shadow = originalShadow.clone();
  const shade = new T.ShadowNode(sun, shadow);
  Object.assign(shadow, { shadowNode: shade });
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;
  const ocean = waterNodes(
    sea.material.uniforms,
    wind.texture,
    target.texture,
    projection,
    shade,
    moving.texture,
    movingProjection,
    patches?.position,
  );
  const materials = new Map<T.ShaderMaterial, Pick<typeof ocean, 'material' | 'update'>>();
  materials.set(sea.material, ocean);
  const lights = dockLights(scene);
  // Async material compilation can read the light after draw() restores its
  // WebGL shadow. Point both references at the same cached WebGPU node for
  // the frozen study. WebGL continues to use its own depth texture.
  const fallback = originalShadow as typeof originalShadow & { shadowNode?: T.ShadowNode };
  const savedNode = groveStudy ? fallback.shadowNode : undefined;
  if (groveStudy) fallback.shadowNode = shade;
  gpu.shadowMap.enabled = true;
  let previous: Look | undefined;
  let previousPhase = NaN;
  let previousBank: T.Object3D | undefined;
  function dispose() {
    if (groveStudy) {
      disposed = true;
      if (fallback.shadowNode === shade) {
        if (savedNode) fallback.shadowNode = savedNode;
        else delete fallback.shadowNode;
      }
      bank?.dispose();
      plants?.dispose();
    }
    gl.shadowMap.needsUpdate = true;
    lights.dispose();
    ocean.dispose();
    wind.dispose();
    patches?.dispose();
    target.dispose();
    moving.dispose();
    shadow.dispose();
    for (const nodes of materials.values()) nodes.material.dispose();
  }
  const original = sea.onBeforeRender;
  const coast = shoreline();
  const fleet = fleetPaint();
  brushNode(fleet, 'detail');
  enamel(fleet, light, sun);
  const finish = scenery(gpu, sun, light);
  // Compilation continues after the WebGL materials are restored. Keep a
  // stable GPU view of each batch, sharing its live transforms and colours.
  // A separate hullTint prevents Three from tinting the fittings as well.
  const batches = new WeakMap<T.InstancedMesh, T.InstancedMesh<T.BufferGeometry, T.Material>>();
  function fleetBatch(mesh: T.InstancedMesh) {
    let batch = batches.get(mesh);
    if (!batch) {
      const shape = new T.BufferGeometry().setIndex(mesh.geometry.index);
      for (const name of ['position', 'normal', 'color', 'cover', 'coverage'])
        shape.setAttribute(name, mesh.geometry.getAttribute(name));
      // WebGPU cannot read a single packed byte as a float vertex attribute.
      const src = mesh.geometry.getAttribute('_finish');
      shape.setAttribute(
        'finish',
        new T.BufferAttribute(
          Float32Array.from({ length: src.count }, (_, i) => src.getX(i)),
          1,
        ),
      );
      shape.setAttribute('hullTint', mesh.instanceColor!);
      batch = new T.InstancedMesh(shape, fleet, 0);
      batch.instanceMatrix = mesh.instanceMatrix;
      batch.receiveShadow = mesh.receiveShadow;
      batch.matrixAutoUpdate = false;
      batches.set(mesh, batch);
    }
    batch.castShadow = mesh.castShadow;
    batch.count = mesh.count;
    batch.boundingSphere = mesh.boundingSphere;
    batch.matrixWorld.copy(mesh.matrixWorld);
    batch.layers.mask = mesh.layers.mask;
    return batch;
  }
  const resident = new ResidentModels(scene, surfaces);
  brushNode(resident.material, 'detail', '', resident.local);
  light.illuminate(resident.material, true);
  const pipeline = new HarbourPipeline(camera, reflected, (mesh, source) => {
    if (
      mesh instanceof T.InstancedMesh &&
      mesh.instanceColor &&
      mesh.geometry.hasAttribute('_finish') &&
      mesh.geometry.hasAttribute('cover')
    ) {
      return fleetBatch(mesh);
    }
    const mapped =
      mesh.name === 'Salt Spring Island'
        ? island
        : (coast(mesh) ?? (source instanceof T.ShaderMaterial ? undefined : finish(source)));
    if (mapped) return mapped;
    if (!(source instanceof T.ShaderMaterial)) return source;
    const material = source;
    const u = material.uniforms;
    if (!materials.has(material)) {
      if (u.horizon && !u.zenith) materials.set(material, windows(u));
      else if (u.zenith) materials.set(material, skyNodes(u));
      else if (u.brightness && u.seconds) materials.set(material, wakeNodes(u));
    }
    const nodes = materials.get(material);
    if (!nodes) throw Error('Unsupported harbour shader: ' + mesh.name);
    nodes.update();
    return nodes.material;
  }, resident);
  gpu.drawingPipeline = pipeline;
  function draw(
    source: T.PerspectiveCamera,
    { seconds, phase, look, refreshReflection, trackLaunch }: Frame,
    prepare?: 'view' | 'mirror' | 'shadow',
  ) {
    const autoUpdate = scene.matrixWorldAutoUpdate;
    let blocks: T.Object3D | undefined;
    let planted = false;
    if (groveStudy) {
      const showPlants = document.body.dataset.cove === 'Plants' || document.body.dataset.cove === 'Both';
      const range = Math.hypot(source.position.x - east + 48, source.position.z - south + 34, source.position.y);
      if (range < 480) {
        if (!loadingBank) {
          loadingBank = true;
          void import('../fulford/cove')
            .then((module) => {
              if (disposed) return;
              plants = module.cove(invalidate);
              invalidate();
            })
            .catch((error) => console.warn('Keeping the existing trees', error));
          void import('../fulford/ledges')
            .then((module) => {
              if (disposed) return;
              bank = module.ledges(invalidate, { shade, sun });
              invalidate();
            })
            .catch((error) => {
              console.warn('Keeping original shoreline', error);
              bankFailed = true;
              if (!disposed) invalidate();
            });
        }
        blocks = bank?.select(range, sea.position.y, phase, !!look, showPlants);
      }
      if (blocks) scene.add(blocks);
      planted = !!plants && blocks instanceof T.Mesh && showPlants;
      if (planted && plants && blocks instanceof T.Mesh) {
        plants.update(blocks.geometry, blocks.name === 'North cove near');
        scene.add(plants.group);
      }
      if (previousPlants !== planted) {
        gl.shadowMap.needsUpdate = true;
        previousPlants = planted;
      }
    }
    try {
      source.updateMatrixWorld();
      camera.copy(source);
      light.update(seconds, phase, sea.position.y);
      wind.update(seconds);
      const changedScene = gl.shadowMap.needsUpdate;
      if (changedScene) {
        shadow.camera.copy(originalShadow.camera);
        shadow.bias = originalShadow.bias;
        shadow.normalBias = originalShadow.normalBias;
        shadow.needsUpdate = true;
        if (!prepare) gl.shadowMap.needsUpdate = false;
      }
      sun.shadow = shadow;
      // Leave the WebGL materials available to the simulation and to the fallback renderer.
      lights.show();
      pipeline.active = true;
      sea.onBeforeRender = () => {};
      const level = sea.position.y + (sea.userData.otterMirror ?? 0);
      if (prepare === 'view') {
        if (patches) sea.geometry = patches.select(source, level);
        return gpu.compileAsync(scene, camera);
      }
      // Three skips ShadowNode rendering during compileAsync. Compile the
      // casters explicitly against the depth target allocated by the view.
      if (prepare === 'shadow') {
        if (!shadow.map) return;
        shadow.updateMatrices(sun);
        const hidden: T.Mesh[] = [];
        scene.traverseVisible((object) => {
          if (object instanceof T.Mesh && !object.castShadow) {
            hidden.push(object);
            object.visible = false;
          }
        });
        const original = scene.overrideMaterial;
        scene.overrideMaterial = shade.getShadowMaterial();
        gpu.setRenderTarget(shadow.map);
        try {
          return gpu.compileAsync(scene, shadow.camera);
        } finally {
          gpu.setRenderTarget(null);
          scene.overrideMaterial = original;
          for (const object of hidden) object.visible = true;
        }
      }
      if (prepare === 'mirror') {
        reflectedCamera(source, level, reflected, projection);
        sea.visible = false;
        gpu.setRenderTarget(target);
        try {
          return gpu.compileAsync(scene, reflected);
        } finally {
          gpu.setRenderTarget(null);
        }
      }
      // The mirror, launch overlay, shadows and screen use the same world
      // transforms. Only the camera, layers and visibility change between them.
      if (autoUpdate) {
        scene.updateMatrixWorld();
        scene.matrixWorldAutoUpdate = false;
      }
      const separate = !!(
        launch?.visible &&
        wake?.visible &&
        trackLaunch &&
        refreshReflection &&
        look?.reflections !== 0 &&
        source.position.y > level
      );
      const changed =
        (groveStudy && previousBank !== blocks) ||
        changedScene ||
        previous !== look ||
        phase !== previousPhase ||
        split !== separate;
      if (groveStudy) previousBank = blocks;
      previous = look;
      previousPhase = phase;
      split = separate;
      ocean.overlay.value = split ? 1 : 0;
      if (look?.reflections !== 0 && source.position.y > level) {
        sea.visible = false;
        if (refresh(source, seconds, level, changed || (!!refreshReflection && !split))) {
          reflectedCamera(source, level, reflected, projection);
          if (split) launch!.visible = wake!.visible = false;
          try {
            // DirectRenderPipeline leaves offscreen targets linear. Use the same
            // context for both cameras so updating shadows in the mirror does
            // not invalidate every caster again in the display pass.
            gpu.setRenderTarget(target);
            // The sandstone lip hides the smallest plants from the reflected eye.
            if (groveStudy && planted && plants) plants.groundCover.visible = false;
            display.render(scene, reflected);
          } finally {
            if (groveStudy && planted && plants) plants.groundCover.visible = blocks?.name === 'North cove near';
            if (split) launch!.visible = wake!.visible = true;
          }
        }
        if (split && launch && wake) {
          reflectedCamera(source, level, reflected, movingProjection);
          const alpha = gpu.getClearAlpha();
          reflected.layers.set(layer);
          launch.traverse((o) => o.layers.enable(layer));
          wake.layers.enable(layer);
          for (const o of lamps) o.layers.enable(layer);
          try {
            gpu.setClearAlpha(0);
            gpu.setRenderTarget(moving);
            display.render(scene, reflected);
          } finally {
            gpu.setClearAlpha(alpha);
            for (const o of lamps) o.layers.disable(layer);
            launch.traverse((o) => o.layers.disable(layer));
            wake.layers.disable(layer);
          }
        }
        gpu.setRenderTarget(null);
        sea.visible = true;
      }
      if (patches) sea.geometry = patches.select(source, level);
      display.render(scene, camera);
      if (groveStudy) {
        const status = blocks?.name || (bankFailed || bank?.unavailable ? 'Sandstone unavailable' : 'Loading');
        if (document.body.dataset.rockReady !== status) {
          document.body.dataset.rockReady = status;
          const caption = document.querySelector('#compare small');
          if (caption) caption.textContent = 'Fulford Harbour · Illustrative woodland · ' + status;
        }
      }
    } finally {
      if (groveStudy) {
        blocks?.removeFromParent();
        if (planted) plants?.group.removeFromParent();
      }
      scene.matrixWorldAutoUpdate = autoUpdate;
      sea.visible = true;
      sea.geometry = surface;
      lights.hide();
      sun.shadow = originalShadow;
      sea.onBeforeRender = original;
      pipeline.active = false;
    }
  }
  return { draw, dispose };
}
