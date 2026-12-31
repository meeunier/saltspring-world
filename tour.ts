import { mapRenderer } from './gpu/preference';
import { usage } from './usage';
import { buildWorldUrl } from './world/codec';
import { personalWorld } from './personal-world';
import { wheelInput, type WheelPreference } from './wheel';
import { rememberMap, constrained } from './network/connection';
import { crossingLift, east, fulford, islandView, legacyView, lens, maxRadius, nearFulford, south, travelDuration, worldPose } from './island/navigation';
import { FULFORD_STOPS } from './fulford/views';
import { nearRoad, roadStops } from './road/places';
import { georgeAt } from './hastings/george-path';
import { rescueLaunch, rescueLaunchPose } from './boats/rescue-launch';
import { expedition, expeditionPose } from './boats/expedition';
import { sloop } from './boats/sloop';
import { motorYacht } from './boats/motor-yacht';
import { cruiser } from './boats/cruiser';
import { pilothouseBerth } from './boats/pilothouse';
import { berth } from './boats/ketch';
import { openingRenderer } from './overview/draw';
import { openingScene } from './overview/view';
import { overviewUrl, skylineUrl } from './overview/source';
import { isOverview } from './overview/codec';
import { dinghyDock } from './boats/dinghy-dock';
import { dragMode, gestures, interruptsTravel, pinchRotation, waterOffset, overviewTilt, ZoomSteps, type Drag, type Pinch, type Point } from './gestures';
import { buoyPoint } from './moorings';
import { motorYachtTilt, initialView, overviewScale, pillApproach, placeCamera, shoreZoomFloor, streetTilt, storefrontZoom, views } from './camera';
import { shopStops } from './downtown/stops';
import { layoutPins, type Position } from './pin-layout';
import { estateStops } from './hastings/stops';
import { shoreStops, shorePose, pickFronts, type ShoreStop } from './waterfront/stops';
import { fuelPoint, fuelPose, fuelTarget, fuelViews, type FuelView } from './fuel-views';
import { otterView, groupView, groupFrame } from './otter-camera';
import { dockCentre, otterCentre } from './boats/floatplane-dock';
import { icon, colors } from './icons';
import { businesses, locationOf } from './landmarks';
import { sites, categories, isAntoineSearch, slug as businessSlug, type Site } from './businesses';
import { WalkController } from './walk/controller';
import { bindWalkPad } from './walk/touch';
import {
  DEFAULT_SKY,
  encodeShareHash,
  SKY_NAMES,
  adaptCameraForViewport,
  buildShareUrl,
  captureCameraSnapshot,
  copyShareUrl,
  isShareHash,
  nativeShareUrl,
  parseShareHash,
  pickVisibleSpot,
  resolveBoatWorldCamera,
  resolvePinWorldPoint,
  spotHeading,
  type MovingBoatId,
  type SharePayload,
  type SpotAnchor,
} from './spot-share';
import {
  buildStorefrontBuildUrl,
  getStorefrontContext,
  isStorefrontBuildHash,
  parseStorefrontBuildHash,
  resolveStorefrontAtWorldPoint,
  type LocalPoint,
  type StorefrontBuild,
  type StorefrontContext,
} from './storefront-chat/spec';
import { mountStorefrontBuild, type MountedStorefrontBuild } from './storefront-chat/scene';
import * as T from 'three';
import '@ui-sdk/web/segmented-control';

const get = <E extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<E>(selector)!;
const loading = get('#loading');
const experience = get('#experience');
const canvas = get<HTMLCanvasElement>('canvas');
const panel = get('main');
const cardActions = get('.card-actions');
const orbitButton = get<HTMLButtonElement>('#orbit');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
type View = (typeof views)[number];
type Pose = {
  x: number;
  z: number;
  y: number;
  r: number;
  angle: number;
  tilt: number;
};
function overview(view: View): Pose {
  const scale = overviewScale(innerWidth / innerHeight);
  if (view === 'island') return islandView(innerWidth / innerHeight);
  if (view === 'fulford') {
    const { x, y, z, angle, tilt, min } = fulford[0];
    return { x, y, z, angle, tilt, r: min * scale };
  }
  if (view === 'harbour') return { x: 87, z: 388, y: 0, r: 990 * scale, angle: 0.26, tilt: 0.69 };
  return { x: -8, z: -30, y: 0, r: 309 * scale, angle: 1.19, tilt: 0.61 };
}

const dinghy = 'Dinghy Dock';
const airDock = 'Floatplane dock';
const taxiway = 'Floatplane taxiway';
const field = 'Mooring field';
const airline = 'Harbour Air Otter';
const buoy = 'Taxiway buoy';
const sailboats: Record<string, Pose> = {
  'Saturna 33': { x: 368, z: 243, y: 3, r: 19, angle: 1.71, tilt: 0.64 },
  'Catalina 22': { x: 331, z: 1017, y: 4, r: 17, angle: -0.05, tilt: 0.17 },
  'Catalina 25': { x: 473, z: 230, y: 4.8, r: 18, angle: -0.56, tilt: 0.21 },
  'Catalina 27': { x: 436, z: 220, y: 4.9, r: 21, angle: 0.46, tilt: 0.29 },
  'Catalina 30': { x: 300, z: 304, y: 5, r: 25, angle: -0.13, tilt: 0.20 },
};
const airViews = [airDock, airline, taxiway, buoy, field, ...Object.keys(sailboats)];
const yachtOverhead = motorYacht.name + ' overhead';
const governmentDock = 'Government dock';
const rescueOverhead = rescueLaunch.name + ' overhead';
const expeditionOverhead = expedition.name + ' overhead';
const cruiserViews: Record<string, Pose> = {
  [cruiser.name]: { ...cruiser.berth, y: 4, r: 22, angle: -2.42, tilt: 0.4 },
  [cruiser.name + ' rig']: { ...cruiser.berth, y: 9, r: 39, angle: -2.56, tilt: 0.22 },
  [cruiser.name + ' overhead']: { ...cruiser.berth, y: 0, r: 55, angle: 0, tilt: 1.49 },
  [cruiser.name + ' waterline']: { ...cruiser.berth, y: 1.9, r: 13.8, angle: 1.04, tilt: 0.1 },
};
const dockViews = [...airViews, ...Object.keys(cruiserViews), dinghy, expedition.name, expeditionOverhead, motorYacht.name, yachtOverhead, governmentDock, rescueLaunch.name, rescueOverhead];
const [pumpX, pumpZ] = fuelPoint(0, 0);
const places = [
  { name: 'Salt Spring Marina', view: 'harbour', x: -18, z: -41 },
  { name: shoreStops[0].name, view: 'marina', x: -101, z: -155 },
  { name: fuelViews[0], view: 'harbour', x: pumpX, z: pumpZ },
  {
    name: 'Ganges',
    view: 'harbour',
    x: 44,
    z: 464,
    text: 'The village waterfront lies south of Salt Spring Marina.',
    r: 472,
    angle: 1.585,
  },
  { name: dinghy, view: 'harbour', ...dinghyDock },
  {
    name: airDock,
    view: 'harbour',
    x: dockCentre.x,
    z: dockCentre.z,
  },
  {
    name: 'Moby’s Pub',
    view: 'marina',
    x: -81,
    z: -174,
    text: 'The pub and patio overlook the marina at the top of the gangway.',
    r: 88,
    angle: 0.88,
  },
  {
    name: 'Gangway',
    view: 'marina',
    x: -72,
    z: -104,
    text: 'The gangway connects the floating docks to shore. Try changing the tide here.',
    r: 83,
    angle: 1.52,
  },
  {
    name: 'Guest docks',
    view: 'marina',
    x: -42,
    z: -27,
    text: 'The guest docks float with the tide.',
    r: 69,
    angle: -0.24,
  },
  {
    name: 'Breakwater',
    view: 'marina',
    x: 61,
    z: 51,
    text: 'Look back across the marina from the outer dock.',
    r: 96,
    angle: 0.46,
  },
  {
    name: 'Hastings House',
    view: 'marina',
    x: 11,
    z: -173,
    text: 'The waterfront estate is beside the marina.',
    r: 62,
    angle: 0.66,
  },
] as const;
type Place = (typeof places)[number];

