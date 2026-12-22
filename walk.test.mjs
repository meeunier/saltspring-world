import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { deck, wharfPoint } from './waterfront/wharf-layout.ts';
import { elevation } from './elevation.ts';
import { insideFront } from './downtown/layout.ts';
import { Obstacles } from './obstacles.ts';
import { decodeGrid } from './terrain/grid.ts';
import {
  WALK_BOUNDS,
  WALK_SPAWN,
  isDryWalkGround,
  resolveWalkStep,
  walkLandmark,
} from './walk/bounds.ts';
import { WalkController } from './walk/controller.ts';
import { computeGaitPose, createPedestrian } from './walk/pedestrian.ts';
import { bindWalkPad, joystickVector } from './walk/touch.ts';

const { axis, heights } = decodeGrid(readFileSync(new URL('./terrain.bin', import.meta.url)).buffer);
const meshHeight = elevation(axis, heights, 'mesh');

function instance(geometry, x, y, z, yaw = 0) {
  const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), 1);
  const matrix = new T.Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new T.Matrix4().makeRotationY(yaw));
  mesh.setMatrixAt(0, matrix);
  return mesh;
}

test('the downtown Ganges walk spawn sits on dry Purvis Lane and respects village bounds and shoreline', () => {
  assert.ok(WALK_SPAWN.x > WALK_BOUNDS.minX && WALK_SPAWN.x < WALK_BOUNDS.maxX);
  assert.ok(WALK_SPAWN.z > WALK_BOUNDS.minZ && WALK_SPAWN.z < WALK_BOUNDS.maxZ);
  assert.equal(insideFront(WALK_SPAWN.x, WALK_SPAWN.z, 1), false);
  assert.ok(isDryWalkGround(WALK_SPAWN.x, WALK_SPAWN.z, meshHeight, 0.55));
  assert.ok(meshHeight(WALK_SPAWN.x, WALK_SPAWN.z) > 4);
  assert.equal(walkLandmark(WALK_SPAWN.x, WALK_SPAWN.z), 'Purvis Lane');

  // Outer rectangle bounds keep free walking inside downtown Ganges.
  const farWest = resolveWalkStep(WALK_SPAWN.x, WALK_SPAWN.z, -500, WALK_SPAWN.z, meshHeight, 0.55);
  assert.equal(farWest.x, WALK_BOUNDS.minX);
  assert.equal(farWest.blocked, true);

  // Walking north-east toward Ganges Harbour stops on dry land above high tide.
  let x = 75,
    z = 445;
  for (let i = 0; i < 60; i++) {
    const next = resolveWalkStep(x, z, x + 0.6, z - 0.6, meshHeight, 0.55);
    x = next.x;
    z = next.z;
    assert.ok(isDryWalkGround(x, z, meshHeight, 0.55), `step ${i} stayed on dry village ground`);
  }
});

test('walkers stay on the government wharf approach and stop at the dry-ground limit', () => {
  for (const lane of [36, 41, 46]) {
    const start = wharfPoint(lane, 50);
    const end = wharfPoint(lane, 42);
    assert.ok(meshHeight(...end) < deck - 0.5);
    const step = resolveWalkStep(...start, ...end, meshHeight, 0.55);
    assert.equal(step.blocked, false);
    assert.equal(step.y, deck);
    const limit = resolveWalkStep(...end, ...wharfPoint(lane, 36), meshHeight, 0.55);
    assert.ok(limit.blocked && isDryWalkGround(limit.x, limit.z, meshHeight, 0.55));
  }
  const bank = wharfPoint(32, 43);
  assert.equal(resolveWalkStep(...bank, ...bank, meshHeight, 0.55).y, meshHeight(...bank));
});

