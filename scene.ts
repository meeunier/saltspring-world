import { nearFulford } from './island/navigation';
import type { LoadedRoad } from './road';
import { constrained } from './network/connection';
import { receptionCat } from './hastings/george';
import { prepareTextures } from './pigment';
import { waterline } from './gpu/bindings';
import { BoatView, type BoatTarget } from './boats/lod';
import * as T from 'three';
import { breeze, loadPlants } from './planting';
import { buildings } from './study/detail';
import { shopGlass } from './downtown/mouats-glass';
import { CLAPBOARD_GEO } from './downtown/mouats-detail';
import { boardwalk } from './waterfront/boardwalk';
import { parking } from './downtown/car';
import { detailLevel } from './detail';
import { landscape } from './land';
import { riverOtters } from './river-otter';
import { marina } from './marina';
import { meadow } from './hastings/sheep';
import { lighting } from './light';
import { createPedestrian } from './walk/pedestrian';
import { harbourWater } from './water/harbour';
import { seaDetail } from './sea';
import { clusters } from './clusters';
import { movingShadows } from './lighting/shadows';
import { film, supportsFilm } from './lighting/film';
import { loadCloseGround } from './street/ground';
import { verge } from './street/verge';

export type Frame = {
  look?: import('./studio/look').Look;
  drawWater?: (camera: T.PerspectiveCamera, frame: Frame) => boolean;
  refreshReflection?: boolean;
  preview?: () => void;
  trackLaunch?: boolean;
  offscreen?: (draw: (gpu: import('three/webgpu').WebGPURenderer) => void) => boolean;
  moving: boolean;
  boatTarget?: BoatTarget;
  seconds: number;
  level: number;
  phase: number;
  radius: number;
  closeDock?: boolean;
  shore?: { x: number; y: number; z: number };
  followStop?: boolean;
  // Whoever is walking or riding. Shadows follow them and cars wait for them.
  person?: { x: number; y: number; z: number };
  // They moved, and so did their shadow.
  strode?: boolean;
  shadowCenter?: { x: number; z: number };
};

// Three updates hidden children as well. Skip the entire distant village
// during a Fulford visit and refresh its transforms when it returns.
class GangesGroup extends T.Group {
  override updateMatrixWorld(force?: boolean) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}

