import * as T from 'three';
import type { Obstacles } from '../obstacles.ts';
import {
  PEDESTRIAN_RADIUS,
  WALK_BOUNDS,
  WALK_SPAWN,
  resolveWalkStep,
  walkGroundHeight,
  walkLandmark,
  type WalkBounds,
} from './bounds.ts';

export type WalkInput = {
  forward: number;
  right: number;
  turn?: number;
  sprint?: boolean;
};

export type WalkState = {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  strideBlend: number;
  gaitPhase: number;
  turnRate: number;
  idleTime: number;
  blocked: boolean;
  landmark: string;
  cameraYaw: number;
  cameraPitch: number;
  cameraDistance: number;
  targetDistance: number;
  eye: T.Vector3;
  lookAt: T.Vector3;
};

const WALK_SPEED = 2.85;
const BRISK_SPEED = 4.55;
const STRIDE_LENGTH = 1.48;
const DEFAULT_PITCH = 0.16;
const DEFAULT_DISTANCE = 5.2;
const MIN_DISTANCE = 2.8;
const MAX_DISTANCE = 11.5;
const MIN_PITCH = 0.04;
const MAX_PITCH = 0.92;
const TARGET_HEIGHT = 1.48;

function wrapAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function damp(current: number, target: number, lambda: number, dt: number) {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function dampAngle(current: number, target: number, lambda: number, dt: number) {
  if (dt <= 0) return current;
  return wrapAngle(current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt)));
}

export class WalkController {
  readonly state: WalkState;
  private vx = 0;
  private vz = 0;
  private followX: number;
  private followY: number;
  private followZ: number;
  private bounds: WalkBounds;

  constructor(
    meshHeight: (x: number, z: number) => number,
    obstacles?: Obstacles,
    bounds: WalkBounds = WALK_BOUNDS,
  ) {
    this.bounds = bounds;
    const y = walkGroundHeight(WALK_SPAWN.x, WALK_SPAWN.z, meshHeight, obstacles);
    this.followX = WALK_SPAWN.x;
    this.followY = y + TARGET_HEIGHT;
    this.followZ = WALK_SPAWN.z;
    this.state = {
      x: WALK_SPAWN.x,
      y,
      z: WALK_SPAWN.z,
      heading: WALK_SPAWN.heading,
      speed: 0,
      strideBlend: 0,
      gaitPhase: 0,
      turnRate: 0,
      idleTime: 0,
      blocked: false,
      landmark: walkLandmark(WALK_SPAWN.x, WALK_SPAWN.z),
      cameraYaw: WALK_SPAWN.heading,
      cameraPitch: DEFAULT_PITCH,
      cameraDistance: DEFAULT_DISTANCE,
      targetDistance: DEFAULT_DISTANCE,
      eye: new T.Vector3(),
      lookAt: new T.Vector3(),
    };
    this.syncCamera(0, meshHeight, -0.89, obstacles, true);
  }

  look(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    this.state.cameraYaw = wrapAngle(this.state.cameraYaw - dx * 0.0055);
    this.state.cameraPitch = T.MathUtils.clamp(
      this.state.cameraPitch + dy * 0.0046,
      MIN_PITCH,
      MAX_PITCH,
    );
  }

  zoom(scale: number) {
    if (!Number.isFinite(scale) || scale <= 0) return;
    this.state.targetDistance = T.MathUtils.clamp(
      this.state.targetDistance * scale,
      MIN_DISTANCE,
      MAX_DISTANCE,
    );
  }