test('pedestrian collision slides around walls, parked cars and trunks while walking under awnings and onto sidewalks', () => {
  const obstacles = new Obstacles();
  // Building wall centred at (55, 453.6), 4m wide, 6m tall
  obstacles.collect(instance(new T.BoxGeometry(4, 6, 4), 55, 7, 453.6));
  // Overhead canopy spanning (49..53, 453.6) at y = 6.9..7.2 (2.8m above 4.1m ground)
  obstacles.collect(instance(new T.BoxGeometry(4, 0.25, 4), 51, 7.05, 453.6));
  // Raised storefront sidewalk at (48..52, 453.6) with top at 4.22m (+0.12m above 4.1m ground)
  obstacles.collect(instance(new T.BoxGeometry(4, 0.6, 4), 50, 3.92, 453.6));
  // Street tree with 3.5m canopy radius centred at (48, 460)
  const tree = instance(new T.ConeGeometry(3.5, 11, 8), 48, 9.6, 460);
  tree.userData.tree = true;
  obstacles.collect(tree);
  // OSM roof triangle at (60..66, 460..466)
  obstacles.roof([60, 460], [66, 460], [60, 466], 10);

  const flat = () => 4.1;

  // Walks onto raised sidewalk and under overhead canopy without getting blocked.
  const underAwning = resolveWalkStep(48, 453.6, 51, 453.6, flat, -0.89, obstacles);
  assert.equal(underAwning.blocked, false);
  assert.ok(Math.abs(underAwning.x - 51) < 1e-6);
  assert.ok(Math.abs(underAwning.y - 4.22) < 1e-6);

  // Blocked by solid building wall and kept clear by pedestrian radius.
  const intoWall = resolveWalkStep(51.5, 453.6, 54.5, 453.6, flat, -0.89, obstacles);
  assert.equal(intoWall.blocked, true);
  assert.ok(intoWall.x <= 53 - 0.41, `expected clear of wall face at x=53, got ${intoWall.x}`);

  // Walks freely under outer tree canopy, collides only with the trunk.
  const underCanopy = resolveWalkStep(48, 457.2, 48, 458.2, flat, -0.89, obstacles);
  assert.equal(underCanopy.blocked, false);
  const intoTrunk = resolveWalkStep(48, 458.5, 48, 460, flat, -0.89, obstacles);
  assert.equal(intoTrunk.blocked, true);
  assert.ok(Math.hypot(intoTrunk.x - 48, intoTrunk.z - 460) >= 0.85);

  // Blocked by OSM roof footprint.
  const intoRoof = resolveWalkStep(61, 458.8, 61, 461, flat, -0.89, obstacles);
  assert.equal(intoRoof.blocked, true);
  assert.ok(intoRoof.z <= 460 - 0.41);
});

test('the painted 3D pedestrian has human scale, grounded boots and biomechanically valid walking gait', () => {
  const walker = createPedestrian();
  walker.root.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(walker.root);
  const height = bounds.max.y - bounds.min.y;
  assert.ok(height > 1.65 && height < 1.82, `expected human height, got ${height.toFixed(2)} m`);
  assert.ok(bounds.min.y >= -0.02 && bounds.min.y <= 0.03, `expected grounded boots, got min.y=${bounds.min.y}`);

  let meshes = 0;
  walker.root.traverse((obj) => {
    if (obj instanceof T.Mesh) meshes++;
  });
  assert.ok(meshes >= 25, 'expected sculpted multi-part pedestrian geometry');

  let minPelvisY = Infinity,
    maxPelvisY = -Infinity;
  for (let i = 0; i < 32; i++) {
    const phase = (i / 32) * Math.PI * 2;
    const pose = computeGaitPose(phase, 1, 0, 0, false);
    assert.ok(pose.left.kneeX >= 0 && pose.right.kneeX >= 0, 'knees must only flex backward');
    assert.ok(pose.left.elbowX <= 0 && pose.right.elbowX <= 0, 'elbows must only flex forward');
    minPelvisY = Math.min(minPelvisY, pose.pelvisY);
    maxPelvisY = Math.max(maxPelvisY, pose.pelvisY);
  }
  assert.ok(maxPelvisY - minPelvisY > 0.04, 'walking gait includes natural vertical stride bounce');

  // At heel strike (phase = PI/2), left leg is forward (hipX < 0) and right arm swings forward (shoulderX < 0).
  const strike = computeGaitPose(Math.PI / 2, 1, 0, 0, false);
  assert.ok(strike.left.hipX < -0.3 && strike.right.hipX > 0.3);
  assert.ok(strike.right.shoulderX < -0.25 && strike.left.shoulderX > 0.25);

  // Idle pose relaxes legs to neutral.
  const idle = computeGaitPose(0.9, 0, 0, 0, true);
  assert.equal(idle.left.hipX, 0);
  assert.equal(idle.right.hipX, 0);
});

