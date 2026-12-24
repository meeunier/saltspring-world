import { fishingBoat } from './boats/fishing-boat';
import { graceFloats, graceRamps, trawlerPose } from './boats/grace-point';
import { expedition } from './boats/expedition';
import { boatDetail } from './boats/detail';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import silhouettes from './boats/silhouettes.glb?inline';
import { marinaFloats } from './boats/salt-spring';
import { sloop } from './boats/sloop';
import { motorYacht } from './boats/motor-yacht';
import {
  fingerSegments,
  gangesFingers,
  gangesJetties,
  governmentExtraFloats,
  governmentPierJetty,
  townJetties,
  wharfServiceFloats,
} from './boats/harbour-floats';
import { cruiser } from './boats/cruiser';
import { rescueLaunch } from './boats/rescue-launch';
import { pilothouse } from './boats/pilothouse';
import { ketch } from './boats/ketch';
import { docked } from './boats/berths';
import { buildDinghyDock } from './dinghies';
import { fuelDock, fuelPoint } from './fuel';
import { boardwalkFrame } from './waterfront/boardwalk';
import { wharfhead } from './waterfront/wharf';
import { hinge, landing, wharfPoint } from './waterfront/wharf-layout';
import { floatplanes } from './otters';
import { mooringBalls } from './moorings';
import { field } from './boats/field';
import { tackle } from './boats/tackle';
import fleetOverview from '@boat-catalog/map-fleet/models/silhouettes.glb?inline';
import { fleetDetail, loadModels, type Placement } from './boats/fleet';
import { taxiwayBuoys } from './taxiway';
import { inPassage, passage } from './passage';
import * as T from 'three';
import { Model, random, type Point } from './model';
import {
  buildSaltSpringFloats,
  buildSaltSpringGangway,
  createMarinaMaterials,
  marinaTextureLoader,
} from './marina/surfaces';
import { marinaFittings } from './marina/fittings';
import { dockFittings, hingeAt, rampSpan } from './marina/sites';

const white = '#faf8eb';
export const featuredBoats = [ketch, pilothouse, motorYacht, expedition, sloop, cruiser, rescueLaunch];