// Assemble the 3D world independently of tour navigation and HTML controls.
export async function createScene(
  renderer: T.WebGLRenderer,
  tourCamera: T.PerspectiveCamera,
  invalidate: () => void,
  onTerrain: () => void,
  gpuPreview = true,
  spectralWater = true,
) {
  const boats = new BoatView();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new T.Scene();
  const docks = new T.Group();
  function refresh() {
    invalidate();
    renderer.shadowMap.needsUpdate = true;
  }
  const textures = prepareTextures();
  let usingWebGPU = false;
  // The WebGPU preview keeps its own colour pipeline.
  const print = !gpuPreview && supportsFilm(renderer) ? film(renderer) : undefined;
  const compile = (root: T.Object3D, view: T.Camera) =>
    print ? print.prepare(() => renderer.compileAsync(root, view, scene)) : renderer.compileAsync(root, view, scene);
  const [{ floats, tide, updateBuoys, updateSurfaces, fuelStation, updateBoats, updateFleet, movingBoats }, terrain] = await Promise.all([
    marina(docks, refresh, async (model) => {
      // Once WebGPU is drawing the harbour, a WebGL compile only delays display.
      if (!usingWebGPU) await compile(model, tourCamera);
    }),
    landscape(scene, onTerrain),
  ]);
  // Boats move independently. Only the fuel station participates in the
  // floating building collision index.
  terrain.obstacles.collect(fuelStation, true);
  scene.add(docks);
  const detail = detailLevel(scene);
  const buildingsAtEye = buildings(scene, terrain.surface, terrain.coast.coastMat, refresh);
  const updateGlass = shopGlass(scene, refresh);
  const updateBoardwalk = boardwalk(scene, terrain.ground, refresh, CLAPBOARD_GEO);
  const cars = parking(scene, refresh);
  // Its blades light themselves in a WebGL shader.
  const updateVerge = verge(scene, invalidate, !gpuPreview, terrain);
  const updateSheep = meadow(scene, terrain, renderer, invalidate);
  const updateGeorge = receptionCat(scene, terrain.meshHeight, invalidate);
  const pedestrian = createPedestrian();
  pedestrian.root.visible = false;
  pedestrian.root.userData.ignorePick = true;
  scene.add(pedestrian.root);
  // Keep the Ganges batches together. From Fulford they are more than
  // 7 km away, outside both the harbour fog and the local shadow volume.
  const ganges = new GangesGroup();
  ganges.name = 'Ganges scenery';
  ganges.add(...scene.children.slice());
  scene.add(ganges);
  const wildlife = riverOtters(floats, invalidate);
  const paint = lighting(scene, renderer, terrain, await textures, wildlife.wakes);
  const water = harbourWater(renderer, scene, spectralWater);
  const sea = gpuPreview ? undefined : seaDetail(water.surface, wildlife.wakes, water.supported ? water : undefined);
  const gather = gpuPreview ? undefined : clusters(ganges);
  const moveShadows = gpuPreview ? () => { renderer.shadowMap.needsUpdate = true; } :
    movingShadows(renderer, scene, () => [pedestrian.root, ...scene.children.filter((o) => o.userData.mover)]);
  let firstFrame = true;
  let warmStreetAt = Infinity;
  let tideCamera: { x: number; z: number } | undefined;
  let tideOrigin = '';
  const originKey = (p: { x: number; z: number }) => `${Math.floor(p.x * 4)},${Math.floor(p.z * 4)}`;

  function updateTide(
    level: number,
    seconds: number,
    phase: number,
    sample?: Parameters<typeof tide>[3],
  ) {
    const surface = sample ?? water.height(tideCamera);
    tideOrigin = surface ? tideCamera ? originKey(tideCamera) : '' : 'plain';
    wildlife.move(seconds, surface);
    waterline.value = level;
    return tide(level, seconds, phase, surface);
  }

  // Cars join the streets once the village has settled.
  let cruise: ReturnType<typeof import('./traffic').createTraffic> | undefined;
  let calling = false;
  function drive(camera: T.PerspectiveCamera, frame: Frame) {
    if (reduced.matches || frame.radius > 900) {
      if (cruise?.stop()) renderer.shadowMap.needsUpdate = true;
      return;
    }
    if (!cruise) {
      if (calling || firstFrame) return;
      calling = true;
      void Promise.all([import('./traffic'), import('./town').then((town) => town.streets())]).then(([{ createTraffic }, { roads }]) => {
        cruise = createTraffic(scene, terrain, roads);
        if (road) cruise.open(road);
        if (import.meta.env.DEV) Object.assign(window, { traffic: cruise });
      }).catch(() => { setTimeout(() => { calling = false; }, 30_000); });
      return;
    }
    if (cruise.update(camera, frame.seconds, frame.phase, frame.person)) moveShadows();
  }

  // With the road between the villages loaded, Ganges stays until it is well out of sight.
  // The road grows its own grass, so the village's stops where it begins.
  const away = new T.Vector3(0, 9999, 0);
  let road: LoadedRoad | undefined;
  function openRoad(loaded: LoadedRoad) {
    road = loaded;
    cruise?.open(loaded);
    refresh();
  }

  let updateScenery = false;
  function updateCamera(camera: T.PerspectiveCamera) {
    const nearby = !nearFulford(camera.position, road ? 1500 : undefined);
    if (ganges.visible !== nearby) {
      ganges.visible = nearby;
      renderer.shadowMap.needsUpdate = true;
    }
    if (!nearby) return;
    detail(camera.position);
    updateScenery = true;
    updateBoardwalk(camera.position);
    updateBuoys(camera);
  }

  function draw(camera: T.PerspectiveCamera, frame: Frame) {
    let deferScenery = false;
    const { seconds, level, phase, radius, closeDock, shore, followStop } = frame;
    breeze.value = reduced.matches ? 0 : seconds;
    waterline.value = level;
    // Choose the water first, so that everything afloat sits on the one drawn.
    water.surface.position.y = level;
    sea?.update(camera);
    if (radius < 170 && !firstFrame && !constrained(0.4)) void loadCloseGround(refresh, gpuPreview ? ['asphalt'] : undefined);
    if (ganges.visible) {
      if (fuelStation.detail.prepare(camera, frame.look, !!closeDock)) renderer.shadowMap.needsUpdate = true;
      boats.set(camera, renderer.domElement.clientHeight, performance.now(), reduced.matches, frame.boatTarget);
      updateBoats(boats);
      updateFleet(boats);
      const slow = constrained();
      const loadingBoat = (!firstFrame || frame.boatTarget) && boats.queue.run(invalidate, frame.moving, slow);
      // During a boat visit, avoid sharing its download with car models
      // and close-up textures. On a slow link keep the distant scenery.
      deferScenery = loadingBoat || (slow && (frame.moving || !!frame.boatTarget));
      // Prepare the close street materials once the harbour has settled.
      // A boat visit or a constrained connection keeps the on-demand path.
      if (performance.now() >= warmStreetAt && !loadingBoat && !frame.moving &&
          !frame.boatTarget && radius < 2100 && !constrained(1)) {
        warmStreetAt = Infinity;
        updateBoardwalk(camera.position, true);
        updateGlass(camera.position, phase, renderer);
        void compile(ganges, camera);
        if (sea) void compile(sea.spare, camera);
      }
      if (updateScenery) {
        // The public cars are built on the device, so they need not wait.
        if (cars.local || !deferScenery) cars(camera.position);
        if (!deferScenery) {
          updateScenery = false;
          updateSurfaces(camera.position);
        }
      }
      terrain.coast.update(camera.position, refresh, !deferScenery);
      tideCamera = camera.position;
      const activeHeight = water.height(camera.position);
      const nextOrigin = activeHeight ? originKey(camera.position) : 'plain';
      if (nextOrigin !== tideOrigin) {
        tideOrigin = nextOrigin;
        wildlife.move(seconds, activeHeight);
        tide(level, seconds, phase, activeHeight);
      }
    }
    wildlife.animate(seconds, camera.position, phase);
    drive(camera, frame);
    if (frame.strode) moveShadows();
    const { person } = frame;
    const sun = person
      ? paint(seconds, level, phase, radius, false, { x: person.x, y: Math.round(person.y), z: person.z }, true, person, frame.look)
      : paint(seconds, level, phase, radius, !!closeDock, shore, followStop, frame.shadowCenter, frame.look);
    if (ganges.visible) {
      updateSheep(camera, seconds, sun, phase, frame.offscreen);
      updateGeorge(camera.position, seconds);
      buildingsAtEye(camera.position, phase);
      // Keep drawing until the grass has grown in.
      if (updateVerge(road?.land.covers(camera.position.x, camera.position.z) ? away : camera.position, breeze.value, !deferScenery)) invalidate();
      updateGlass(camera.position, phase);
      gather?.(camera.position, camera.zoom);
    }
    // Keep the mirror clip plane at the nearest swimmer's waterline.
    water.surface.userData.otterMirror = wildlife.mirror(camera.position, level);
    usingWebGPU = frame.drawWater?.(camera, frame) ?? false;
    if (!usingWebGPU) {
      if (frame.preview) return frame.preview();
      // The otters have moved since.
      sea?.update(camera);
      water.update(seconds, frame.refreshReflection);
      if (print) print.render(scene, camera, { radius, phase, seconds });
      else renderer.render(scene, camera);
    }
    if (firstFrame) {
      firstFrame = false;
      performance.mark('harbour-detail');
      if (!gpuPreview) warmStreetAt = performance.now() + 500;
      // Start with procedural foliage and silhouettes. Invalidate even in
      // reduced motion so the queue runs without requiring a user gesture.
      requestAnimationFrame(() => {
        void loadPlants(refresh);
        invalidate();
      });
    }
  }
  return { wildlife, scene, terrain, tide: updateTide, water, pedestrian, movingBoats, updateCamera, openRoad, draw };
}