test('the walk controller moves camera-relative, advances gait without skating', () => {
  const obstacles = new Obstacles();
  const controller = new WalkController(meshHeight, obstacles);
  const startX = controller.state.x;
  const startZ = controller.state.z;
  const yaw = controller.state.cameraYaw;

  // Walk forward for 1 second.
  for (let i = 0; i < 30; i++) {
    controller.update(1 / 30, { forward: 1, right: 0 }, meshHeight, -0.89, obstacles, false);
  }
  const dx = controller.state.x - startX;
  const dz = controller.state.z - startZ;
  const forwardDot = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  assert.ok(forwardDot > 2.2, `expected forward progress along camera yaw, got ${forwardDot.toFixed(2)} m`);
  assert.ok(controller.state.gaitPhase > 0, 'gait phase advances as pedestrian walks');

  // Strafe right moves perpendicular to camera yaw: (-cos(yaw), sin(yaw)).
  const preRightX = controller.state.x;
  const preRightZ = controller.state.z;
  const yawNow = controller.state.cameraYaw;
  for (let i = 0; i < 20; i++) {
    controller.update(1 / 30, { forward: 0, right: 1 }, meshHeight, -0.89, obstacles, false);
  }
  const rdx = controller.state.x - preRightX;
  const rdz = controller.state.z - preRightZ;
  const rightDot = rdx * -Math.cos(yawNow) + rdz * Math.sin(yawNow);
  assert.ok(rightDot > 1.0, `expected rightward strafe, got ${rightDot.toFixed(2)} m`);

  // Drag look rotates yaw and clamps pitch safely; zoom clamps distance.
  controller.look(0, -10000);
  assert.ok(controller.state.cameraPitch >= 0.04);
  controller.look(0, 10000);
  assert.ok(controller.state.cameraPitch <= 0.92);
  controller.zoom(0.01);
  assert.ok(controller.state.targetDistance >= 2.8);
  controller.zoom(100);
  assert.ok(controller.state.targetDistance <= 11.5);

});

test('the camera stays on the near side of a wall', () => {
  const obstacles = new Obstacles();
  const controller = new WalkController(meshHeight, obstacles);
  const backX = controller.state.x - Math.sin(controller.state.cameraYaw) * 2.4;
  const backZ = controller.state.z - Math.cos(controller.state.cameraYaw) * 2.4;
  obstacles.collect(instance(new T.BoxGeometry(2, 6, 2), backX, 7, backZ));
  controller.update(1 / 30, { forward: 0, right: 0 }, meshHeight, -0.89, obstacles, false);
  assert.ok(
    controller.state.cameraDistance < 1.4,
    `expected camera to pull forward in front of wall, got distance ${controller.state.cameraDistance.toFixed(2)} m`,
  );
  assert.ok(controller.state.eye.y >= meshHeight(controller.state.eye.x, controller.state.eye.z) + 0.6);
});

test('touch joystick respects deadzone, cardinal directions and unit clamping, and walk UI controls exist', () => {
  assert.deepEqual(joystickVector(0, 0), { forward: 0, right: 0, offsetX: 0, offsetY: 0 });
  const tiny = joystickVector(2, -2, 38, 0.12);
  assert.equal(tiny.forward, 0);
  assert.equal(tiny.right, 0);

  const up = joystickVector(0, -38, 38, 0.12);
  assert.ok(Math.abs(up.forward - 1) < 1e-6 && Math.abs(up.right) < 1e-6);

  const right = joystickVector(38, 0, 38, 0.12);
  assert.ok(Math.abs(right.right - 1) < 1e-6 && Math.abs(right.forward) < 1e-6);

  const farDiag = joystickVector(120, -120, 38, 0.12);
  assert.ok(Math.hypot(farDiag.forward, farDiag.right) <= 1.000001);
  assert.ok(Math.hypot(farDiag.offsetX, farDiag.offsetY) <= 38.0001);

  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="open-directory"/);
  const tour = readFileSync(new URL('./tour.ts', import.meta.url), 'utf8');
  assert.match(tour, /label: 'Walk downtown Ganges',.*open: enterWalk/);
  assert.match(html, /id="leave-walk"/);
  assert.match(html, /id="walk-pad"/);
});

test('holding a diagonal walks straight without rotating the camera', () => {
  const controller = new WalkController(meshHeight);
  const yaw = controller.state.cameraYaw;
  for (let i = 0; i < 120; i++) {
    controller.update(1 / 30, { forward: 1, right: 1 }, meshHeight, -0.89);
  }
  assert.equal(controller.state.cameraYaw, yaw);
});

test('the stick starts under the thumb and goes back when it lifts', () => {
  const listeners = {};
  const ring = { offsetWidth: 112, style: {} };
  const puck = { parentElement: ring, style: {} };
  const pad = {
    addEventListener: (type, listener) => { listeners[type] = listener; },
    getBoundingClientRect: () => ({ left: 0, top: 300 }),
    classList: { add() {}, remove() {} },
  };
  const stick = bindWalkPad(pad, puck);
  const at = (clientX, clientY) => ({ button: 0, pointerId: 1, clientX, clientY, preventDefault() {}, stopPropagation() {} });
  listeners.pointerdown(at(90, 520));
  assert.deepEqual([ring.style.left, ring.style.top], ['90px', '220px']);
  assert.deepEqual([stick.forward, stick.right], [0, 0]);
  listeners.pointermove(at(90, 440));
  assert.ok(Math.abs(stick.forward - 1) < 1e-6);
  listeners.pointerup(at(90, 440));
  assert.deepEqual([ring.style.left, ring.style.top, stick.forward], ['', '', 0]);
});