// The overview bake passes its own simple outline of Salt Spring Marina.
export function buildDocks(scene: T.Object3D, detailed = false, outline?: (fixed: Model, floats: Model) => void) {
  const floats = new T.Group(),
    fixed = new Model(),
    m = new Model(),
    far = new Model();
  const materials = detailed ? createMarinaMaterials() : undefined;
  floats.name = 'floating docks';
  floats.userData.tideAnchored = true;
  scene.add(floats);
  function dock(model: Model, a: Point, b: Point, width = 2.5) {
    model.beam(a, b, 0.22, width, 0.65, '#51595a');
    model.beam(a, b, 0.6, width + 0.08, 0.21, '#bdab92');
  }
  if (materials) buildSaltSpringFloats(floats, scene, marinaFloats, materials);
  // The lamps stay in the bulbs mesh directly under floats so light.ts finds them.
  for (const { x, z, yaw } of dockFittings(marinaFloats).pedestals)
    m.light(x + Math.cos(yaw) * 0.127, 1.29, z - Math.sin(yaw) * 0.127, 0.012, 0.07, 0.08, '#ffda8b', yaw);
  // Keep the upper ends fixed and let the gangways follow their floating landings.
  function gangway(x: number, y: number, z: number, dx: number, dz: number, steel = false) {
    const hinge = new T.Group(),
      ramp = new Model();
    const length = Math.hypot(dx, dz);
    ramp.box(0, 0, length / 2, 2.45, 0.37, length, steel ? '#944e3a' : '#b7b4a8');
    if (steel) {
      const n = Math.ceil(length / 1.3), run = length / n;
      for (const side of [-1, 1])
        for (let i = 0; i < n; i++)
          ramp.box(side * 1.18, 0.68, (i + 0.5) * run, 0.1, 0.1, Math.hypot(run, 1),
            '#889092', 0, (i % 2 ? 1 : -1) * Math.atan2(1, run));
    }
    for (const side of [-1, 1]) {
      ramp.box(side * 1.18, 1.2, length / 2, 0.11, 0.12, length, white);
      for (let i = 0; i < length; i += 2) ramp.post(side * 1.18, 0.62, i, 0.08, 1.24, white);
    }
    ramp.bake(hinge);
    hinge.position.set(x, y, z);
    hinge.rotation.order = 'YXZ';
    hinge.rotation.y = Math.atan2(dx, dz);
    scene.add(hinge);
    return (level: number) => {
      hinge.rotation.x = Math.atan2(y - level - 0.63, length);
      hinge.scale.z = 1 / Math.cos(hinge.rotation.x);
    };
  }
  outline?.(fixed, m);
  const northRamp = materials ? buildSaltSpringGangway(scene, materials) : gangway(...hingeAt, ...rampSpan);
  const aircraftRamp = gangway(hinge[0], 3.93, hinge[1], landing[0] - hinge[0], landing[1] - hinge[1], true);
  function jetty(points: readonly Point[], width = 2.7) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      dock(far, a, b, width);
      const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 16);
      for (let j = 0; j < count; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / count,
          z = a[1] + ((b[1] - a[1]) * j) / count;
        fixed.post(x, -1, z, 0.52, 7, '#514e46');
        fixed.post(x, 2.55, z, 0.58, 0.16, '#eee9d9');
      }
    }
  }
  // Ganges Marina has a long outer float, three parallel piers and an angled link.
  const fuelStation = fuelDock(floats, fixed);
  const [landingX, landingZ] = fuelPoint(-21, -3.4);
  const fuelRamp = gangway(-52, 4.1, 288, landingX + 52, landingZ - 288);
  jetty([[-30, 307], fuelPoint(-42, 0)]);
  for (const [points, width] of gangesJetties) jetty(points, width);
  for (const spec of gangesFingers)
    for (const [a, b, width] of fingerSegments(spec)) dock(far, a, b, width);
  // Park landing and ramp slope down to the inshore face of the T.
  fixed.box(20.25, 3.65, 393.28, 3.3, 0.43, 5.2, '#9f8e76', -0.65);
  for (const side of [-1, 1]) {
    const x = 21.75 + 1.47 * side * 0.796,
      z = 391.3 + 1.47 * side * 0.605;
    fixed.post(x, 1.4, z, 0.32, 6.15, '#53473d');
    fixed.post(x, 4.51, z, 0.33, 0.09, white);
    const u = 32.5 + 7.75 * side * 0.796,
      v = 377.2 + 7.75 * side * 0.605;
    fixed.post(u, -1.7, v, 0.35, 8.4, '#51463e');
    fixed.post(u, 2.53, v, 0.37, 0.15, white);
  }
  const dinghyRamp = gangway(21.75, 3.69, 391.3, 10.75, -14.1);
  const placements: Placement[] = [...docked, ...buildDinghyDock(floats)];
  // Public floats at Rainbow Road and the smaller basin north of the seaplane pier.
  for (const [points, width] of townJetties) jetty(points, width);
  boardwalkFrame(fixed);
  wharfhead(fixed);
  // The L-shaped service float wraps around the west end below the asphalt.
  for (const [a, b, width] of wharfServiceFloats) dock(far, a, b, width);
  for (const z of [0, 14]) {
    const [x, v] = wharfPoint(-4.75, z);
    fixed.post(x, -1.4, v, 0.39, 8.4, '#493b31');
    fixed.post(x, 2.83, v, 0.41, 0.12, white);
  }
  far.beam(wharfPoint(-4.5, -1.3), wharfPoint(-4.5, 16.35), 0.77, 0.16, 0.16, '#e7b447');
  far.beam(wharfPoint(-15, 20.1), wharfPoint(10, 20.1), 0.73, 0.19, 0.18, '#87725a');
  dock(far, ...governmentExtraFloats[0]);
  jetty(...governmentPierJetty);
  // The two aircraft fingers have low rub rails instead of piles under the wings.
  const aircraft = floatplanes(floats);
  // Short reserved finger beside the landing, then the four aircraft fingers.
  dock(far, ...governmentExtraFloats[1]);
  far.beam([165.75, 405.3], [158.05, 400.7], 0.76, 0.15, 0.15, '#e7b447');
  for (const [a, b, width] of governmentExtraFloats.slice(2)) dock(far, a, b, width);
  for (const { a, b, width } of graceFloats) jetty([a, b], width);
  const trawler = fishingBoat();
  trawler.position.set(trawlerPose.position[0], 0, trawlerPose.position[1]);
  trawler.rotation.y = trawlerPose.yaw;
  floats.add(trawler);
  const basinRamps = graceRamps.map(({ shore: [x, y, z], landing: [u, v] }) =>
    gangway(x, y, z, u - x, v - z, true));
  // Advance past the former boat draws so the breakwater and island stay
  // unchanged: 172 occupancy rolls, 144 occupied slips (5 draws), 19 outer
  // boats (2 colours each) and 9 sail/power rolls at the town floats.
  for (let i = 0; i < 172 + 144 * 5 + 19 * 2 + 9; i++) random();
  for (let i = 0; i < 415; i++) {
    const t = random(),
      size = 2 + random() * 4;
    fixed.rock(
      257 - 25 * t + random() * 11 - 5,
      0.44 + random() * 0.72,
      594 + 166 * t,
      size,
      size * 0.65,
      size,
      '#8b8981',
      i,
      i * 0.4,
    );
  }
  for (const [x, z, u, v] of [
    [-149, -8, -104, 15],
    [198, -32, 174, 4],
    [278, 37, 236, 65],
    [304, 46, 271, 93],
    [337, 61, 297, 113],
    [442, 80, 414, 119],
  ]) {
    jetty(
      [
        [x, z],
        [u, v],
        [u - 9, v - 6],
      ],
      1.6,
    );
  }
  const occupied = field.filter(site => !inPassage(site.x, site.z));
  for (const site of occupied) {
    placements.push(site);
    tackle(far, site);
  }
  // Two former paint draws per mooring and for the moving launch.
  for (let i = 0; i < (occupied.length + 1) * 2; i++) random();
  const ball = new T.SphereGeometry(0.5, 10, 8);
  for (const [x, z] of mooringBalls) {
    far.add(ball, x, 0.13, z, 0.64, 0.62, 0.64, white);
    far.post(x, 0.41, z, 0.18, 0.12, '#415361');
  }
  const updateBuoys = taxiwayBuoys(floats);
  const launch = new T.Group();
  const move = passage(floats, launch);
  const movingBoats = new Map<string, T.Object3D>([['grand-banks-42', launch.parent!]]);
  fixed.bake(scene);
  m.bake(floats);
  far.bake(floats);
  function tide(level: number, seconds: number, phase: number, sample?: Parameters<typeof move>[2]) {
    floats.position.y = level;
    northRamp(level);
    fuelRamp(level);
    aircraftRamp(level);
    dinghyRamp(level);
    for (const ramp of basinRamps) ramp(level);
    materials?.setLightPhase(phase);
    return move(seconds, phase, sample);
  }
  return { tide, updateBuoys, fuelStation, aircraft, floats, placements, launch, movingBoats, materials };
}