async function start() {
  const legacy = legacyView(location.pathname, location.hash);
  if (legacy) {
    const hash = typeof legacy === 'string' ? legacy : encodeShareHash({
      kind: 'view',
      camera: { ...worldPose(legacy), zoom: lens(legacy.fov, innerWidth / innerHeight), sky: 'day', tide: 55 },
    });
    history.replaceState(null, '', '/' + location.search + hash);
  }
  // Don't compete with the first mesh download for a second splash image.
  const sunset = window.setTimeout(() => {
    if (!constrained()) loading.classList.add('slow-start');
  }, 2500);
  const stage = get('#loading p');
  loading.dataset.stage = 'shore';
  stage.textContent = 'Preparing the docks and shoreline…';
  const opening = overviewUrl && isOverview(location.hash);
  function createRenderer({ WebGLRenderer }: typeof import('./overview/full')) {
    return new WebGLRenderer({ canvas, antialias: true, alpha: false });
  }
  let renderer = opening ? openingRenderer(canvas) : createRenderer(await import('./overview/full'));
  async function fullRenderer(): Promise<T.WebGLRenderer> {
    if (!('openingPass' in renderer)) return renderer;
    const module = await import('./overview/full');
    const previousDraw = renderer.lastDraw;
    const ratio = renderer.getPixelRatio();
    renderer.dispose();
    const full = createRenderer(module);
    full.setPixelRatio(ratio);
    full.setSize(innerWidth, innerHeight, false);
    renderer = full;
    // Resizing the shared canvas clears it. Paint the current viewpoint in the same task.
    if (previousDraw) full.render(previousDraw.scene, previousDraw.camera);
    lastFrame = '';
    return full;
  }
  const camera = new T.PerspectiveCamera(44, 1, 0.24, 130000);
  let lastFrame = '';
  let studio: ReturnType<typeof import('./studio/panel').openStudio> | undefined;
  async function detailedScene() {
    const [{ createScene }, gl] = await Promise.all([import('./scene'), fullRenderer()]);
    return createScene(gl, camera, () => { lastFrame = ''; }, () => {
      // The terrain and streets have arrived. Overlap lighting downloads
      // with village construction without delaying the aerial opening.
      if (preferGPU && !constrained() && import.meta.env.PROD)
        void import('./lighting/load').then(module => module.warmLighting()).catch(() => {});
      loading.dataset.stage = 'village';
      stage.textContent = 'Building the village…';
    }, preferGPU, spectralWater);
  }
  const params = new URLSearchParams(location.search);
  const { preferGPU, spectralWater } = mapRenderer(navigator, params, matchMedia('(pointer: coarse)').matches);
  let native: Awaited<ReturnType<typeof import('./gpu/renderer').worldRenderer>>;
  async function upgrade() {
    if (!preferGPU) return;
    try {
      const { worldRenderer } = await import('./gpu/renderer');
      native = await worldRenderer(island, canvas, refreshMap, scene, await fullRenderer());
      refreshMap();
    } catch (error) {
      console.warn('Keeping WebGL', error);
    } finally {
      if (!native) usage('g');
    }
  }
  // Ask for the opening picture now. It shares the line with the mesh, not with the controls.
  if (opening && !constrained(0.4, false)) void import('./overview/photo').then(({ takePicture }) => takePicture()).catch(() => {});
  // Download relief alongside the harbour, then stitch the shared boundary
  // using the loaded local heights before constructing the island mesh.
  const relief = import('./island/land').then(async module => ({
    islandTerrain: module.islandTerrain,
    fetchRelief: module.fetchRelief,
    data: await module.fetchRelief(opening ? skylineUrl : ''),
  }));
  const startScene = opening
    ? openingScene(overviewUrl, { render: (world, eye) => renderer.render(world, eye) }).catch(error => {
        console.warn('Opening the full scene directly', error);
        return undefined;
      }) : detailedScene();
  const [first, contours] = await Promise.all([startScene, relief]);
  let aerial = first && 'dispose' in first ? first : undefined;
  // Reuse the opening mesh. Direct island links can request it once on demand.
  let approach = aerial;
  let loadingApproach = false;
  const dress = (view: NonNullable<typeof approach>) => {
    if (constrained(0.4, false)) return;
    return import('./overview/photo').then(({ drape }) => drape(view, () => { lastFrame = ''; }))
      .catch(error => console.warn('Opening picture unavailable', error));
  };
  const dressed = approach && dress(approach);
  function prepareApproach() {
    if (!overviewUrl || approach || loadingApproach) return;
    loadingApproach = true;
    void openingScene(overviewUrl, { render: (world, eye) => renderer.render(world, eye) })
      .then(view => {
        approach = view;
        void dress(view);
        lastFrame = '';
      })
      .catch(() => { loadingApproach = false; });
  }
  const world = first ?? (await detailedScene());
  let wildlife = 'wildlife' in world ? world.wildlife : undefined;
  let { scene, terrain, tide, updateCamera, draw } = world;
  let openRoad = 'openRoad' in world ? world.openRoad : undefined;
  const refreshMap = () => {
    lastFrame = '';
    renderer.shadowMap.needsUpdate = true;
  };
  window.addEventListener('online', refreshMap);
  let village: Awaited<ReturnType<typeof import('./fulford/scene').loadFulford>> | undefined;
  let pendingVillage: Promise<void> | undefined;
  let fetchingVillage = false;
  const villageStatus = get('#village-pending');
  function requestVillage() {
    if (pendingVillage) return pendingVillage;
    fetchingVillage = true;
    pendingVillage = import('./fulford/scene')
      .then(module => module.loadFulford(refreshMap, island.ground, !preferGPU))
      .then(model => {
        village = model;
        scene.add(model.village);
        road?.join(model.village);
        // Link the few approach shaders while the camera is still high.
        // Leave a frame between decoding the terminal and compiling it.
        requestAnimationFrame(() => {
          if (current !== 'fulford' || pose.r < 4200 || 'openingPass' in renderer) return;
          island.wide.add(model.approach);
          try {
            void renderer.compileAsync(island.wide, camera).catch(() => {
              // A regular draw can still compile these materials on demand.
            });
          } finally {
            model.approach.removeFromParent();
          }
        });
      }).catch(error => {
        console.error('Fulford model unavailable', error);
        const retry = document.createElement('button');
        retry.id = 'retry-detail';
        retry.textContent = 'Fulford unavailable. Retry';
        retry.onclick = () => {
          retry.remove();
          pendingVillage = undefined;
          void requestVillage();
        };
        experience.append(retry);
      }).finally(() => {
        fetchingVillage = false;
        villageStatus.hidden = true;
        refreshMap();
      });
    return pendingVillage;
  }
  // Fulford-Ganges Road has its own ground, woods, farms and churches. The
  // WebGPU preview lacks its shaders and keeps the plain island between villages.
  let road: import('./road').LoadedRoad | undefined;
  let pendingRoad: Promise<typeof road> | undefined, roadFailedAt = -Infinity;
  function requestRoad(): Promise<typeof road> {
    if (preferGPU || aerial || !openRoad || !('axis' in terrain)) return Promise.resolve(undefined);
    const ganges = terrain;
    return pendingRoad ??= import('./road')
      .then(({ loadRoad }) => loadRoad({ scene, terrain: ganges, island, refresh: refreshMap, still: () => reduced.matches }))
      .then(loaded => {
        road = loaded;
        openRoad!(loaded);
        if (village) loaded.join(village.village);
        if (import.meta.env.DEV) Object.assign(window, { road });
        refreshMap();
        return loaded;
      })
      .catch(error => {
        usage('e', 3);
        console.warn('Road unavailable', error);
        roadFailedAt = performance.now();
        pendingRoad = undefined;
        return undefined;
      });
  }
  const sample = (x: number, z: number) => terrain.meshHeight(x, z);
  let island = contours.islandTerrain(opening && !aerial ? await contours.fetchRelief() : contours.data, sample);
  scene.add(island.land);
  let warmIslandAt: number | undefined;
  let islandLight: { value: number } | undefined;
  let loadingIslandLight = false;
  if (aerial) {
    // The opening mesh uses unlit shaders. Light only the new terrain until refinement.
    scene.add(new T.HemisphereLight(0xfff8e6, 0xa8c6ac, 3.4));
    const water = new T.Mesh(new T.PlaneGeometry(150000,150000), new T.MeshBasicMaterial({ color: '#18546a' }));
    water.rotation.x = -Math.PI/2;
    water.position.y = -3;
    scene.add(water);
  }
  let pedestrian = 'pedestrian' in world ? world.pedestrian : undefined;
  let movingBoats = 'movingBoats' in world ? world.movingBoats : new Map<string, T.Object3D>();
  loading.dataset.stage = 'light';
  stage.textContent = 'Setting the light and water…';
  let current: View = initialView(location.hash),
    selected: { name: string; key?: string } | undefined,
    orbitMode = false;
  const zoomSteps = new ZoomSteps();
  let goal = overview(current),
    pose = { ...goal },
    from = { ...pose },
    started = -Infinity,
    duration = 780,
    fromZoom = camera.zoom;
  let phase = 0,
    targetPhase = 0,
    previous = 0,
    clock = 0,
    lastLevel = NaN,
    lastPhase = NaN;
  const pins = get('#pins');
  const slider = get<HTMLInputElement>('#tide');
  const lightingControl = get<HTMLElement & { value: string }>('#more ui-segmented-control');
  const spotPin = get('#spot-pin');
  const spotCard = get('#spot-card');
  const spotTitle = get('#spot-title');
  const spotSubtitle = get('#spot-subtitle');
  const spotNativeShare = get<HTMLButtonElement>('#spot-native-share');
  const spotCopyLink = get<HTMLButtonElement>('#spot-copy-link');
  const spotStatus = get<HTMLOutputElement>('#spot-share-status');
  const spotFallback = get('#spot-fallback');
  const spotUrlInput = get<HTMLInputElement>('#spot-url-input');
  const buildError = get('#build-error');
  const buildErrorText = get('#build-error-text');
  const buildCard = get('#build-card');
  const buildTitle = get('#build-title');
  const buildSubtitle = get('#build-subtitle');
  const buildSubmitDialog = get<HTMLDialogElement>('#build-submit-dialog');
  const buildSubmitMeta = get('#build-submit-meta');
  let proposal: {label: string; url: string} | undefined;
  const buildSubmitConsent = get<HTMLInputElement>('#build-submit-consent');
  const reviewSend = get<HTMLButtonElement>('#review-send');
  const reviewNote = get<HTMLTextAreaElement>('#review-note');
  let reviewId = 0;
  let correction = '';
  const buildSubmitStatus = get<HTMLOutputElement>('#build-submit-status');
  const shareViewPopover = get('#share-view-popover');
  const viewStatus = get<HTMLOutputElement>('#view-share-status');
  const viewUrlInput = get<HTMLInputElement>('#view-url-input');
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  spotNativeShare.hidden = !canNativeShare;
  let activeSpot: SpotAnchor | undefined;
  let activeBuild: MountedStorefrontBuild | undefined;
  let sharedViewActive = false;
  let sharedZoom = 1;
  let spotBoatTrack: { boatId: MovingBoatId; lastPos: T.Vector3 } | undefined;
  const statusTimers = new Map<string, number>();
  const renderedTarget = new T.Vector3(goal.x, goal.y, goal.z);
  const shoreNav = get('#shore-nav');
  const shoreSelect = get<HTMLSelectElement>('#shore-select');
  const walkNav = get('#walk-nav');
  const walkPending = get('#walk-pending');
  const walkArea = get('#walk-area');
  const more = get('#more');
  const walkPadEl = get('#walk-pad');
  const walkPad = bindWalkPad(walkPadEl, get('#walk-puck'));
  let walkController = new WalkController(terrain.meshHeight, terrain.obstacles);
  const heldKeys = new Set<string>();
  // Walking and riding share the controls, camera hand-off and render branch.
  let ride: import('./ride').Ride | undefined;
  let pendingRide: Promise<import('./ride').Ride> | undefined;
  let mover: WalkController | import('./ride').Ride = walkController;
  let walking = false;
  let walkReturn: { kind: 'view'; view: View } | { kind: 'shore'; stop: ShoreStop } = {
    kind: 'view',
    view: 'harbour',
  };
  let lastWalkLandmark = '';
  let lastWalkPoseKey = '';
  let shore: ShoreStop | undefined;
  let fuelView: FuelView | undefined;
  let tracking: 'boat' | 'otter' | 'otters' | undefined;
  let aircraftView: string | undefined;
  const downtown = shopStops(terrain.ground);
  const between = preferGPU ? [] : roadStops;
  const allStops = [...shoreStops, ...estateStops, ...downtown, ...fulford, ...between];
  let shoreTarget = pickFronts(allStops);
  let stops = shoreStops;
  const besideRoad = () => !!shore && stops === between;
  function isFreeOverview() {
    if (walking || selected || tracking || fuelView || activeBuild) return false;
    if (shore) return shore === stops[0];
    if (aircraftView) return aircraftView === field || aircraftView === taxiway;
    return true;
  }
  let adjustedOverview = false;
  let lastRoamX = 0, lastRoamZ = 0, roamMetres = 0, nextMilestone = 0;
  function showIsland() {
    orbitMode = false;
    go('island');
  }
  get('#island').onclick = showIsland;
  const reset = get('#reset');
  reset.onclick = () => {
    orbitMode = false;
    go(current === 'fulford' && (adjustedOverview || shore) ? 'fulford' : 'harbour');
    canvas.focus({ preventScroll: true });
  };
  function syncMapControls() {
    reset.hidden = walking ||
      (current === 'harbour' && !shore && !selected && panorama.hidden && !adjustedOverview && !sharedViewActive && !activeSpot && !activeBuild);
    get('#pan-steps').hidden = get('#map-steps').hidden = !isFreeOverview();
    document.body.classList.toggle('roaming', walking);
    orbitButton.setAttribute('aria-pressed', String(orbitMode));
  }
  function setStatus(el: HTMLOutputElement, text: string, which: string) {
    const prev = statusTimers.get(which);
    if (prev !== undefined) window.clearTimeout(prev);
    el.textContent = text;
    if (!text) return;
    const id = window.setTimeout(() => {
      if (el.textContent === text) el.textContent = '';
    }, 2600);
    statusTimers.set(which, id);
  }
  function hideBuildError() {
    buildError.hidden = true;
    buildErrorText.textContent = '';
  }
  function showBuildError(message: string) {
    buildErrorText.textContent = message;
    buildError.hidden = false;
  }
  get('#build-error-dismiss').onclick = hideBuildError;
  function hideSharePopover() {
    if (shareViewPopover.matches(':popover-open')) shareViewPopover.hidePopover();
  }
  function updateSpotPin() {
    if (!activeSpot) {
      if (!spotPin.hidden) spotPin.hidden = true;
      return;
    }
    const level = -2.65 + Number(slider.value) * 0.032;
    const world = resolvePinWorldPoint(activeSpot, level, movingBoats);
    if (!world) {
      spotPin.hidden = true;
      return;
    }
    const projected = world.clone().project(camera);
    if (
      !Number.isFinite(projected.x) ||
      !Number.isFinite(projected.y) ||
      projected.z < -1 ||
      projected.z > 1 ||
      Math.abs(projected.x) > 1.05 ||
      Math.abs(projected.y) > 1.05
    ) {
      spotPin.hidden = true;
      return;
    }
    const sx = ((1 + projected.x) * innerWidth) / 2;
    const sy = ((1 - projected.y) * innerHeight) / 2;
    // Keep the share actions clear of points near the bottom of the screen.
    spotCard.classList.toggle('above', sy > innerHeight * 0.65);
    spotPin.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0)`;
    spotPin.hidden = false;
  }
  function setSpotPin(
    anchor: SpotAnchor,
    animate = true,
    storefrontMatch?: { storefront: StorefrontContext; localHit: LocalPoint },
  ) {
    hideSharePopover();
    correction = '';
    activeSpot = anchor;
    if (!storefrontMatch && anchor.frame === 'world') {
      storefrontMatch = resolveStorefrontAtWorldPoint(new T.Vector3(anchor.x, anchor.y, anchor.z), terrain.ground);
    }
    usage('p', storefrontMatch ? 3 : anchor.frame === 'boat' ? 2 : anchor.frame === 'tide' ? (anchor.label && anchor.label !== 'Water' ? 2 : 1) : 0);
    if (storefrontMatch) {
      spotTitle.textContent = storefrontMatch.storefront.name;
      spotSubtitle.textContent = storefrontMatch.storefront.address;
      spotSubtitle.hidden = false;
    } else {
      const { title, subtitle } = spotHeading(anchor);
      const water = anchor.frame === 'tide' && Math.abs(anchor.y) < 0.05;
      const fulfordBay = Math.hypot(anchor.x - east, anchor.z - south) < 750;
      spotTitle.textContent = title !== 'Pinned spot' ? title
        : fulfordBay ? 'Fulford Harbour' : water ? 'On the water' : 'On the island';
      spotSubtitle.textContent = water ? 'Open water' : subtitle ?? 'Selected spot';
      spotSubtitle.hidden = false;
    }
    spotFallback.hidden = true;
    spotUrlInput.value = '';
    setStatus(spotStatus, '', 'spot');
    if (activeBuild) buildCard.hidden = true;
    spotCard.hidden = false;
    spotPin.classList.remove('dropping');
    if (animate && !reduced.matches) {
      void spotPin.offsetWidth;
      spotPin.classList.add('dropping');
    }
    updateSpotPin();
    syncMapControls();
    lastFrame = '';
  }
  function clearSpotPin(cleanHash = true) {
    if (!activeSpot && spotCard.hidden && spotPin.hidden) return;
    activeSpot = undefined;
    spotBoatTrack = undefined;
    spotPin.hidden = true;
    spotPin.classList.remove('dropping');
    spotCard.hidden = true;
    if (activeBuild) buildCard.hidden = false;
    spotFallback.hidden = true;
    spotUrlInput.value = '';
    setStatus(spotStatus, '', 'spot');
    if (cleanHash && location.hash.toLowerCase().startsWith('#spot?')) {
      history.replaceState(null, '', buildLiveShareUrl(false));
    }
    syncMapControls();
    lastFrame = '';
  }
  function clearPreview(navigateToStop = false) {
    if (personal.visible) {
      personal.close();
      buildSubmitDialog.close();
      if (navigateToStop) history.replaceState(null, '', buildLiveShareUrl(false));
    }
    proposal = undefined;
    const shopKey = activeBuild?.storefront.key;
    if (activeBuild) {
      buildSubmitDialog.close();
      buildSubmitConsent.checked = false;
      activeBuild.dispose();
      activeBuild = undefined;
      renderer.shadowMap.needsUpdate = true;
    }
    buildCard.hidden = true;
    syncMapControls();
    lastFrame = '';
    if (navigateToStop && shopKey) {
      const stop = downtown.find((s) => !s.hash && s.key === shopKey);
      if (stop) showShore(stop);
      else go('harbour');
    }
  }
  function currentBuildShareUrl() {
    if (!activeBuild) return location.href;
    const sky = SKY_NAMES[Math.round(T.MathUtils.clamp(targetPhase, 0, 2))] ?? DEFAULT_SKY;
    return buildStorefrontBuildUrl(location.href, {
      ...activeBuild.build,
      sky: sky === DEFAULT_SKY ? undefined : sky,
    });
  }
  function openReview(pin: boolean) {
    if (pin ? !activeSpot : !activeBuild && !proposal) return;
    heldKeys.clear();
    walkPad.reset();
    const id = ++reviewId;
    const fragment = new URL(pin ? buildLiveShareUrl(true) : proposal?.url ?? currentBuildShareUrl()).hash;
    buildSubmitMeta.textContent = pin ? spotTitle.textContent : proposal?.label ?? activeBuild!.storefront.name + ' · ' + activeBuild!.build.title;
    get('#review-label').textContent = pin ? 'What should change here?' : 'Notes for Antoine (optional)';
    buildSubmitConsent.checked = false;
    buildSubmitConsent.disabled = reviewNote.disabled = false;
    reviewNote.value = pin ? correction : '';
    buildSubmitStatus.textContent = '';
    const refresh = () => { reviewSend.disabled = !buildSubmitConsent.checked || (pin && !reviewNote.value.trim()); };
    buildSubmitConsent.onchange = reviewNote.oninput = refresh;
    refresh();
    reviewSend.onclick = async () => {
      if (reviewSend.disabled || !buildSubmitConsent.checked) return;
      reviewSend.disabled = buildSubmitConsent.disabled = reviewNote.disabled = true;
      buildSubmitStatus.textContent = 'Sending…';
      try {
        const response = await fetch('/api/review', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({fragment, note:reviewNote.value, consent:true}),
          signal:AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error();
        const {receipt} = await response.json();
        if (typeof receipt !== 'string' || !/^[a-f0-9]{24}$/.test(receipt)) throw new Error();
        if (id === reviewId) buildSubmitStatus.textContent = 'Received for review. Reference ' + receipt;
      } catch {
        if (id !== reviewId) return;
        buildSubmitStatus.textContent = 'Couldn’t confirm receipt. Try again with the same details.';
        buildSubmitConsent.disabled = reviewNote.disabled = false;
        refresh();
      }
    };
    buildSubmitDialog.showModal();
  }
  function buildLiveShareUrl(includePin: boolean) {
    const sky = SKY_NAMES[Math.round(T.MathUtils.clamp(targetPhase, 0, 2))] ?? DEFAULT_SKY;
    const tideValue = Number(slider.value);
    if (includePin && activeSpot) {
      let movingBoat: { position: T.Vector3; yaw: number } | undefined;
      if (activeSpot.frame === 'boat') {
        const boatObj = movingBoats.get(activeSpot.boatId);
        if (boatObj) {
          boatObj.updateWorldMatrix(true, false);
          movingBoat = {
            position: boatObj.getWorldPosition(new T.Vector3()),
            yaw: boatObj.rotation.y,
          };
        }
      }
      const snapshot = captureCameraSnapshot(camera, renderedTarget, {
        aspect: camera.aspect,
        sky,
        tide: tideValue,
        movingBoat,
      });
      return buildShareUrl(location.href, { kind: 'spot', camera: snapshot, pin: activeSpot });
    }
    const snapshot = captureCameraSnapshot(camera, renderedTarget, {
      aspect: camera.aspect,
      sky,
      tide: tideValue,
    });
    return buildShareUrl(location.href, { kind: 'view', camera: snapshot });
  }
  function showFallbackInput(box: HTMLElement, input: HTMLInputElement, url: string) {
    input.value = url;
    box.hidden = false;
    if (box === shareViewPopover) box.showPopover();
    input.focus({ preventScroll: true });
    input.select();
  }
  async function handleCopy(includePin: boolean) {
    const url = buildLiveShareUrl(includePin);
    const { outcome } = await copyShareUrl(url);
    usage('s', includePin ? 1 : 0, 0, outcome);
    const statusEl = includePin ? spotStatus : viewStatus;
    const fallbackBox = includePin ? spotFallback : shareViewPopover;
    const fallbackInput = includePin ? spotUrlInput : viewUrlInput;
    const which = includePin ? 'spot' : 'view';
    if (outcome === 'copied') {
      fallbackBox.hidden = true;
      setStatus(statusEl, includePin ? 'Link copied' : 'Copied', which);
    } else {
      showFallbackInput(fallbackBox, fallbackInput, url);
      if (includePin) setStatus(statusEl, 'Copy link below', which);
    }
  }
  async function handleNativeShare(includePin: boolean) {
    const url = buildLiveShareUrl(includePin);
    const title = includePin && activeSpot
      ? `${spotHeading(activeSpot).title} | Salt Spring World`
      : 'Salt Spring World';
    const statusEl = includePin ? spotStatus : viewStatus;
    const fallbackBox = includePin ? spotFallback : shareViewPopover;
    const fallbackInput = includePin ? spotUrlInput : viewUrlInput;
    const which = includePin ? 'spot' : 'view';
    let { outcome } = await nativeShareUrl(url, title);
    if (outcome === 'shared') {
      fallbackBox.hidden = true;
      setStatus(statusEl, 'Shared', which);
      if (!includePin) hideSharePopover();
    } else if (outcome === 'fallback') {
      outcome = (await copyShareUrl(url)).outcome;
      if (outcome === 'copied') {
        fallbackBox.hidden = true;
        setStatus(statusEl, includePin ? 'Link copied' : 'Copied', which);
      } else {
        showFallbackInput(fallbackBox, fallbackInput, url);
        if (includePin) setStatus(statusEl, 'Copy link below', which);
      }
    }
    usage('s', includePin ? 1 : 0, 1, outcome);
  }
  spotCopyLink.onclick = () => void handleCopy(true);
  spotNativeShare.onclick = () => void handleNativeShare(true);
  const personal = personalWorld({
    scene: () => scene,
    ground: (x,z) => terrain.ground(x,z),
    invalidate() { lastFrame = ''; renderer.shadowMap.needsUpdate = true; },
    focus(item, snap) {
      const bird = item.kind === 'swans';
      const shop = item.buildHash ? parseStorefrontBuildHash(item.buildHash) : undefined;
      const stop = shop?.ok ? downtown.find(s => s.key === shop.build.shopKey) : undefined;
      const r = stop?.min ?? (bird ? 10 : 14);
      const level = -2.65 + Number(slider.value) * 0.032;
      applySharePayload({ kind: 'view', camera: {
        x: stop?.x ?? item.x, z: stop?.z ?? item.z,
        y: (item.water ? level : 0) + item.y + (bird ? 0.18 : 1.35),
        angle: stop?.angle ?? -0.55, tilt: stop?.tilt ?? (bird ? 0.37 : 0.24),
        r, zoom: storefrontZoom(r, stop?.width ?? (bird ? (item.count && item.count > 2 ? 7 : 5.7) * Math.max(1, item.scale) : 9), camera.aspect, camera.fov),
        sky: SKY_NAMES[Math.round(targetPhase)] ?? 'day', tide: Number(slider.value),
      }}, snap);
      orbitMode = true;
      syncMapControls();
    },
  });
  get('#spot-dismiss').onclick = () => clearSpotPin(true);
  get('#build-dismiss').onclick = () => clearPreview(true);
  get('#build-submit').onclick = () => openReview(false);
  get('#spot-correct').onclick = () => openReview(true);
  buildSubmitDialog.addEventListener('click', (e) => {
    if (e.target !== buildSubmitDialog) return;
    const b = buildSubmitDialog.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) buildSubmitDialog.close();
  });
  // A phone opens its own share sheet. A computer copies the link.
  get('#share-view').onclick = () => void (canNativeShare && matchMedia('(pointer: coarse)').matches ? handleNativeShare : handleCopy)(false);
  for (const input of [spotUrlInput, viewUrlInput]) {
    input.addEventListener('focus', () => input.select());
    input.addEventListener('click', () => input.select());
  }
  const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-').replaceAll('’', '');
  const shoreLink = (stop: ShoreStop) => stop.hash ?? stop.key;
  function fixedDistance(stop: ShoreStop) {
    return (
      (downtown.includes(stop) && stop !== downtown[0]) ||
      stop.hash === 'hastings-drive' ||
      stop.hash === 'hastings-george' ||
      stop.key === 'gails-hair' ||
      stop.key === 'wellspring-spa'
    );
  }
  function isStorefront(stop: ShoreStop) {
    return downtown.includes(stop) && !stop.hash;
  }
  function stopPose(stop: ShoreStop) {
    if (stop === fulford[0]) return overview('fulford');
    if (!fulford.includes(stop) && !fixedDistance(stop)) return shorePose(stop, camera.aspect);
    // Moving further back to fit a tall display can put the camera inside
    // the building across the street. Widen the lens instead.
    const { x, y, z, angle, tilt, min } = stop;
    return { x, y, z, angle, tilt, r: min };
  }
  function showShore(stop: ShoreStop) {
    stopWalk();
    sharedViewActive = false;
    sharedZoom = 1;
    clearSpotPin(false);
    clearPreview(false);
    hideBuildError();
    const entering = !shore || pins.contains(document.activeElement);
    const valley = between.includes(stop);
    const southern = valley || fulford.includes(stop);
    if (stop === fulford[0]) return go('fulford');
    const village = downtown.includes(stop);
    const region = southern ? 'fulford' : village ? 'harbour' : 'marina';
    if (!shore || current !== region) go(region, valley ? stopPose(stop) : undefined);
    const estate = estateStops.includes(stop);
    stops = valley ? between : southern ? fulford : village ? downtown : estate ? estateStops : shoreStops;
    if (shoreSelect.options[0]?.value !== stops[0].name) {
      shoreSelect.replaceChildren(...stops.map((s) => new Option(s.name, s.name)));
      shoreSelect.setAttribute(
        'aria-label',
        valley ? 'Fulford–Ganges Road stops' : southern ? 'Fulford Harbour stops' : village ? 'Downtown shops' : estate ? 'Hastings House stops' : 'Waterfront stops',
      );
    }
    shore = stop;
    shoreNav.hidden = false;
    panorama.hidden = false;
    panorama.textContent = stop.name;
    shoreSelect.value = stop.name;
    get('#shore-nav span').textContent = stop.label;
    link(shoreLink(stop), valley ? 6 : southern ? 5 : village ? 3 : estate ? 4 : 2);
    travel(stopPose(stop));
    syncMapControls();
    const back = get('#leave-shore');
    back.title = valley && stop !== stops[0]
      ? 'Back to the valley'
      : southern
      ? 'Back to Fulford Harbour'
      : village
      ? stop === stops[0]
        ? 'Back to harbour'
        : 'Back to downtown'
      : stop === stops[0]
        ? 'Back to marina'
        : estate
          ? 'Back to estate'
          : 'Back to waterfront';
    back.setAttribute('aria-label', back.title);
    if (entering && document.activeElement !== document.body) shoreSelect.focus({ preventScroll: true });
  }
  shoreSelect.onchange = () => showShore(stops[shoreSelect.selectedIndex]);
  function step(direction: number) {
    showShore(stops[(shoreSelect.selectedIndex + direction + stops.length) % stops.length]);
  }
  get('#explore-pub').onclick = () =>
    showShore(selected?.name === 'Hastings House' ? estateStops[0] : shoreStops[2]);
  get('#shore-prev').onclick = () => step(-1);
  get('#shore-next').onclick = () => step(1);
  function leaveShore() {
    if (shore && shore !== stops[0]) showShore(stops[0]);
    else go(current);
  }
  get('#leave-shore').onclick = leaveShore;
  const fuelNav = get('#fuel-nav');
  const fuelControl = get<HTMLElement & { value: string }>('#fuel-nav ui-segmented-control');

  function setFuelView(view?: FuelView) {
    fuelView = view;
    fuelNav.hidden = !view;

    if (view && fuelControl.value !== view) fuelControl.value = view;
    syncMapControls();
  }
  fuelControl.addEventListener('valuechange', (event) => {
    const { value } = (event as CustomEvent).detail;
    if (value !== fuelView && fuelViews.includes(value)) look(value);
  });
  get('#leave-fuel').onclick = () => go('harbour');
  let priorityPin: HTMLButtonElement | undefined;
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', () => {
    resize();
    updateSpotPin();
    if (walking || adjustedOverview || personal.visible || activeBuild) return;
    if (shore) travel(stopPose(shore));
    else if (fuelView) travel(fuelPose(fuelView, camera.aspect));
    else if (aircraftView) travel(flightPose(aircraftView));
    else if (!selected && panorama.hidden) travel(overview(current));
  });
  let visitingBoat = false;
  function travel(next: Pose, boat = false) {
    zoomSteps.cancel();
    visitingBoat = boat;
    adjustedOverview = false;
    priorityPin = undefined;
    fromZoom = camera.zoom;
    from = { ...pose };
    goal = { ...next };
    from.angle =
      goal.angle + Math.atan2(Math.sin(from.angle - goal.angle), Math.cos(from.angle - goal.angle));
    const span = Math.hypot(goal.x - from.x, goal.z - from.z);
    if (goal.r >= 4200 || from.r >= 4200) prepareApproach();
    if (Math.hypot(goal.x - east, goal.z - south) < 2400 && goal.r < 6000) void requestVillage();
    if (goal.r < 4200 && nearRoad(goal.x, goal.z, 700)) void requestRoad();
    duration = travelDuration(span, from.r, goal.r);
    started = performance.now();
  }
  function link(name: string, group = 0) {
    const destination = slug(name);
    history.replaceState(null, '', '#' + destination);
    usage('d', destination, group);
  }
  const focusPin = get('#focus-pin');
  const tenants = get<HTMLDialogElement>('#tenants');
  const tenantList = get('#tenant-list');
  const searchWrap = get('#directory-search');
  const searchInput = get<HTMLInputElement>('#directory-search input');
  type Choice = {
    label: string;
    detail?: string;
    website?: string;
    keywords?: string;
    group?: string;
    symbol: string;
    open: () => void;
  };
  function websiteLink(website: string, name: string) {
    const a = document.createElement('a');
    a.textContent = 'Website ↗';
    a.setAttribute('aria-label', name + ' website');
    a.href = 'https://' + website;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function showChoices(title: string, choices: Choice[], searchable = false) {
    heldKeys.clear();
    walkPad.reset();
    get('#building-name').textContent = title;
    searchWrap.hidden = !searchable;
    searchInput.value = '';
    function renderChoices() {
      tenantList.replaceChildren();
      if (choices === directory && isAntoineSearch(searchInput.value)) {
        const welcome = document.createElement('figure');
        welcome.className = 'antoine-welcome';
        const portrait = new Image();
        // Antoine requested this portrait from https://meunier.co/about for the Places greeting.
        portrait.referrerPolicy = 'no-referrer';
        portrait.onerror = () => portrait.remove();
        portrait.src = 'https://meunier.co/_astro/antoine_nobs.C0TOvrQe_2sNGVw.webp';
        portrait.alt = 'Antoine Meunier aboard a sailboat';
        const caption = document.createElement('figcaption');
        caption.textContent = 'Oh hai, did you find the sheep yet?';
        welcome.append(portrait, caption);
        tenantList.append(welcome);
        tenantList.scrollTop = 0;
        return;
      }
      const query = searchable ? businessSlug(searchInput.value).replace('ganges-marina', 'fuel-dock') : '';
      const filtered = query
        ? choices
            .filter((c) => businessSlug([c.label, c.detail ?? '', c.keywords ?? ''].join(' ')).includes(query))
            .sort((a, b) => {
              const rank = (c: Choice) =>
                businessSlug(c.label) === query ? 0 : businessSlug(c.label).startsWith(query) ? 1 : 2;
              return rank(a) - rank(b);
            })
        : choices;
      let group: string | undefined;
      for (const choice of filtered) {
        if (!query && choice.group && choice.group !== group) {
          group = choice.group;
          const heading = document.createElement('h3');
          heading.textContent = group;
          tenantList.append(heading);
        }
        const b = document.createElement('button'),
          info = document.createElement('span');
        b.type = 'button';
        b.innerHTML = icon(choice.symbol);
        info.textContent = choice.label;
        if (choice.detail) {
          const sub = document.createElement('small');
          sub.textContent = choice.detail;
          info.append(sub);
        }
        b.append(info);
        b.onclick = () => {
          tenants.close();
          choice.open();
        };
        const row = document.createElement('div');
        row.append(b);
        if (choice.website) {
          const link = websiteLink(choice.website, choice.label);
          link.textContent = '↗';
          link.title = link.getAttribute('aria-label')!;
          row.append(link);
        }
        tenantList.append(row);
      }
      if (!tenantList.childElementCount) {
        const empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = 'No matches found.';
        tenantList.append(empty);
      }
      tenantList.scrollTop = 0;
    }
    searchInput.oninput = renderChoices;
    searchInput.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        tenantList.querySelector('button')?.click();
      }
    };
    renderChoices();
    tenants.showModal();
    if (searchable) searchInput.focus();
  }
  tenants.onclick = (e) => {
    if (e.target !== tenants) return;
    const b = tenants.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) tenants.close();
  };
  function browseSite(site: Site) {
    const items = businesses
      .filter((b) => b.site === site)
      .sort((a, b) => a.entry.address.localeCompare(b.entry.address));
    showChoices(site.name, items.map(businessChoice), items.length > 6);
  }
  function businessChoice(stop: (typeof businesses)[number]): Choice {
    const { entry, site } = stop;
    return {
      symbol: entry.kind,
      label: entry.name,
      detail: entry.address,
      website: entry.website,
      keywords: [entry.kind, site.name].join(' '),
      open: () => visitBusiness(stop),
    };
  }
  function browseDirectory() {
    showChoices('Places', directory, true);
  }
  for (const button of document.querySelectorAll<HTMLElement>('.find')) button.onclick = browseDirectory;
  function browseFuel() {
    showChoices(
      fuelViews[0],
      fuelViews.map((view, i) => ({
        label: i === 0 ? 'Dock overview' : view,
        symbol: ['Marine', 'pump', 'card'][i],
        open: () => look(view),
      })),
    );
  }
  // Mirrors of the body classes, so the frame loop leaves the page alone.
  let underway = false, learned = false;
  function stopWalk() {
    if (!walking) return;
    usage('r', 3, Math.round(roamMetres));
    walking = false;
    heldKeys.clear();
    walkPad.reset();
    walkNav.hidden = true;
    walkPadEl.hidden = true;
    document.body.classList.remove('roaming', 'moving', 'learned');
    underway = learned = false;
    if (pedestrian) pedestrian.root.visible = false;
    if (mover === ride) ride!.stop();
    renderer.shadowMap.needsUpdate = true;
    lastFrame = '';
  }
  async function enterRide() {
    if (!pedestrian || !('surface' in terrain)) return enterWalk('ride');
    link('ride', -1);
    try {
      const { createRide } = await import('./ride');
      ride = await (pendingRide ??= createRide({
        scene, camera, terrain, layer: experience, places: allStops,
        phase: () => phase,
        tide: () => -2.65 + Number(slider.value) * 0.032,
        fulford: () => {
          // Ask again after an earlier download failed.
          if (!village && !fetchingVillage) {
            pendingVillage = undefined;
            document.getElementById('retry-detail')?.remove();
          }
          return requestVillage().then(() => village?.village);
        },
        road: requestRoad,
      }));
      if (import.meta.env.DEV) Object.assign(window, { ride });
      if (location.hash !== '#ride') return;
      if (!walking || mover !== ride) {
        const { x, z, heading } = walkController.state;
        const from = walking && mover === walkController ? { x, z, angle: heading - Math.PI } : pose;
        if (!(await ride.start(from, reduced.matches))) return;
        if (location.hash !== '#ride') return ride.stop();
      }
      enterWalk('ride');
    } catch (error) {
      pendingRide = undefined;
      console.error('Ride unavailable', error);
      showBuildError('Ride couldn’t load. Try again.');
    }
  }
  function enterWalk(mode = 'walk') {
    const m = mode === 'ride' ? 1 : 0;
    clearPreview();
    if (!pedestrian) {
      clearSpotPin(false);
      link(mode, -1);
      walkPending.textContent = `Preparing ${mode}…`;
      if (!document.getElementById('retry-detail')) walkPending.hidden = false;
      return;
    }
    sharedViewActive = false;
    sharedZoom = 1;
    clearSpotPin(false);
    const next = mode === 'ride' ? ride! : walkController;
    const entering = !walking || mover !== next;
    if (walking && mover !== next) {
      usage('r', 3, Math.round(roamMetres));
      pedestrian.root.visible = false;
      if (mover === ride) ride!.stop();
      // Riding has its own keys to show.
      document.body.classList.toggle('learned', learned = false);
    }
    mover = next;
    if (!walking) {
      walkReturn = shore ? { kind: 'shore', stop: shore } : { kind: 'view', view: current };
    }
    const focusCanvas = document.activeElement !== document.body;
    tracking = undefined;
    aircraftView = undefined;
    shore = undefined;
    shoreNav.hidden = true;
    fuelView = undefined;
    fuelNav.hidden = true;
    selected = undefined;
    panel.hidden = true;
    focusPin.hidden = true;
    cardActions.replaceChildren();
    cardActions.hidden = true;
    get('#explore-pub').hidden = true;
    panorama.hidden = true;
    heldKeys.clear();
    walkPad.reset();
    walking = true;
    walkNav.hidden = false;
    walkPadEl.hidden = false;
    if (mover === walkController) pedestrian.update(walkController.state, reduced.matches);
    lastWalkLandmark = mover.state.landmark;
    walkArea.textContent = lastWalkLandmark;
    lastWalkPoseKey = '';
    link(mode, -1);
    if (entering) {
      lastRoamX = mover.state.x; lastRoamZ = mover.state.z; roamMetres = nextMilestone = 0;
      usage('r', 1, m);
    }
    syncMapControls();
    renderer.shadowMap.needsUpdate = true;
    lastFrame = '';
    if (focusCanvas) canvas.focus({ preventScroll: true });
  }
  function leaveWalk() {
    if (!walking) return;
    const focusBack = walkNav.contains(document.activeElement);
    const backTo = walkReturn;
    stopWalk();
    if (backTo.kind === 'shore') showShore(backTo.stop);
    else go(backTo.view);
    if (focusBack) canvas.focus({ preventScroll: true });
  }
  function go(view: View, to = overview(view)) {
    stopWalk();
    sharedViewActive = false;
    sharedZoom = 1;
    clearSpotPin(false);
    clearPreview(false);
    hideBuildError();
    tracking = undefined;
    aircraftView = undefined;
    link(view);
    const focusBack =
      !panel.hidden ||
      pins.contains(document.activeElement) ||
      fuelNav.contains(document.activeElement) ||
      shoreNav.contains(document.activeElement);
    shore = undefined;
    shoreNav.hidden = true;
    get('#explore-pub').hidden = true;
    cardActions.replaceChildren();
    cardActions.hidden = true;
    setFuelView();
    selected = undefined;
    focusPin.hidden = true;
    panorama.hidden = true;
    panel.hidden = true;
    current = view;
    travel(to);
    syncMapControls();
    if (focusBack) canvas.focus({ preventScroll: true });
  }
  function visit(place: Place) {
    stopWalk();
    sharedViewActive = false;
    sharedZoom = 1;
    clearSpotPin(false);
    clearPreview(false);
    hideBuildError();
    if (place.name === shoreStops[0].name) return showShore(shoreStops[0]);
    if (place.name === fuelViews[0] || place.name === dinghy || place.name === airDock)
      return look(place.name);
    if (!('text' in place)) return go('marina');
    link(
      place.name === 'Moby’s Pub'
        ? 'mobys-pub-viewpoint'
        : place.name === 'Hastings House'
          ? 'hastings-house-viewpoint'
          : place.name === 'Ganges'
            ? 'ganges-viewpoint'
            : place.name,
      8,
    );
    panorama.hidden = true;
    tracking = undefined;
    aircraftView = undefined;
    selected = place;
    cardActions.replaceChildren();
    cardActions.hidden = true;
    get('main h2').textContent = place.name;
    get('main p').textContent = place.text;
    get('#explore-pub').hidden = place.name !== 'Moby’s Pub' && place.name !== 'Hastings House';
    get('#explore-pub').textContent =
      place.name === 'Hastings House' ? 'Explore Hastings House' : 'Explore Moby’s';
    panel.hidden = false;
    syncMapControls();
    get('#back').focus();
    travel({
      x: place.x,
      z: place.z,
      y: place.name === 'Hastings House' ? 18 : place.name === 'Moby’s Pub' ? 7 : 3,
      r: place.r,
      angle: place.angle,
      tilt: 0.38,
    });
  }
  function visitBusiness(stop: (typeof businesses)[number]) {
    stopWalk();
    sharedViewActive = false;
    sharedZoom = 1;
    clearSpotPin(false);
    clearPreview(false);
    hideBuildError();
    const { x, z, entry, site, key } = stop;
    if (key === 'place/fuel-dock') return look(fuelViews[0]);
    const waterfront = allStops.find((s) => 'place/' + s.key === key && !(downtown.includes(s) && s.hash));
    if (waterfront) {
      showShore(waterfront);
      focusPin.textContent = entry.name;
      link(key, 1);
      return;
    }
    go('harbour');
    link(key, 1);
    selected = { name: entry.name, key };

    focusPin.textContent = entry.name;
    focusPin.hidden = false;
    get('main h2').textContent = entry.name;
    get('main p').textContent = entry.address;
    cardActions.replaceChildren();
    if (entry.website) cardActions.append(websiteLink(entry.website, entry.name));
    if (site.tenants.length > 1) {
      const more = document.createElement('button');
      more.type = 'button';
      more.textContent = site.name;
      more.onclick = () => browseSite(site);
      cardActions.append(more);
    }
    cardActions.hidden = !cardActions.childElementCount;
    panel.hidden = false;
    syncMapControls();
    get('#back').focus({ preventScroll: true });
    const y = Math.max(1, terrain.ground(x, z)) + 6;
    if (key === 'place/harbour-house-hotel') {
      focusPin.hidden = true;
      // Look over the roadside trees and keep the stairs above the portrait place card.
      const portrait = camera.aspect < 0.85;
      travel({
        x: x - 2,
        z: z + 4,
        y: y - (portrait ? 12.89 : 4.19),
        r: portrait ? 94 : Math.max(54, 15 + 30 / camera.aspect),
        angle: portrait ? 1.1 : 1.19,
        tilt: portrait ? 0.32 : 0.025,
      });
    } else travel({ x, z, y, r: 155, angle: 1.04, tilt: 0.81 });
  }
  const panoramas: Record<string, Pose> = {
    'Salt Spring docks': { x: 0, z: -30, y: 0, r: 265, angle: 0, tilt: 1.49 },
    [sloop.name]: { ...sloop.berth, y: 8, r: 32, angle: -0.65, tilt: 0.29 },
    [sloop.name + ' overhead']: { ...sloop.berth, y: 0, r: 75, angle: 2.84, tilt: 1.49 },
    'Pilothouse': { ...pilothouseBerth, y: 3, r: 24, angle: -1.32, tilt: 0.22 },
    'Pilothouse overhead': { ...pilothouseBerth, y: 0, r: 63, angle: 0, tilt: 1.49 },
    'Ketch': { ...berth, y: 3.6, r: 34, angle: -1.42, tilt: 0.09 },
    'Ketch overhead': { ...berth, y: 0, r: 68, angle: 0, tilt: 1.49 },
    'River otters': groupView,
    'River otter': otterView,
    'Grand Banks 42': {
      x: 150,
      z: 136,
      y: 1.9,
      r: 28,
      angle: -1.13,
      tilt: 0.22,
    },
    'West shore': { x: -62, z: 189, y: 5, r: 270, angle: 1.28, tilt: 0.34 },
    Overhead: { x: 61, z: 168, y: 0, r: 1210, angle: 0, tilt: 1.49 },
    'Outer harbour': {
      x: 376,
      z: 623,
      y: 0,
      r: 1160,
      angle: -2.27,
      tilt: 0.405,
    },
    'Harbour entrance': {
      x: 253,
      z: 431,
      y: 0,
      r: 1090,
      angle: 0.97,
      tilt: 0.295,
    },
  };
  const directory: Choice[] = [
    { label: 'Ganges Harbour', symbol: 'Marine', keywords: 'Ganges Harbour', open: () => go('harbour') },
    { label: 'Village', symbol: 'Shops', keywords: downtown[0].name, open: () => showShore(downtown[0]) },
    { label: 'Marina', symbol: 'Marine', keywords: 'Salt Spring Marina', open: () => go('marina') },
    { label: 'Walk downtown Ganges', symbol: 'pin', open: enterWalk },
    { label: 'Ride a bike', detail: 'Ganges, the marina, and the road to Fulford', symbol: 'pin', keywords: 'cycle bicycle', open: () => void enterRide() },
    {
      label: 'Fulford Harbour',
      detail: 'Village and ferry landing · illustrative',
      symbol: 'Marine',
      keywords: 'Fulford Harbour ferry terminal south end',
      open: () => go('fulford'),
    },
    { label: 'Island view', symbol: 'pin', keywords: 'Ganges Fulford', open: showIsland },
  ];
  // A business and its 3D stop share one result. List alternate viewpoints separately.
  for (const kind of categories.slice(1)) {
    for (const business of businesses) {
      if (business.entry.kind === kind) directory.push({ ...businessChoice(business), group: kind });
    }
  }
  function addStops(group: string, stops: ShoreStop[]) {
    for (const stop of stops) {
      if (!stop.hash && businesses.some((b) => b.key === 'place/' + stop.key)) continue;
      directory.push({
        label: stop.name,
        group,
        keywords: group,
        symbol: 'pin',
        open: () => showShore(stop),
      });
    }
  }
  addStops('Fulford Harbour', fulford.slice(1));
  addStops('Fulford–Ganges Road', between);
  addStops('Village', downtown.slice(1));
  addStops('Marina waterfront', shoreStops);
  addStops('Hastings House', estateStops);
  for (const name of [...dockViews, ...fuelViews.slice(1), ...Object.keys(panoramas)]) {
    directory.push({ label: name, group: 'Harbour views', symbol: 'Marine', open: () => look(name) });
  }
  for (const place of places) {
    if (!('text' in place)) continue;
    const separate = ['Ganges', 'Hastings House', 'Moby’s Pub'].includes(place.name);
    directory.push({
      label: separate ? place.name + ' viewpoint' : place.name,
      group: 'Harbour views',
      keywords: 'viewpoint',
      symbol: 'pin',
      open: () => {
        go(place.view);
        visit(place);
      },
    });
  }
  const panorama = get('#panorama');
  function flightPose(name: string): Pose {
    const aspect = innerWidth / innerHeight;
    const narrow = aspect < 1;
    if (cruiserViews[name]) {
      const view = cruiserViews[name];
      return { ...view, r: view.r * Math.max(1, Math.min(1.95, 0.92 / aspect)) };
    }
    if (name === rescueLaunch.name || name === rescueOverhead)
      return rescueLaunchPose(aspect, name === rescueOverhead);
    if (name === expedition.name || name === expeditionOverhead)
      return expeditionPose(aspect, name === expeditionOverhead);
    if (name === motorYacht.name) {
      const r = Math.max(48, 72 / aspect);
      return { ...motorYacht.berth, y: 4, r, angle: 0.72, tilt: motorYachtTilt(r) };
    }
    if (name === yachtOverhead) {
      const centre = motorYacht.berth;
      return { x: centre.x, z: centre.z, y: 0, r: Math.max(112, 68 / aspect), angle: 0, tilt: 1.49 };
    }
    if (sailboats[name]) {
      const boat = sailboats[name];
      return { ...boat, r: Math.max(boat.r, 12 / aspect) };
    }
    if (name === governmentDock)
      return { x: 141, z: 418, y: 4, r: Math.max(65, 70 / aspect), angle: 2.36, tilt: 0.54 };
    if (name === dinghy)
      return { ...dinghyDock, y: 1.2, r: Math.max(22, 20 / aspect), angle: 2.59, tilt: 0.45 };
    if (name === buoy)
      return {
        x: buoyPoint[0],
        z: buoyPoint[1],
        y: 0.92,
        r: Math.max(4.15, 2.08 / aspect),
        angle: 0.24,
        tilt: 0.051,
      };
    if (name === taxiway)
      return { x: 412, z: 435, y: 0, r: Math.max(495, 257 / aspect), angle: 1.05, tilt: 0.51 };
    if (name === field)
      return { x: 360, z: 604, y: 0, r: Math.max(1690, 770 / aspect), angle: 0, tilt: 1.49 };
    if (name === airDock) {
      const target = dockCentre.clone().lerp(otterCentre, narrow ? 0.11 : 0.24);
      return {
        x: target.x,
        z: target.z,
        y: 2,
        r: narrow ? Math.max(51, 31 / aspect) : Math.max(35, 45 / aspect),
        angle: narrow ? -0.61 : -1.07,
        tilt: narrow ? 0.47 : 0.36,
      };
    }
    return {
      x: otterCentre.x,
      z: otterCentre.z,
      y: 2.35,
      r: Math.max(16, 21 / aspect),
      angle: narrow ? -1.02 : -0.84,
      tilt: narrow ? 0.26 : 0.12,
    };
  }
  function look(name: string) {
    stopWalk();
    sharedViewActive = false;
    sharedZoom = 1;
    clearSpotPin(false);
    clearPreview(false);
    hideBuildError();
    const fuel = fuelViews.find((v) => v === name);
    if (!fuel || !fuelView) go('harbour');
    if (fuel) setFuelView(fuel);
    tracking = name === 'River otters' ? 'otters' : name === 'River otter' ? 'otter'
      : name === 'Grand Banks 42' ? 'boat' : undefined;
    link(name, fuel ? 7 : 8);
    aircraftView = dockViews.includes(name) ? name : undefined;
    const next = fuel ? fuelPose(fuel, camera.aspect) : aircraftView ? flightPose(name) : panoramas[name];
    panorama.hidden = false;
    const illustrativeBerth = [rescueLaunch.name, motorYacht.name, expedition.name, sloop.name, cruiser.name, 'Ketch', 'Pilothouse'].some((boat) => name.startsWith(boat));
    if (sailboats[name] || tracking === 'boat') panorama.textContent = name + ' · Boat Catalog';
    else if (illustrativeBerth) panorama.textContent = name + ' · Illustrative position';
    else panorama.textContent = fuel ? fuelViews[0] : name;
    syncMapControls();
    travel(
      tracking === 'boat' || (illustrativeBerth && !aircraftView) || name === 'Salt Spring docks'
        ? {
            ...next,
            r: next.r * Math.max(1, Math.min(1.95, (0.92 * innerHeight) / innerWidth)),
          }
        : next,
      illustrativeBerth || tracking === 'boat' || !!sailboats[name],
    );
  }
  function applySharePayload(payload: SharePayload, snap: boolean) {
    stopWalk();
    hideSharePopover();
    hideBuildError();
    tracking = undefined;
    aircraftView = undefined;
    shore = undefined;
    shoreNav.hidden = true;
    get('#explore-pub').hidden = true;
    cardActions.replaceChildren();
    cardActions.hidden = true;
    setFuelView();
    selected = undefined;
    focusPin.hidden = true;
    panorama.hidden = true;
    panel.hidden = true;
    current = 'harbour';

    const skyIndex = Math.max(0, SKY_NAMES.indexOf(payload.camera.sky));
    const skyLabel = ['Day', 'Sunset', 'Night'][skyIndex] ?? 'Day';
    targetPhase = skyIndex;
    studio?.time(skyIndex);
    if (lightingControl.value !== skyLabel) lightingControl.value = skyLabel;
    if (snap) phase = targetPhase;

    slider.value = String(Math.round(payload.camera.tide));
    const level = -2.65 + Number(slider.value) * 0.032;
    tide(level, clock, phase);

    let basePose = {
      x: payload.camera.x,
      y: payload.camera.y,
      z: payload.camera.z,
      r: payload.camera.r,
      angle: payload.camera.angle,
      tilt: payload.camera.tilt,
      zoom: payload.camera.zoom,
    };
    let pinWorld: T.Vector3 | undefined;
    spotBoatTrack = undefined;

    if (payload.kind === 'spot') {
      pinWorld = resolvePinWorldPoint(payload.pin, level, movingBoats);
      if (payload.pin.frame === 'boat') {
        const boatObj = movingBoats.get(payload.pin.boatId);
        if (boatObj) {
          boatObj.updateWorldMatrix(true, false);
          const boatPos = boatObj.getWorldPosition(new T.Vector3());
          basePose = resolveBoatWorldCamera(basePose, boatPos, boatObj.rotation.y);
          spotBoatTrack = { boatId: payload.pin.boatId, lastPos: boatPos.clone() };
        }
      }
    }

    const adapted = adaptCameraForViewport(
      basePose,
      payload.camera.aspect,
      camera.aspect,
      camera.fov,
      pinWorld,
      (cam, p) => {
        cam.position.set(p.x, p.y, p.z);
        placeCamera(cam, p, island.ground, level, terrain.obstacles);
      },
    );

    sharedViewActive = true;
    usage('c');
    sharedZoom = adapted.zoom;
    const nextPose: Pose = {
      x: adapted.x,
      y: adapted.y,
      z: adapted.z,
      r: adapted.r,
      angle: adapted.angle,
      tilt: adapted.tilt,
    };
    if (snap) {
      goal = { ...nextPose };
      pose = { ...nextPose };
      from = { ...nextPose };
      fromZoom = sharedZoom;
      camera.zoom = sharedZoom;
      camera.updateProjectionMatrix();
      camera.position.set(pose.x, pose.y, pose.z);
      renderedTarget.copy(camera.position);
      placeCamera(camera, pose, island.ground, level, terrain.obstacles);
      started = -Infinity;
    } else {
      travel(nextPose);
    }
    adjustedOverview = true;
    if (payload.kind === 'spot') {
      setSpotPin(payload.pin, !snap);
    } else {
      clearSpotPin(false);
    }
    syncMapControls();
    lastFrame = '';
  }
  function applyStorefrontBuild(build: StorefrontBuild, snap: boolean) {
    stopWalk();
    hideSharePopover();
    hideBuildError();
    clearSpotPin(false);
    clearPreview(false);
    tracking = undefined;
    aircraftView = undefined;
    shore = undefined;
    shoreNav.hidden = true;
    get('#explore-pub').hidden = true;
    cardActions.replaceChildren();
    cardActions.hidden = true;
    setFuelView();
    selected = undefined;
    focusPin.hidden = true;
    panorama.hidden = true;
    panel.hidden = true;
    current = 'harbour';

    const storefront = getStorefrontContext(build.shopKey, terrain.ground);
    if (!storefront) {
      go('harbour');
      usage('d', '');
      showBuildError(`Couldn’t find storefront "${build.shopKey}" in Ganges.`);
      return;
    }

    if (build.sky) {
      const skyIndex = Math.max(0, SKY_NAMES.indexOf(build.sky));
      const skyLabel = ['Day', 'Sunset', 'Night'][skyIndex] ?? 'Day';
      targetPhase = skyIndex;
      if (lightingControl.value !== skyLabel) lightingControl.value = skyLabel;
      if (snap) phase = targetPhase;
    }

    activeBuild = mountStorefrontBuild(scene, build, storefront);
    activeBuild.update(clock, phase, reduced.matches);
    renderer.shadowMap.needsUpdate = true;

    const stop = downtown.find((s) => !s.hash && s.key === build.shopKey);
    const level = -2.65 + Number(slider.value) * 0.032;
    const defaultR = stop ? stop.min : Math.max(10, storefront.width * 1.05);
    const r = build.camera?.r ?? defaultR;
    const angle = build.camera
      ? storefront.yaw + T.MathUtils.degToRad(build.camera.angleDeg)
      : (stop?.angle ?? storefront.yaw + 0.24);
    const tilt = build.camera
      ? T.MathUtils.degToRad(build.camera.tiltDeg)
      : Math.max(stop?.tilt ?? 0.08, 0.08);
    const targetY =
      storefront.origin.y +
      T.MathUtils.clamp(
        Math.max(storefront.height * 0.45, (build.summary.bounds.maxY + Math.max(0, build.summary.bounds.minY)) * 0.5),
        1.6,
        storefront.height + 2.5,
      );
    const spanWidth = Math.max(
      storefront.width,
      stop?.width ?? storefront.width,
      build.summary.bounds.maxX - build.summary.bounds.minX + 1.5,
    );
    const zoom = storefrontZoom(r, spanWidth, camera.aspect, camera.fov);

    sharedViewActive = true;
    sharedZoom = zoom;
    adjustedOverview = true;
    const nextPose: Pose = {
      x: stop ? stop.x : storefront.origin.x,
      y: targetY,
      z: stop ? stop.z : storefront.origin.z,
      r,
      angle,
      tilt,
    };

    if (snap) {
      goal = { ...nextPose };
      pose = { ...nextPose };
      from = { ...nextPose };
      fromZoom = sharedZoom;
      camera.zoom = sharedZoom;
      camera.updateProjectionMatrix();
      camera.position.set(pose.x, pose.y, pose.z);
      renderedTarget.copy(camera.position);
      placeCamera(camera, pose, terrain.meshHeight, level, terrain.obstacles);
      started = -Infinity;
    } else {
      travel(nextPose);
    }

    buildTitle.textContent = build.title;
    buildSubtitle.textContent = storefront.name + ' · Preview';
    buildCard.hidden = false;
    usage('c');
    usage('w', 1, build.shopKey);
    syncMapControls();
    lastFrame = '';
  }
  function fromLink(snap = false) {
    usage('l', snap ? 1 : 0);
    clearPreview();
    if (location.hash.toLowerCase().startsWith('#world?')) {
      const world = personal.open(location.hash, snap);
      if (world) {
        usage('c');
        const firstKind = world.items[0].kind;
        usage('w', 0, world.items.every(i => i.kind === firstKind) ? firstKind : 'mixed', world.items.length);
        const label = world.items[0].label;
        proposal = { label, url: buildWorldUrl(location.href, world) };
        buildTitle.textContent = label;
        buildSubtitle.textContent = world.items.length > 1 ? 'Preview · ' + world.items.length + ' additions' : 'Illustration';
        buildCard.hidden = false;
        return;
      }
      go('harbour');
      usage('d', '');
      showBuildError('Ask your chat to resend the full map link. This one won’t open.');
      return;
    }
    if (isStorefrontBuildHash(location.hash)) {
      const parsed = parseStorefrontBuildHash(location.hash);
      if (parsed.ok) return applyStorefrontBuild(parsed.build, snap);
      go('harbour');
      usage('d', '');
      showBuildError('This storefront link won’t open. Ask your chat to fix it.');
      return;
    }
    if (isShareHash(location.hash)) {
      const [share, draft] = location.hash.split('&correction=');
      const parsed = parseShareHash(share);
      if (parsed.ok) {
        applySharePayload(parsed.payload, snap);
        if (draft && parsed.payload.kind === 'spot') {
          correction = new URLSearchParams('note=' + draft).get('note')!.slice(0, 500);
          openReview(true);
        }
        return;
      }
      usage('e', 6);
      go('harbour');
      usage('d', '');
      return;
    }
    const stop = location.hash.slice(1).toLowerCase();
    if (stop === 'island') return showIsland();
    if (stop === 'walk') return enterWalk();
    if (stop === 'ride') return void enterRide();
    if (stop === 'village' || stop === 'ganges') return showShore(downtown[0]);
    if (stop === 'place/ganges-marina' || stop === 'ganges-marina') return look(fuelViews[0]);
    if (stop === 'harbours-end-marine-equipment' || stop === 'place/harbours-end-marine-equipment')
      return showShore(shoreStops[0]);
    const destination = allStops.find((s) => shoreLink(s) === stop);
    if (destination) return showShore(destination);
    const preset = [...dockViews, ...fuelViews, ...Object.keys(panoramas)].find(
      (name) => slug(name) === stop,
    );
    const place = places.find((p) => slug(p.name) === stop.replace(/-(photo|viewpoint)$/, ''));
    const view = views.find((v) => v === stop);
    const business = businesses.find((b) => b.key === stop);
    if (business) visitBusiness(business);
    else if (preset) look(preset);
    else if (place) {
      go(place.view);
      visit(place);
    } else if (view) go(view);
    else if (!stop || stop === 'helm') go('harbour');
  }
  if (location.hash) {
    fromLink(true);
    if (current === 'island' || current === 'fulford' || sharedViewActive) {
      if (Math.hypot(goal.x - east, goal.z - south) < 2400 && goal.r < 6000) await requestVillage();
      pose = { ...goal };
      started = -Infinity;
    }
  } else syncMapControls();
  usage('i', aerial ? 0 : 1);
  window.addEventListener('hashchange', () => fromLink());
  const landmarks = sites.flatMap((site) => {
    const point = locationOf(site);
    if (!point || places.some((p) => p.name === site.name)) return [];
    return [{ ...point, name: site.name, view: 'harbour' as const, site }];
  });
  function minPinDistance() {
    return shore ? stopPose(stops[0]).r * 1.4 : 0;
  }
  function activatePin(
    button: HTMLButtonElement,
    target: { x: number; y: number; z: number },
    open: () => void,
  ) {
    // A distant pin can move the camera without changing the URL. Cancel a
    // pending Walk here too, so it cannot take over after that move.
    if (!walkPending.hidden) {
      walkPending.hidden = true;
      link(current, -1);
    }
    const next = pillApproach(camera.position, target, pose, camera.aspect, minPinDistance());
    if (!next) return open();
    if (!shore) panorama.hidden = true;
    travel(next);
    adjustedOverview = true;
    priorityPin = button;
    syncMapControls();
  }
  // Keep the two destinations and Fuel Dock ahead of individual shop labels.
  const destinations = places.filter((p) => p === places[0] || p.name === 'Ganges');
  const primary = [...destinations, ...places.filter((p) => p.name === fuelViews[0])];
  const markers = [...primary, ...landmarks, ...places.filter((p) => !primary.includes(p))].map((place) => {
    const button = document.createElement('button');
    button.className = 'pin';
    button.textContent = place.name;
    button.style.display = 'none';
    const y =
      'site' in place
        ? Math.max(1, terrain.ground(place.x, place.z)) + 6
        : place.name === 'Hastings House'
          ? 23
          : 4;
    const marker = { place, button, y, dialog: false };
    if ('site' in place) {
      const stop = businesses.find((b) => b.site === place.site)!;
      const kind = place.site.tenants.every((e) => e.kind === stop.entry.kind) ? stop.entry.kind : 'All';
      button.innerHTML = icon(kind === 'All' ? 'pin' : kind);
      button.style.setProperty('--tint', 'var(--color-' + colors[kind] + ')');
      button.append(place.name);
      if (place.site.tenants.length > 1) {
        const count = document.createElement('b');
        count.textContent = String(place.site.tenants.length);
        button.append(count);
        marker.dialog = true;
      }
      button.onclick = () =>
        activatePin(button, { x: place.x, y: marker.y, z: place.z }, () => {
          if (place.site.tenants.length > 1) browseSite(place.site);
          else visitBusiness(stop);
        });
    } else if (place.name === fuelViews[0]) {
      button.innerHTML = icon('pump');
      button.append(place.name);
      marker.dialog = true;
      button.onclick = () => activatePin(button, { x: place.x, y: marker.y, z: place.z }, browseFuel);
    } else {
      button.innerHTML = icon(
        place.name === 'Moby’s Pub'
          ? 'Food & drink'
          : place.name === 'Hastings House'
            ? 'Stay'
            : place.name === 'Ganges'
              ? 'Shops'
              : 'Marine',
      );
      if (destinations.includes(place)) {
        button.classList.add('destination');
        button.append(place.name === 'Ganges' ? 'Village' : 'Marina');
        button.setAttribute(
          'aria-label',
          place.name === 'Ganges' ? 'Village, downtown Ganges' : 'Salt Spring Marina',
        );
      } else button.append(place.name);
      const areaOverview =
        place.name === 'Salt Spring Marina' ||
        place.name === 'Ganges' ||
        place.name === shoreStops[0].name ||
        place.name === 'Hastings House';
      const open = () =>
        place.name === 'Ganges'
          ? showShore(downtown[0])
          : place.name === 'Hastings House'
            ? showShore(estateStops[0])
            : visit(place);
      button.onclick = areaOverview ? open : () => activatePin(button, { x: place.x, y: marker.y, z: place.z }, open);
    }
    pins.append(button);
    return marker;
  });
  const fulfordShops = new Set(['fulford-mercantile', 'fulford-pottery', 'fulford-wardrobe']);
  const waterfrontMarkers = allStops
    .filter((s) => s.hit)
    .map((stop) => {
      const button = document.createElement('button');
      button.className = 'pin';
      button.style.display = 'none';
      const landmark = between.includes(stop);
      const kind = fulfordShops.has(stop.key) ? 'Shops' : stop.key === 'fulford-rock-salt'
        ? 'Food & drink' : businesses.find((b) => b.key === 'place/' + stop.key)?.entry.kind ?? 'Marine';
      button.innerHTML = icon(landmark ? 'pin' : kind);
      button.style.setProperty('--tint', 'var(--color-' + (landmark ? 'primary' : colors[kind]) + ')');
      button.append(stop.key === 'manor-dining' || stop.key === 'wellspring-spa' ? stop.name : stop.label);
      button.setAttribute('aria-label', stop.name);
      const marker = { place: stop, button, y: stop.y + 2.2, dialog: false };
      button.onclick = () => activatePin(button, { x: stop.x, y: marker.y, z: stop.z }, () => showShore(stop));
      pins.append(button);
      return marker;
    });
  const harbours = [
    { name: 'Ganges', ...overview('harbour'), open: () => go('harbour') },
    { name: 'Fulford', x: fulford[0].x, z: fulford[0].z, open: () => go('fulford') },
  ].map(place => {
    const button = document.createElement('button');
    button.className = 'pin destination';
    button.innerHTML = icon('Marine');
    button.append(place.name);
    button.style.display = 'none';
    button.onclick = place.open;
    pins.append(button);
    return { place, button, y: 5, dialog: false };
  });
  const shopPin = ({ place }: (typeof waterfrontMarkers)[number]) =>
    fulfordShops.has(place.key) || place.key === 'fulford-rock-salt';
  const allMarkers = [
    ...harbours,
    ...waterfrontMarkers.filter(shopPin),
    ...waterfrontMarkers.filter(marker => !shopPin(marker)),
    ...markers,
  ];
  const controls = document.querySelectorAll<HTMLElement>(
    '.brand, #panorama, #reset, #dock, footer, #spot-card, #build-card, #build-error',
  );
  const sizes = new Map<HTMLButtonElement, { width: number; height: number }>();
  const lastChoices = new Map<HTMLButtonElement, Position>();
  // Revealing Reset on the first drag resizes the controls. Reuse label
  // sizes unless the viewport or font changes, even in reduced motion.
  function remeasurePins() {
    sizes.clear();
    lastChoices.clear();
    positionPins();
  }
  document.fonts.addEventListener('loadingdone', remeasurePins);
  const measurePins = new ResizeObserver(entries => {
    if (entries.some(entry => entry.target === pins)) remeasurePins();
    else positionPins();
  });
  measurePins.observe(pins);
  for (const control of controls) measurePins.observe(control);
  function positionPins() {
    const active = !personal.visible && !activeSpot && !activeBuild && !walking && !tracking && !aircraftView && !fuelView && !selected;
    const minDistance = minPinDistance();
    const nearFulford = Math.hypot(pose.x - east, pose.z - south) < 750;
    const wide = pose.r > 2450 || (!nearFulford && !besideRoad() && Math.hypot(pose.x, pose.z) > 1800);
    experience.classList.toggle('wide', wide);
    const projected = active
      ? allMarkers.flatMap(({ place, button, y, dialog }) => {
          if ('open' in place) {
            if (!wide || !isFreeOverview()) return [];
          } else if (wide) return [];
          else if ('view' in place) {
            if (nearFulford || shore || (current !== place.view && !(place.name === fuelViews[0] && current === 'marina'))) return [];
          } else if (nearFulford && !besideRoad()) {
            if (shore || pose.r < 40 || !fulford.includes(place)) return [];
          } else if (shore !== stops[0] || !stops.includes(place)) return [];
          const point = new T.Vector3(place.x, y, place.z).project(camera);
          if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1) return [];
          if (dialog) {
            const far = Boolean(
              pillApproach(camera.position, { x: place.x, y, z: place.z }, pose, camera.aspect, minDistance),
            );
            if (far) button.removeAttribute('aria-haspopup');
            else button.setAttribute('aria-haspopup', 'dialog');
          }
          return [
            {
              button,
              x: Math.round(((1 + point.x) * innerWidth) / 2),
              y: Math.round(((1 - point.y) * innerHeight) / 2),
            },
          ];
        })
      : [];
    if (priorityPin) {
      const index = projected.findIndex((item) => item.button === priorityPin);
      if (index > 0) projected.unshift(...projected.splice(index, 1));
    }
    // Measure newly visible labels in one layout pass before moving any buttons.
    for (const { button } of projected) if (!sizes.has(button)) button.style.display = '';
    const candidates = projected.map(({ button, x, y }) => {
      if (!sizes.has(button)) sizes.set(button, { width: button.offsetWidth, height: button.offsetHeight });
      return { button, x, y, ...sizes.get(button)!, previous: nearFulford && !adjustedOverview ? undefined : lastChoices.get(button) };
    });
    const blocks = Array.from(controls, (c) => c.getBoundingClientRect()).filter((r) => r.width && r.height);
    const phone = innerWidth < 740;
    let limit = !shore && phone ? 4 : 6;
    if (shore === shoreStops[0]) limit = 7;
    if (shore === downtown[0] && phone) limit = 4;
    if (shore === estateStops[0] && phone) {
      // Keep the three main destinations in view. Reveal other stops as the
      // projected distances between buildings grow.
      const scale = innerHeight / pose.r;
      limit = scale < 3 ? 3 : scale < 4 ? 4 : 6;
    }
    const placed = layoutPins(candidates, blocks, innerWidth, innerHeight, limit);
    lastChoices.clear();
    for (const [{ button, x, y }, { label, angle, length, choice }] of placed) {
      lastChoices.set(button, choice);
      button.style.transform = 'translate3d(' + label.left + 'px,' + label.top + 'px,0)';
      button.style.setProperty('--dot-x', x - label.left + 'px');
      button.style.setProperty('--dot-y', y - label.top + 'px');
      button.style.setProperty('--length', length + 'px');
      button.style.setProperty('--angle', angle + 'deg');
    }
    for (const { button } of allMarkers) {
      const hide = !lastChoices.has(button);
      // Many page-wide :has() selectors depend on [hidden]. Changing it
      // on every pin makes WebKit rescan the controls for each label.
      if (hide !== (button.style.display === 'none')) button.style.display = hide ? 'none' : '';
    }
  }
  get('#leave-walk').onclick = leaveWalk;
  get('#ride').onclick = () => void enterRide();
  get('#back').onclick = () => go(current);
  orbitButton.onclick = () => {
    orbitMode = !orbitMode;
    syncMapControls();
  };
  more.onclick = (event) => {
    if ((event.target as HTMLElement).closest('#island, #help-button')) more.hidePopover();
  };
  // Hands come off the controls while the panel is open, then go back.
  for (const panel of document.querySelectorAll<HTMLElement>('[popover]')) panel.addEventListener('toggle', (event) => {
    heldKeys.clear();
    walkPad.reset();
    if (event.newState === 'open' || document.querySelector(':popover-open')) return;
    if (walking) canvas.focus({ preventScroll: true });
    else if (panel === shareViewPopover && (document.activeElement === document.body || panel.contains(document.activeElement))) get('#more-button').focus({ preventScroll: true });
  });
  lightingControl.addEventListener('valuechange', (event) => {
    targetPhase = ['Day', 'Sunset', 'Night'].indexOf((event as CustomEvent).detail.value);
    if (studio && targetPhase !== studio.look.phase) studio.time(targetPhase);
  });
  let lastControl = -Infinity;
  function control(
    dx: number,
    dy: number,
    scale = 1,
    before?: Point,
    after = before,
    mode: 'pan' | 'orbit' = 'orbit',
    rotation = 0,
  ) {
    lastControl = performance.now();
    const free = isFreeOverview();
    const baseMinR = shore
      ? shoreZoomFloor(shore.min, isStorefront(shore))
      : fuelView || aircraftView === buoy
        ? 2.4
        : aircraftView
          ? 10
          : tracking === 'otters' || tracking === 'otter' ? 1.1 : tracking
            ? 15
            : 32;
    const minR = sharedViewActive || activeSpot ? Math.min(baseMinR, 2.4) : Math.min(baseMinR, goal.r);
    const travelling = !reduced.matches && performance.now() - started < duration;
    const interrupt = free && (rotation !== 0 || (scale === 1 && interruptsTravel(dx, dy, before, after))
      || (duration > 780 && scale !== 1));
    if (free) {
      adjustedOverview = true;
      if (reset.hidden) reset.hidden = false;
    }
    if (mode === 'pan' && interruptsTravel(dx, dy, before, after)) {
      spotBoatTrack = undefined;
    }
    if (scale > 1) priorityPin = undefined;
    if (interrupt && travelling) goal = { ...pose, r: Math.max(minR, pose.r) };
    const offset = (point: Point) => waterOffset(point, innerWidth, innerHeight,
      { ...goal, tilt: overviewTilt(goal.tilt, goal.r) }, camera.getEffectiveFOV());
    const pivot = free && before && offset(before);
    if (scale !== 1) goal.r = T.MathUtils.clamp(goal.r * scale, minR, free ? maxRadius : 2100);
    if (mode === 'orbit') {
      goal.angle += rotation - dx * 0.006;
      // The detail cameras sit against the office wall. Keep them on the
      // visitor side, with the full orbit available in the dock overview.
      if (shore && shore !== stops[0]) {
        goal.angle = T.MathUtils.clamp(goal.angle, shore.angle - 0.92, shore.angle + 0.92);
      }
      if (fuelView && fuelView !== fuelViews[0]) {
        const centre = fuelPose(fuelView, camera.aspect).angle;
        goal.angle = T.MathUtils.clamp(goal.angle, centre - 1.08, centre + 1.08);
      }
    }
    // Wheel zoom uses pan mode but still changes the water-level tilt limit.
    const tiltDelta = mode === 'orbit' ? dy * 0.005 : 0;
    if (aircraftView === motorYacht.name) goal.tilt = motorYachtTilt(goal.r, goal.tilt + tiltDelta);
    else if (tiltDelta)
      goal.tilt = T.MathUtils.clamp(
        goal.tilt + tiltDelta,
        (shore && (stops === downtown || stops === fulford || stops === between)) || sharedViewActive
          ? -0.12
          : shore || selected?.key === 'place/harbour-house-hotel'
            ? 0.012
            : 0.09,
        shore ? Math.PI / 2 - 0.001 : 1.49,
      );
    if (pivot && after) {
      const next = offset(after);
      goal.x = T.MathUtils.clamp(goal.x + pivot.x - next.x, -7400, 11000);
      goal.z = T.MathUtils.clamp(goal.z + pivot.z - next.z, -9900, 16100);
    }
    if (free && (pivot || scale !== 1) && (!travelling || interrupt)) {
      const distance = Math.hypot(goal.x - east, goal.z - south);
      if (distance < 2400 && goal.r < 6000) void requestVillage();
      const ganges = Math.hypot(goal.x, goal.z);
      if (ganges > 1800 || distance < 750 || current === 'island') {
        goal.y = Math.max(0, island.ground(goal.x, goal.z));
      }
      // A drag changes the local pins without starting a new camera journey.
      if (goal.r > 2450 || ganges > 1800 || current === 'island' || current === 'fulford') {
        const region = goal.r > 2450 ? 'island' : distance < 750 ? 'fulford' : ganges < 1800 ? 'harbour' : 'island';
        const valley = besideRoad() && goal.r <= 2450 && nearRoad(goal.x, goal.z, 1200);
        if (!valley && (region !== current || besideRoad())) {
          current = region;
          if (region === 'harbour') goal.y = 0;
          shore = undefined;
          shoreNav.hidden = true;
          panorama.hidden = true;
          aircraftView = undefined;
          if (!activeSpot && !sharedViewActive) link(current);
          syncMapControls();
        }
      }
    }
    if (interrupt || !travelling) started = -Infinity;
  }
  function applyZoom(factor: number, pivot?: Point) {
    control(0, 0, factor, pivot, pivot, 'pan');
  }
  function stepZoom(factor: number, pivot?: Point) {
    if (reduced.matches) applyZoom(factor, pivot);
    else zoomSteps.add(factor, performance.now(), pivot);
  }
  get('#in').onclick = () => (walking ? mover.zoom(0.84) : stepZoom(0.8));
  get('#out').onclick = () => (walking ? mover.zoom(1.19) : stepZoom(1.25));
  const compass = get('#north');
  const needle = get('#reset svg');
  let lastBearing = NaN;
  compass.onclick = () => {
    if (!isFreeOverview()) return;
    control(0, 0, 1, undefined, undefined, 'orbit', -pose.angle);
  };
  const apple = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
  get('#quick-zoom').textContent = `Double-tap and drag ${apple ? 'up' : 'down'} to zoom in, ${apple ? 'down' : 'up'} to zoom out.`;
  function zoomAt(point: Point, factor: number) {
    if (walking) mover.zoom(factor);
    else applyZoom(factor, point);
  }
  function lookAround(dx: number, dy: number) {
    if (walking) mover.look(dx, dy);
    else control(dx, dy);
  }
  function pan(dx: number, dy: number) {
    const center = { x: innerWidth / 2, y: innerHeight / 2 };
    control(0, 0, 1, center, { x: center.x + dx, y: center.y + dy }, 'pan');
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-step]')) {
    button.onclick = () => {
      const [dx, dy] = button.dataset.step!.split(',').map(Number);
      if (button.closest('#pan-steps')) pan(dx, dy);
      else lookAround(dx, dy);
    };
  }
  const preference = get<HTMLSelectElement>('#scroll-action');
  const preferenceKey = 'saltspring.scrollAction';
  try {
    const stored = localStorage.getItem(preferenceKey);
    if (stored === 'pan' || stored === 'zoom') preference.value = stored;
  } catch { /* Storage is optional in embedded views. */ }
  preference.onchange = () => {
    try { localStorage.setItem(preferenceKey, preference.value); } catch { /* Keep the session choice. */ }
  };
  const wheel = wheelInput();
  for (const surface of [canvas, pins])
    surface.addEventListener(
      'wheel',
      (e) => {
        if (e.metaKey || e.altKey) return;
        const action = wheel(e, preference.value as WheelPreference, innerHeight);
        if (action.kind === 'zoom' && action.factor === 1) return;
        e.preventDefault();
        if (action.kind === 'zoom') {
          const pivot = { x: e.clientX, y: e.clientY };
          if (!walking && Math.abs(e.deltaY) >= 40 && !e.ctrlKey) stepZoom(action.factor, pivot);
          else zoomAt(pivot, action.factor);
        } else {
          zoomSteps.cancel();
          if (action.kind === 'orbit' || !isFreeOverview()) lookAround(action.dx, action.dy);
          else pan(action.dx, action.dy);
        }
      },
      { passive: false },
    );
  const flushGesture = gestures(
    [canvas, pins],
    (gesture: Drag) => {
      zoomSteps.cancel();
      if (walking) {
        mover.look(gesture.dx, gesture.dy);
        return;
      }
      const mode = dragMode(isFreeOverview(), orbitMode, gesture.orbit);
      if (mode === 'pan') control(0, 0, 1, gesture.before, gesture.after, 'pan');
      else control(gesture.dx, gesture.dy, 1, undefined, undefined, 'orbit');
    },
    (before: Pinch, after: Pinch) => {
      zoomSteps.cancel();
      if (walking) {
        mover.look(-pinchRotation(before, after) / 0.0055, 0);
        mover.zoom(before.span / after.span);
        return;
      }
      control(0, 0, before.span / after.span, before, after, 'orbit', pinchRotation(before, after));
    },
    (e) => {
      if (personal.visible) return;
      if (walking) return;
      if (shore?.hash === 'hastings-reception' || shore?.hash === 'hastings-arrival') {
        // Only the rendered cat can be tapped, including while the GLB is loading.
        const cat = scene.children.find(child => child.userData.receptionCat && child.visible);
        if (!cat) return;
        const point = cat.position.clone();
        point.y += 0.24;
        point.project(camera);
        const distance = Math.hypot(
          e.clientX - ((1 + point.x) * innerWidth) / 2,
          e.clientY - ((1 - point.y) * innerHeight) / 2,
        );
        if (Math.abs(point.z) <= 1 && distance < Math.max(26, innerHeight * 0.05)) {
          showShore(estateStops.find(stop => stop.hash === 'hastings-george')!);
          return true;
        }
      } else if (!shore && Math.hypot(pose.x - east, pose.z - south) < 750) {
        const hit = shoreTarget(camera, e, fulford);
        if (hit) { showShore(hit); return true; }
      } else if (shore === stops[0]) {
        const hit = shoreTarget(camera, e, stops);
        if (hit) { showShore(hit); return true; }
      } else if (fuelView === fuelViews[0]) {
        const view = fuelTarget(scene, camera, e);
        if (view) { look(view); return true; }
      }
    },
    chooseSpot,
    450,
    { apple, zoom: zoomAt, tilt: dy => lookAround(0, dy) },
  );
  function chooseSpot(e: {clientX: number; clientY: number}) {
      if (personal.visible || activeBuild || ride?.holding) return;
      if (aerial) return showBuildError('Wait for the map to load, then tap again.');
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = 1 - ((e.clientY - rect.top) / rect.height) * 2;
      const level = -2.65 + Number(slider.value) * 0.032;
      const picked = pickVisibleSpot(pose.r >= 4200 ? island.wide : scene, camera, ndcX, ndcY, level, canvas.height);
      if (!picked) return showBuildError('Tap land or water.');
      hideBuildError();
      spotBoatTrack = undefined;
      const storefrontMatch =
        picked.anchor.frame === 'world' ? resolveStorefrontAtWorldPoint(picked.worldPoint, terrain.ground) : undefined;
      setSpotPin(picked.anchor, true, storefrontMatch);
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') document.body.classList.add('touch-walk');
    },
    { passive: true },
  );
  canvas.onkeydown = (e) => {
    if (walking) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      return stepZoom(0.8);
    }
    if (e.key === '-') {
      e.preventDefault();
      return stepZoom(1.25);
    }
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-20, 0],
      ArrowRight: [20, 0],
      ArrowUp: [0, 20],
      ArrowDown: [0, -20],
    };
    const delta = moves[e.key];
    if (!delta) return;
    e.preventDefault();
    const mode = dragMode(isFreeOverview(), orbitMode, e.shiftKey);
    if (mode === 'pan') {
      const center = { x: innerWidth / 2, y: innerHeight / 2 };
      control(0, 0, 1, center, { x: center.x - delta[0] * 3.2, y: center.y + delta[1] * 3.2 }, 'pan');
    } else control(delta[0], delta[1], 1, undefined, undefined, 'orbit');
  };
  const walkKeyCodes = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'KeyQ',
    'KeyE',
    'ShiftLeft',
    'ShiftRight',
  ]);
  window.addEventListener('keydown', (e) => {
    if (
      e.defaultPrevented ||
      tenants.open ||
      document.querySelector('dialog[open]') ||
      buildSubmitDialog.open ||
      document.querySelector(':popover-open')
    ) return;
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select');
    if (e.key === 'Escape') {
      if (activeSpot) {
        e.preventDefault();
        clearSpotPin(true);
      } else if (activeBuild || personal.visible) {
        e.preventDefault();
        clearPreview(true);
      } else if (walking) {
        e.preventDefault();
        leaveWalk();
      } else leaveShore();
      return;
    }
    if (
      e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey &&
      !(e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]'))
    ) {
      e.preventDefault();
      browseDirectory();
      return;
    }
    if (!walking || typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      mover.zoom(0.84);
      return;
    }
    if (e.key === '-') {
      e.preventDefault();
      mover.zoom(1.19);
      return;
    }
    if (walkKeyCodes.has(e.code)) {
      e.preventDefault();
      heldKeys.add(e.code);
    }
  });
  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    heldKeys.clear();
  });
  const previousEye = new T.Vector3();
  let detour = false;
  let pendingDetail: ReturnType<typeof detailedScene> | undefined;
  let pendingRelief: ReturnType<typeof contours.fetchRelief> | undefined;
  async function refine() {
    try {
      // A dropped terrain stream should not rebuild a completed village.
      pendingDetail ??= detailedScene().catch(error => {
        pendingDetail = undefined;
        throw error;
      });
      pendingRelief ??= contours.fetchRelief().catch(error => {
        pendingRelief = undefined;
        throw error;
      });
      const [next, heights] = await Promise.all([pendingDetail, pendingRelief]);
      pendingRelief = undefined;
      pendingDetail = undefined;
      const full = contours.islandTerrain(heights, (x, z) => next.terrain.meshHeight(x, z));
      // Keep the current draw during a gesture or a camera glide. First use of
      // the full scene also uploads textures and renders the shadow map.
      while (performance.now() - lastControl < 160 || (!reduced.matches && performance.now() - started < duration))
        await new Promise(requestAnimationFrame);
      wildlife = next.wildlife;
      ({ scene, terrain, tide, pedestrian, movingBoats, updateCamera, openRoad, draw } = next);
      mover = walkController = new WalkController(terrain.meshHeight, terrain.obstacles);
      // Preserve stop identity for pins, selections and the Walk return route.
      shopStops(terrain.ground).forEach((stop, i) => Object.assign(downtown[i], stop));
      for (const marker of waterfrontMarkers) marker.y = marker.place.y + 2.2;
      for (const marker of markers) {
        const { place } = marker;
        if ('site' in place) marker.y = Math.max(1, terrain.ground(place.x, place.z)) + 6;
      }
      shoreTarget = pickFronts(allStops);
      if (shore && stops === downtown && !adjustedOverview) {
        goal.y = shore.y;
        pose.y = shore.y;
      }
      lastFrame = '';
      renderer.shadowMap.needsUpdate = true;
      // The opening scene owns the temporary, lower-resolution island.
      // Swap its route and mesh together and retain the current viewpoint.
      aerial?.scene.remove(island.land);
      island.relief.geometry.dispose();
      island.grain.dispose();
      island = full;
      scene.add(island.land);
      if (village) scene.add(village.village);
      // Keep the small Ganges mesh for subsequent approaches from the island.
      aerial = undefined;
      personal.remount();
      void upgrade();
      if (location.hash.toLowerCase() === '#walk') enterWalk();
      else if (location.hash.toLowerCase() === '#ride') void enterRide();
      else if (activeBuild && isStorefrontBuildHash(location.hash)) fromLink(true);
      else if (isShareHash(location.hash) && activeSpot?.frame === 'boat' && !spotBoatTrack) fromLink(true);
    } catch (error) {
      walkPending.hidden = true;
      console.error('Detailed village unavailable', error);
      const retry = document.createElement('button');
      retry.id = 'retry-detail';
      // A failed ES module can remain rejected for the life of this document.
      const failedModule = error instanceof Error && /dynamically imported module|module script|importing a module/i.test(error.message);
      retry.textContent = failedModule ? 'Reload map' : 'Retry map details';
      function resume() {
        window.removeEventListener('online', resume);
        retry.remove();
        if (failedModule) location.reload();
        else void refine();
      }
      retry.onclick = resume;
      if (!failedModule) window.addEventListener('online', resume, { once: true });
      experience.append(retry);
    }
  }
  function drawApproach(southern: boolean, level: number) {
    if (native) native.layer.hidden = true;
    if (southern) {
      if (village) island.wide.add(village.approach);
      try {
        renderer.render(island.wide, camera);
      } finally {
        village?.approach.removeFromParent();
      }
    } else if (approach) {
      approach.tide(level);
      approach.draw(camera, { phase });
    }
  }
  function render(now: number) {
    if (!walkPending.hidden && (pedestrian || !/^#(walk|ride)$/i.test(location.hash)))
      walkPending.hidden = true;
    flushGesture();
    if (walking) zoomSteps.cancel();
    else zoomSteps.advance(performance.now(), applyZoom);
    const elapsed = now - previous;
    const dt = Math.min(0.15, elapsed / 1000);
    previous = now;
    const level = -2.65 + Number(slider.value) * 0.032;
    // If the terminal is still in transit, keep the coastline in view
    // instead of zooming to empty water. A new gesture replaces this trip.
    const holdAt = duration * 0.66;
    const waitingForVillage = fetchingVillage && current === 'fulford' && !adjustedOverview &&
      !shore && from.r >= 4200 && (reduced.matches || now - started >= holdAt);
    if (waitingForVillage) started = now - holdAt;
    const t = reduced.matches && !waitingForVillage
      ? 1
      : T.MathUtils.smootherstep(now - started, 0, duration);
    for (const key of Object.keys(goal) as (keyof Pose)[])
      pose[key] = T.MathUtils.lerp(from[key], goal[key], t);
    if (adjustedOverview && isFreeOverview()) pose.tilt = overviewTilt(pose.tilt, pose.r);
    if (pose.angle !== lastBearing) {
      lastBearing = pose.angle;
      needle.style.transform = `rotate(${pose.angle}rad)`;
    }
    // The island camera is already above the ridges.
    const lift = Math.max(from.r, goal.r) >= 4200
      ? 0
      : crossingLift(Math.hypot(goal.x - from.x, goal.z - from.z), t);
    if (lift) {
      pose.r += lift;
      pose.tilt = T.MathUtils.lerp(pose.tilt, 1.38, Math.min(1, lift / 2700));
    }
    // Lift the sight line over the shop roof when moving between the two rows.
    if (shore && Math.hypot(goal.z - from.z, goal.x - from.x) > 10 && Math.max(goal.r, from.r) < 80) {
      pose.tilt = Math.min(1.53, pose.tilt + 0.56 * Math.sin(Math.PI * t));
      if (stops !== shoreStops) pose.y += 21 * Math.sin(Math.PI * t);
    }
    // Only manual zoom changes the radius of a street view. Leave the
    // scripted arrivals alone, including the low angles on Purvis Lane.
    if (shore && stops === downtown && shore !== stops[0] && goal.r > shore.min)
      pose.tilt = streetTilt(pose.tilt, pose.r, shore.min);
    phase = reduced.matches
      ? targetPhase
      : phase + T.MathUtils.clamp(targetPhase - phase, -dt * 1.6, dt * 1.6);
    if (level !== lastLevel || phase !== lastPhase) {
      renderer.shadowMap.needsUpdate = true;
      lastLevel = level;
      lastPhase = phase;
    }
    if (!reduced.matches && !studio?.paused) clock += dt;
    const seconds = clock;
    const dismissLoading = () => {
      if (!experience.inert) return;
      window.clearTimeout(sunset);
      experience.inert = false;
      performance.mark('harbour-interactive');
      document.documentElement.classList.remove('opening-map');
      void rememberMap();
      if (aerial) requestAnimationFrame(() => void refine());
      const dismiss = () => {
        if (loading.hidden) return;
        loading.hidden = true;
        // Keep the attribution visible for five seconds after the loading screen clears.
        window.setTimeout(() => { get('#map-credit').hidden = true; }, 5000);
      };
      if (aerial && dressed) {
        loading.style.pointerEvents = 'none';
        // The map already responds. Lift the cover once the picture is on it, or without it.
        void Promise.race([dressed, new Promise(resolve => setTimeout(resolve, 250))])
          .then(() => requestAnimationFrame(() => requestAnimationFrame(dismiss)));
        return;
      }
      loading.classList.add('arrived');
      loading.addEventListener('transitionend', dismiss, { once: true });
      if (aerial || reduced.matches) dismiss();
      else window.setTimeout(dismiss, 650);
    };
    if (walking && pedestrian) {
      const keyForward =
        (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0) -
        (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0);
      const keyRight =
        (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) -
        (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0);
      const keyTurn = (heldKeys.has('KeyE') ? 1 : 0) - (heldKeys.has('KeyQ') ? 1 : 0);
      const forward = T.MathUtils.clamp(keyForward + walkPad.forward, -1, 1);
      const right = T.MathUtils.clamp(keyRight + walkPad.right, -1, 1);
      // The controls fade while the visitor is moving.
      if (underway !== !!(forward || right)) document.body.classList.toggle('moving', underway = !underway);
      if (forward > 0 && !learned) document.body.classList.toggle('learned', learned = true);
      const walk = mover.update(
        dt,
        {
          forward,
          right,
          turn: keyTurn,
          sprint: heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'),
        },
        terrain.meshHeight,
        level,
        terrain.obstacles,
        reduced.matches,
      );
      const walkFrame = [
        'walk',
        walk.x.toFixed(3),
        walk.y.toFixed(3),
        walk.z.toFixed(3),
        walk.heading.toFixed(3),
        walk.gaitPhase.toFixed(3),
        walk.strideBlend.toFixed(3),
        walk.cameraYaw.toFixed(4),
        walk.cameraPitch.toFixed(4),
        walk.cameraDistance.toFixed(3),
        level,
        phase,
        innerWidth,
        innerHeight,
      ].join();
      if (lastChoices.size) positionPins();
      if (reduced.matches && walkFrame === lastFrame) {
        requestAnimationFrame(render);
        return;
      }
      const moving = !reduced.matches && walkFrame !== lastFrame;
      lastFrame = walkFrame;
      (mover === ride ? ride! : pedestrian).root.visible = walk.cameraDistance > 0.85;
      if (mover === walkController) pedestrian.update(walkController.state, reduced.matches);
      if (walk.landmark !== lastWalkLandmark) {
        lastWalkLandmark = walk.landmark;
        walkArea.textContent = walk.landmark;
      }
      const stepDist = Math.hypot(walk.x - lastRoamX, walk.z - lastRoamZ);
      lastRoamX = walk.x; lastRoamZ = walk.z;
      if (stepDist < 50 && (roamMetres += stepDist) >= [0.5, 25, 100, 500, 1000, 2000, 5000, 10000][nextMilestone]) {
        usage('r', 2, nextMilestone++, walkPad.forward || walkPad.right);
      }
      const walkPoseKey = [
        walk.x.toFixed(2),
        walk.y.toFixed(2),
        walk.z.toFixed(2),
        walk.heading.toFixed(2),
        walk.gaitPhase.toFixed(2),
      ].join();
      let strode = false;
      if (walkPoseKey !== lastWalkPoseKey) {
        lastWalkPoseKey = walkPoseKey;
        strode = true;
      }
      tide(level, seconds, phase);
      if (activeBuild) activeBuild.update(seconds, phase, reduced.matches);
      personal.update(seconds, phase, reduced.matches, level);
      camera.position.copy(walk.eye);
      renderedTarget.copy(walk.lookAt);
      camera.lookAt(walk.lookAt);
      camera.near = 0.24;
      camera.zoom = 'zoom' in walk ? walk.zoom : 1;
      if (camera.view?.enabled) camera.clearViewOffset();
      else camera.updateProjectionMatrix();
      previousEye.copy(camera.position);
      updateCamera(camera);
      village?.update(camera.position, level);
      road?.update(camera.position, seconds);
      island.update(walk.cameraDistance, phase, level);
      native?.detail();
      studio?.detail();
      draw(camera, {
        look: studio?.look,
        drawWater: native?.drawWater,
        offscreen: native?.offscreen,
        moving,
        seconds,
        level,
        phase,
        radius: walk.cameraDistance,
        person: walk,
        strode,
      });
      studio?.rendered();
      updateSpotPin();
      dismissLoading();
      requestAnimationFrame(render);
      return;
    }
    const { x, z, y, angle, tilt, r } = pose;
    const inVillage = Math.hypot(x - east, z - south) < 550 && r < 550;
    const spotKey = activeSpot
      ? [activeSpot.frame, activeSpot.frame === 'boat' ? activeSpot.boatId : '', activeSpot.x, activeSpot.y, activeSpot.z].join(':')
      : '';
    const buildKey = activeBuild
      ? `${activeBuild.storefront.key}:${activeBuild.build.title}:${activeBuild.visible ? 1 : 0}`
      : '';
    const frame = [
      t === 1,
      x,
      z,
      y,
      angle,
      tilt,
      r,
      level,
      phase,
      innerWidth,
      innerHeight,
      current,
      tracking,
      aircraftView,
      fuelView,
      shore?.name,
      selected?.name,
      sharedViewActive,
      sharedZoom,
      spotKey,
      buildKey,
    ].join();
    // Reply geometry lives only in the detailed scene. The wide island
    // can rest even when the open reply contains animated objects.
    const wideIsland = r >= 4200;
    const hasAnimatedBuild = !wideIsland && (personal.animated || Boolean(activeBuild?.visible && activeBuild.build.summary.animatedCount > 0));
    const moving = !reduced.matches && ((!waitingForVillage && t < 1) || now - lastControl < 160);
    const stationary = !moving && !hasAnimatedBuild;
    if (villageStatus.hidden === waitingForVillage) villageStatus.hidden = !waitingForVillage;
    // The wide mesh has no time-based animation. Tide, light and camera
    // changes are part of frame. Asset arrivals explicitly invalidate it.
    const staticIsland = wideIsland && !tracking && (!sharedViewActive || personal.visible);
    const staticView = aerial || staticIsland || native?.preparing || waitingForVillage;
    if ((reduced.matches || (staticView && stationary)) && !detour && frame === lastFrame) {
      requestAnimationFrame(render);
      return;
    }
    // A reduced-motion place change cuts directly to the destination.
    const sweep = lastFrame && (!reduced.matches || started === -Infinity);
    const boat = r < 4200 || tracking ? tide(level, seconds, phase) : undefined;
    let boatMoved = false;
    if (spotBoatTrack) {
      const tracked = movingBoats.get(spotBoatTrack.boatId);
      if (tracked) {
        tracked.updateWorldMatrix(true, false);
        const nowPos = tracked.getWorldPosition(new T.Vector3());
        const dx = nowPos.x - spotBoatTrack.lastPos.x;
        const dy = nowPos.y - spotBoatTrack.lastPos.y;
        const dz = nowPos.z - spotBoatTrack.lastPos.z;
        if (dx !== 0 || dy !== 0 || dz !== 0) {
          goal.x += dx;
          goal.y += dy;
          goal.z += dz;
          from.x += dx;
          from.y += dy;
          from.z += dz;
          pose.x += dx;
          pose.y += dy;
          pose.z += dz;
          spotBoatTrack.lastPos.copy(nowPos);
          boatMoved = true;
        }
      }
    }
    const cat = shore?.hash === 'hastings-george' ? georgeAt(seconds) : undefined;
    if (cat) {
      pose.x += (cat.x - goal.x) * t;
      pose.z += (cat.z - goal.z) * t;
      pose.y += (terrain.meshHeight(cat.x, cat.z) + 0.27 - goal.y) * t;
    }
    const reposition = !!cat || tracking || detour || boatMoved || lastFrame !== frame;
    lastFrame = frame;
    if (reposition) {
      camera.position.set(
        pose.x,
        pose.y + (inVillage || shore || selected?.key === 'place/harbour-house-hotel' || sharedViewActive ? 0 : level),
        pose.z,
      );
      const follow = tracking === 'otter' ? wildlife?.follow() : undefined;
      const group = tracking === 'otters' && wildlife
        ? groupFrame(wildlife.positions, angle, tilt, camera.aspect, camera.fov)
        : undefined;
      const target = tracking === 'boat' ? boat : follow ? wildlife?.positions[0] : group?.centre;
      if (target) {
        camera.position.lerp(new T.Vector3(
          target.x + (follow?.dx ?? 0),
          (group?.centre.y ?? pose.y) + level + (follow?.height ?? 0),
          target.z + (follow?.dz ?? 0),
        ), t);
        // Preserve the current centre for a smooth transition out of the tracking shot.
        pose.x = camera.position.x;
        pose.z = camera.position.z;
      }
      renderedTarget.copy(camera.position);
      detour = placeCamera(
        camera,
        follow ? {
          angle: angle + follow.angle * t,
          tilt,
          r: r + follow.pullback * t * Math.min(1, r / otterView.r),
        } : group ? {
          angle,
          tilt: T.MathUtils.lerp(tilt, group.pitch, t),
          r: r * T.MathUtils.lerp(1, group.radius / groupView.r, t),
        } : pose,
        island.ground,
        level,
        Math.hypot(pose.x,pose.z) < 1800 && pose.r < 3000 ? terrain.obstacles : undefined,
        sweep && previousEye.distanceTo(camera.position) < 3500 ? previousEye : undefined,
        t === 1 && shore && fixedDistance(shore) ? shore : undefined,
        !shore && !selected && !sharedViewActive && panorama.hidden && t === 1,
        follow ? 0.25 : 1.5,
      );
      previousEye.copy(camera.position);
      const destinationZoom = follow || group ? Math.min(1, camera.aspect * 0.91) : sharedViewActive
        ? sharedZoom
        : shore && stops === fulford && shore !== stops[0]
          ? lens(FULFORD_STOPS[stops.indexOf(shore)].fov, camera.aspect)
        : shore && isStorefront(shore)
          ? storefrontZoom(shore.min, shore.width, camera.aspect, camera.fov)
          : shore && fixedDistance(shore)
            ? Math.min(1, Math.max(0.115, (0.804 * camera.aspect * shore.min) / shore.width))
            : 1;
      // Leave room for the tail and the next step while following the walk.
      const zoom = cat ? Math.min(1.83 + 0.29 * cat.sit, 1.88 * camera.aspect) : destinationZoom;
      camera.near = Math.max(0.24, (r - 700) * 0.012);
      camera.zoom = T.MathUtils.lerp(fromZoom, zoom, t);
      camera.updateProjectionMatrix();
      if (r < 4200) updateCamera(camera);
    }
    if (r < 4200) {
      village?.update(camera.position, level);
      road?.update(camera.position, seconds);
      if (!pendingRoad && now - roadFailedAt > 30_000 && nearRoad(pose.x, pose.z, 400 + r * 0.3)) void requestRoad();
    }
    island.update(r, phase, level);
    if (!aerial && !preferGPU) {
      warmIslandAt ??= now + 1100;
      // On a fast connection prepare the wide mesh once the initial view
      // settles, before a gesture crosses the island boundary.
      if (!loadingIslandLight && (wideIsland ||
          (stationary && !visitingBoat && now >= warmIslandAt && !constrained(1)))) {
        loadingIslandLight = true;
        void import('./lighting/island-gl').then(({ lightIslandGL }) => {
          const warm = wideIsland || 'openingPass' in renderer ? undefined : { renderer, camera };
          islandLight = lightIslandGL(island, () => { lastFrame = ''; }, warm);
        }).catch(error => console.warn('Island lighting unavailable', error));
      }
      if (islandLight) islandLight.value = phase;
    }
    if (activeBuild) activeBuild.update(seconds, phase, reduced.matches);
    personal.update(seconds, phase, reduced.matches, level);
    // While tracking, a cached mirror trails the hull even after the camera transition.
    const following = !reduced.matches && !studio?.paused && (!!tracking || boatMoved);
    const southern = nearFulford(camera.position);
    // Once a trip ends, dragging must keep the full harbour on screen.
    const arriving = from.r >= 4200 && (current === 'fulford' || current === 'harbour') &&
      !aerial && (t < 1 || waitingForVillage || !!native?.pending(southern));
    const preview = arriving && (southern || approach && !besideRoad()) ? () => drawApproach(southern, level) : undefined;
    if (wideIsland) {
      studio?.wide();
      if (!native?.drawIsland(camera, phase)) renderer.render(island.wide, camera);
    } else if (preview && (waitingForVillage || (moving && (!native || native.pending(southern))))) {
      preview();
    } else {
      native?.detail();
      studio?.detail();
      draw(camera, {
        look: studio?.look,
        drawWater: native?.drawWater,
        offscreen: native?.offscreen,
        moving,
        boatTarget: visitingBoat && !panorama.hidden && !adjustedOverview ? { ...goal, tracking: tracking === 'boat' } : undefined,
        preview: native?.pending(southern) ? preview : undefined,
        refreshReflection: following,
        trackLaunch: tracking === 'boat' && t === 1 && r < 55,
        seconds,
        level,
        phase,
        radius: r,
        closeDock: !!fuelView && r < 75,
        shore: inVillage ? pose : shore && r < (stops !== shoreStops ? 550 : 245) ? shore : undefined,
        followStop: inVillage || stops !== shoreStops,
        shadowCenter: inVillage || (shore === stops[0] && adjustedOverview) || sharedViewActive ? pose : undefined,
      });
    }
    studio?.rendered();
    if (reposition) positionPins();
    if (activeSpot) updateSpotPin();
    dismissLoading();
    requestAnimationFrame(render);
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('studio')) {
    const { openStudio } = await import('./studio/panel');
    studio = openStudio(targetPhase, island, canvas, refreshMap, (look) => {
      phase = targetPhase = look.phase;
      const label = ['Day', 'Sunset', 'Night'][targetPhase];
      if (lightingControl.value !== label) lightingControl.value = label;
      refreshMap();
    });
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('capture')) {
    const { captureTools } = await import('./overview/capture');
    // Leave the renderer to the capture once the first frame has settled.
    Object.assign(window, { capture: captureTools(await fullRenderer(), () => ({ scene, tide, updateCamera, draw }), -2.65 + 55 * 0.032) });
    return;
  }
  if (!aerial) void upgrade();
  if (aerial) {
    requestAnimationFrame(now => {
      try {
        render(now);
      } catch (error) {
        if (!('openingPass' in renderer)) return unavailable(error);
        console.warn('Retrying the opening view with Three.js', error);
        void fullRenderer().then(() => requestAnimationFrame(render)).catch(unavailable);
      }
    });
  } else {
    // Paint the lighting stage before the first draw can dismiss the overlay.
    requestAnimationFrame(() => requestAnimationFrame(render));
  }
}
function unavailable(error: unknown) {
  console.error(error);
  loading.textContent = '3D view unavailable.';
  const retry = document.createElement('button');
  retry.id = 'retry-detail';
  retry.textContent = 'Retry map';
  retry.onclick = () => location.reload();
  loading.append(retry);
  if (!navigator.onLine) window.addEventListener('online', () => location.reload(), { once: true });
}
start().catch(unavailable);