  update(
    rawDt: number,
    input: WalkInput,
    meshHeight: (x: number, z: number) => number,
    tide: number,
    obstacles?: Obstacles,
    reducedMotion = false,
  ) {
    const dt = Math.min(0.1, Math.max(0, rawDt));
    const s = this.state;

    if (input.turn) {
      s.cameraYaw = wrapAngle(s.cameraYaw - input.turn * 1.85 * dt);
    }

    const fwdIn = T.MathUtils.clamp(input.forward, -1, 1);
    const rightIn = T.MathUtils.clamp(input.right, -1, 1);
    const mag = Math.min(1, Math.hypot(fwdIn, rightIn));
    const maxSpeed = input.sprint ? BRISK_SPEED : WALK_SPEED;

    let desiredVx = 0,
      desiredVz = 0;
    if (mag > 0.01) {
      const norm = mag / Math.hypot(fwdIn, rightIn);
      const nf = fwdIn * norm;
      const nr = rightIn * norm;
      const fwdX = Math.sin(s.cameraYaw);
      const fwdZ = Math.cos(s.cameraYaw);
      const rightX = -Math.cos(s.cameraYaw);
      const rightZ = Math.sin(s.cameraYaw);
      desiredVx = (fwdX * nf + rightX * nr) * maxSpeed;
      desiredVz = (fwdZ * nf + rightZ * nr) * maxSpeed;
    }

    const accelRate = mag > 0.01 ? 11 : 13;
    this.vx = damp(this.vx, desiredVx, accelRate, dt);
    this.vz = damp(this.vz, desiredVz, accelRate, dt);
    if (Math.hypot(this.vx, this.vz) < 0.02 && mag <= 0.01) {
      this.vx = 0;
      this.vz = 0;
    }

    const prevX = s.x;
    const prevZ = s.z;
    const step = resolveWalkStep(
      prevX,
      prevZ,
      prevX + this.vx * dt,
      prevZ + this.vz * dt,
      meshHeight,
      tide,
      obstacles,
      PEDESTRIAN_RADIUS,
      this.bounds,
    );
    s.x = step.x;
    s.z = step.z;
    s.y = dt > 0 && !reducedMotion ? damp(s.y, step.y, 18, dt) : step.y;
    s.blocked = step.blocked;
    s.landmark = walkLandmark(s.x, s.z);

    const movedX = s.x - prevX;
    const movedZ = s.z - prevZ;
    const movedDist = Math.hypot(movedX, movedZ);
    const actualSpeed = dt > 1e-5 ? movedDist / dt : 0;
    s.speed = damp(s.speed, actualSpeed, 14, dt);

    const prevHeading = s.heading;
    if (movedDist > 1e-4) {
      const moveHeading = Math.atan2(movedX, movedZ);
      s.heading = reducedMotion ? moveHeading : dampAngle(s.heading, moveHeading, 11.5, dt);
    } else if (mag > 0.15) {
      const aimHeading = Math.atan2(desiredVx, desiredVz);
      s.heading = reducedMotion ? aimHeading : dampAngle(s.heading, aimHeading, 8, dt);
    }
    const rawTurnRate = dt > 1e-5 ? wrapAngle(s.heading - prevHeading) / dt : 0;
    s.turnRate = damp(s.turnRate, T.MathUtils.clamp(rawTurnRate, -4, 4), 10, dt);

    // Advance gait phase strictly from horizontal distance covered so boots do not skate.
    if (movedDist > 1e-5) {
      s.gaitPhase = (s.gaitPhase + (movedDist / STRIDE_LENGTH) * Math.PI * 2) % (Math.PI * 2);
    }
    const targetBlend = T.MathUtils.clamp(s.speed / WALK_SPEED, 0, 1.35);
    s.strideBlend = damp(s.strideBlend, targetBlend, 10, dt);
    if (!reducedMotion) s.idleTime += dt;

    this.syncCamera(dt, meshHeight, tide, obstacles, reducedMotion);
    return s;
  }

  private syncCamera(
    dt: number,
    meshHeight: (x: number, z: number) => number,
    tide: number,
    obstacles?: Obstacles,
    snap = false,
  ) {
    const s = this.state;
    const goalY = s.y + TARGET_HEIGHT;
    if (snap || dt <= 0) {
      this.followX = s.x;
      this.followY = goalY;
      this.followZ = s.z;
    } else {
      this.followX = damp(this.followX, s.x, 12, dt);
      this.followY = damp(this.followY, goalY, 10, dt);
      this.followZ = damp(this.followZ, s.z, 12, dt);
    }

    const pivot = new T.Vector3(this.followX, this.followY, this.followZ);
    const cosPitch = Math.cos(s.cameraPitch);
    const sinPitch = Math.sin(s.cameraPitch);
    const backX = -Math.sin(s.cameraYaw) * cosPitch;
    const backY = sinPitch;
    const backZ = -Math.cos(s.cameraYaw) * cosPitch;

    const desiredEye = new T.Vector3(
      pivot.x + backX * s.targetDistance,
      pivot.y + backY * s.targetDistance,
      pivot.z + backZ * s.targetDistance,
    );
    const safeDist = obstacles ? obstacles.cameraClip(pivot, desiredEye, tide, 0.32) : s.targetDistance;

    if (snap || dt <= 0 || safeDist < s.cameraDistance) {
      s.cameraDistance = safeDist;
    } else {
      s.cameraDistance = damp(s.cameraDistance, safeDist, 5.5, dt);
    }

    s.eye.set(
      pivot.x + backX * s.cameraDistance,
      pivot.y + backY * s.cameraDistance,
      pivot.z + backZ * s.cameraDistance,
    );
    const minEyeY = Math.max(meshHeight(s.eye.x, s.eye.z) + 0.65, tide + 0.95);
    if (s.eye.y < minEyeY) s.eye.y = minEyeY;

    // Look slightly ahead of the pedestrian's shoulders along the street.
    s.lookAt.set(
      pivot.x + Math.sin(s.cameraYaw) * 0.45,
      pivot.y - 0.22,
      pivot.z + Math.cos(s.cameraYaw) * 0.45,
    );
  }
}