export async function marina(
  scene: T.Object3D,
  refresh: () => void,
  prepare: (model: T.Object3D) => Promise<unknown>,
) {
  const { tide, updateBuoys, fuelStation, aircraft, floats, placements, launch, movingBoats, materials } =
    buildDocks(scene, true);
  // Finish seeded placements before yielding to terrain generation.
  // An optional compressed fleet uses the same fictional positions as the bundled models.
  const files = import.meta.glob<string>('./boats/pair.local/{ketch,pilothouse}{,.mid}.glb', {
    eager: true,
    import: 'default',
    query: '?url',
  });
  const [silhouettesURL] = Object.values(
    import.meta.glob<string>('./boats/pair.local/silhouettes.glb', {
      eager: true,
      import: 'default',
      query: '?inline',
    }),
  );
  const file = (name: string) => files['./boats/pair.local/' + name + '.glb'];
  const [overview, shapes, pair] = await Promise.all([
    new GLTFLoader().loadAsync(silhouettes),
    loadModels(fleetOverview),
    silhouettesURL ? loadModels(silhouettesURL).catch(() => undefined) : undefined,
    aircraft,
  ]);
  const updateTextures = marinaTextureLoader(materials!, refresh);
  const updateFittings = marinaFittings(scene, floats, materials!, refresh);
  const updateSurfaces = (eye: T.Vector3) => {
    updateTextures(eye);
    void updateFittings(eye);
  };
  const designs = featuredBoats.map((boat) => {
    if (!pair || (boat !== ketch && boat !== pilothouse)) return boat;
    const key = boat.name.toLowerCase();
    const shape = pair.get(key);
    const mid = file(key + '.mid'), full = file(key);
    if (!shape || !mid || !full) return boat;
    return { ...boat, mid, full, packed: { key, overview: shape } };
  });
  const updateBoats = boatDetail(floats, refresh, overview.scene, designs, prepare);
  const updateFleet = fleetDetail(floats, placements, launch, shapes);
  return { floats, tide, updateBuoys, updateSurfaces, fuelStation, updateBoats, updateFleet, movingBoats };
}
