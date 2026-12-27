import * as T from 'three';
import { brush } from '../pigment.ts';
import type { WalkState } from './controller.ts';

export type LimbPose = {
  hipX: number;
  kneeX: number;
  ankleX: number;
  shoulderX: number;
  elbowX: number;
};

export type GaitPose = {
  pelvisX: number;
  pelvisY: number;
  pelvisYaw: number;
  pelvisRoll: number;
  torsoPitch: number;
  torsoYaw: number;
  headYaw: number;
  headPitch: number;
  packBob: number;
  left: LimbPose;
  right: LimbPose;
};

const PELVIS_HEIGHT = 0.885;
const HIP_OFFSET_X = 0.102;
const THIGH_LENGTH = 0.42;
const SHIN_LENGTH = 0.37;

function legAndArm(phase: number, blend: number, idleBreath: number): LimbPose {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const hipX = ((-0.42 * s - 0.055 * Math.sin(2 * phase)) * blend) || 0;
  const swing = Math.max(0, Math.cos(phase + 0.35));
  const cushion = Math.max(0, Math.sin(phase - 0.15)) ** 2 * 0.14;
  const kneeX = Math.max(0, (0.04 + swing ** 1.3 * 0.72 + cushion) * blend) || 0;
  const ankleX = ((-0.18 * s - 0.1 * c) * blend) || 0;

  // Opposite arm swings forward with the opposite leg.
  const armS = Math.sin(phase + Math.PI);
  const shoulderX = (-0.35 * armS * blend + idleBreath * 0.015) || 0;
  const elbowX = -(0.11 + (0.21 + 0.24 * Math.max(0, armS)) * blend);
  return { hipX, kneeX, ankleX, shoulderX, elbowX };
}

export function computeGaitPose(
  gaitPhase: number,
  strideBlend: number,
  turnRate: number,
  idleTime: number,
  reducedMotion = false,
): GaitPose {
  const blend = T.MathUtils.clamp(strideBlend, 0, 1.35);
  const motion = reducedMotion ? 0 : 1;
  const idle = (1 - Math.min(1, blend)) * motion;
  const breath = Math.sin(idleTime * 1.85) * idle;

  const pelvisY =
    PELVIS_HEIGHT + (Math.cos(2 * gaitPhase) * 0.036 - 0.022) * Math.min(1.2, blend) + breath * 0.005;
  const pelvisX = -Math.cos(gaitPhase) * 0.024 * Math.min(1, blend) + Math.sin(idleTime * 0.65) * 0.008 * idle;
  const pelvisYaw = -Math.sin(gaitPhase) * 0.085 * blend;
  const pelvisRoll = T.MathUtils.clamp(-turnRate * 0.032 * Math.min(1, blend), -0.09, 0.09);

  const torsoPitch = (0.035 + 0.065 * blend) * Math.min(1, blend) + breath * 0.012;
  const torsoYaw = Math.sin(gaitPhase) * 0.16 * blend;
  const headYaw =
    -torsoYaw * 0.45 +
    T.MathUtils.clamp(turnRate * 0.08, -0.22, 0.22) * motion +
    Math.sin(idleTime * 0.52) * 0.065 * idle;
  const headPitch = -torsoPitch * 0.4 + Math.sin(idleTime * 0.9) * 0.02 * idle;
  const packBob = Math.sin(2 * gaitPhase - 0.5) * 0.012 * Math.min(1.2, blend);

  return {
    pelvisX,
    pelvisY,
    pelvisYaw,
    pelvisRoll,
    torsoPitch,
    torsoYaw,
    headYaw,
    headPitch,
    packBob,
    left: legAndArm(gaitPhase, blend, breath),
    right: legAndArm(gaitPhase + Math.PI, blend, -breath),
  };
}

function painted(color: string) {
  return brush(new T.MeshLambertMaterial({ color }), 'detail');
}

function contactShadowTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size * 2 - 1;
      const v = (j + 0.5) / size * 2 - 1;
      const d = Math.hypot(u, v);
      // A broad penumbra under the body and a denser core across both
      // soles. Keep the core continuous as the feet exchange positions.
      const core = Math.exp(-9 * u * u - 6 * v * v);
      const alpha = Math.max(0, 1 - d * d) ** 2 * (0.22 + 0.48 * core);
      const idx = (j * size + i) * 4;
      // Linear values, darker than wet asphalt under cloud.
      data.set([2, 4, 6, Math.round(alpha * 255)], idx);
    }
  }
  const tex = new T.DataTexture(data, size, size);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function part(geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

type Stance = Pick<WalkState, 'x' | 'y' | 'z' | 'heading' | 'gaitPhase' | 'strideBlend' | 'turnRate' | 'idleTime'>;

export type Pedestrian = {
  root: T.Group;
  update: (state: Stance, reducedMotion?: boolean) => void;
  joints: {
    pelvis: T.Group;
    torso: T.Group;
    head: T.Group;
    leftHip: T.Group;
    leftKnee: T.Group;
    leftAnkle: T.Group;
    rightHip: T.Group;
    rightKnee: T.Group;
    rightAnkle: T.Group;
    leftShoulder: T.Group;
    leftElbow: T.Group;
    rightShoulder: T.Group;
    rightElbow: T.Group;
  };
};

// Build an original painted Salt Spring Island coastal walker (1.72 m tall)
// facing local +Z with feet resting at y = 0.
export function createPedestrian(): Pedestrian {
  const root = new T.Group();
  root.name = 'pedestrian';

  // Painted coastal palette that stands out warmly against Purvis Lane pavement,
  // cream siding and cedar evergreens in Day, Sunset and Night lighting.
  const jacket = painted('#cf8b36');
  const jacketShade = painted('#b77629');
  const denim = painted('#2e465c');
  const denimCuff = painted('#446079');
  const scarf = painted('#1f3e55');
  const scarfLight = painted('#294f6b');
  const pack = painted('#3d5f4c');
  const packFlap = painted('#2f4c3c');
  const leather = painted('#784c2d');
  const bootLeather = painted('#653f27');
  const bootSole = painted('#33251d');
  const skin = painted('#e6bc98');
  const hair = painted('#523524');
  const beanie = painted('#23485e');
  const beanieCuff = painted('#193648');
  const cream = painted('#e6dac1');
  const brass = painted('#d2aa5c');
  const eyeInk = painted('#1d2b36');

  // Grounded radial contact shadow beneath the boots.
  const shadowDisc = new T.Mesh(
    new T.CircleGeometry(0.44, 24),
    new T.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.022;
  shadowDisc.renderOrder = 1;
  root.add(shadowDisc);

  // Pelvis & coat hem
  const pelvis = new T.Group();
  pelvis.position.set(0, PELVIS_HEIGHT, 0);
  root.add(pelvis);

  const hipGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.01, -0.075),
      new T.Vector2(0.145, -0.055),
      new T.Vector2(0.158, 0.01),
      new T.Vector2(0.148, 0.085),
      new T.Vector2(0.01, 0.095),
    ],
    18,
  );
  const hipMesh = part(hipGeo, denim);
  hipMesh.scale.set(1.14, 1, 0.78);
  pelvis.add(hipMesh);

  const belt = part(new T.CylinderGeometry(0.156, 0.16, 0.036, 18), leather, 0, 0.055, 0);
  belt.scale.set(1.13, 1, 0.79);
  pelvis.add(belt);
  pelvis.add(part(new T.BoxGeometry(0.044, 0.042, 0.025), brass, 0, 0.055, 0.125));

  // Subtle jacket lower hem skirt wrapping pelvis cleanly
  const hemGeo = new T.CylinderGeometry(0.156, 0.175, 0.15, 18, 1, false);
  const hem = part(hemGeo, jacket, 0, 0.02, -0.004);
  hem.scale.set(1.18, 1, 0.84);
  pelvis.add(hem);

  // Torso
  const torso = new T.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  const torsoGeo = new T.LatheGeometry(
    [
      new T.Vector2(0.152, -0.02),
      new T.Vector2(0.156, 0.08),
      new T.Vector2(0.174, 0.24),
      new T.Vector2(0.184, 0.37),
      new T.Vector2(0.148, 0.445),
      new T.Vector2(0.068, 0.475),
      new T.Vector2(0.01, 0.48),
    ],
    20,
  );
  const chest = part(torsoGeo, jacket);
  chest.scale.set(1.18, 1, 0.76);
  torso.add(chest);

  // Front storm placket, snaps and pockets
  torso.add(part(new T.BoxGeometry(0.042, 0.43, 0.024), jacketShade, 0, 0.21, 0.132));
  for (let i = 0; i < 4; i++) {
    torso.add(part(new T.SphereGeometry(0.0085, 8, 6), brass, 0, 0.06 + i * 0.105, 0.146));
  }
  for (const side of [-1, 1]) {
    const pocket = part(new T.BoxGeometry(0.075, 0.082, 0.022), jacketShade, side * 0.115, 0.06, 0.122);
    pocket.rotation.y = side * 0.26;
    torso.add(pocket);
  }

  // Draped hood behind shoulders
  const hood = part(new T.SphereGeometry(0.115, 14, 10), jacketShade, 0, 0.405, -0.118);
  hood.scale.set(1.22, 0.62, 0.78);
  torso.add(hood);

  // Cozy marine-navy collar / scarf
  const collar = part(new T.TorusGeometry(0.088, 0.036, 10, 18), scarf, 0, 0.462, 0.006);
  collar.rotation.x = Math.PI / 2 + 0.12;
  collar.scale.set(1.1, 1, 0.92);
  torso.add(collar);
  const scarfFold = part(new T.BoxGeometry(0.068, 0.115, 0.032), scarfLight, 0.032, 0.395, 0.118);
  scarfFold.rotation.z = -0.14;
  scarfFold.rotation.x = -0.14;
  torso.add(scarfFold);

  // Canvas Island Daypack (mounted on back -Z)
  const daypack = new T.Group();
  daypack.position.set(0, 0.23, -0.172);
  torso.add(daypack);

  const packMain = part(new T.CapsuleGeometry(0.118, 0.15, 8, 14), pack);
  packMain.scale.set(1.16, 1.05, 0.64);
  daypack.add(packMain);
  const flap = part(new T.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), packFlap, 0, 0.085, -0.006);
  flap.scale.set(1.2, 0.75, 0.68);
  daypack.add(flap);
  const packPocket = part(new T.BoxGeometry(0.17, 0.115, 0.044), packFlap, 0, -0.055, -0.072);
  daypack.add(packPocket);
  daypack.add(part(new T.BoxGeometry(0.032, 0.026, 0.014), leather, 0, 0.03, -0.082));

  // Rolled cream picnic blanket tucked under the top flap
  const blanket = part(new T.CylinderGeometry(0.036, 0.036, 0.26, 12), cream, 0, -0.165, -0.028);
  blanket.rotation.z = Math.PI / 2;
  daypack.add(blanket);
  for (const side of [-1, 1]) {
    const stripe = part(new T.CylinderGeometry(0.038, 0.038, 0.022, 12), scarf, side * 0.075, -0.165, -0.028);
    stripe.rotation.z = Math.PI / 2;
    daypack.add(stripe);
    // Leather shoulder straps wrapping onto the front chest
    daypack.add(part(new T.BoxGeometry(0.028, 0.24, 0.016), leather, side * 0.098, 0.055, 0.068));
    const overStrap = part(new T.BoxGeometry(0.03, 0.022, 0.24), leather, side * 0.125, 0.2, 0.165);
    overStrap.rotation.x = 0.08;
    daypack.add(overStrap);
    const frontStrap = part(new T.BoxGeometry(0.028, 0.3, 0.016), leather, side * 0.128, 0.04, 0.295);
    frontStrap.rotation.x = 0.08;
    daypack.add(frontStrap);
    daypack.add(part(new T.BoxGeometry(0.034, 0.024, 0.02), brass, side * 0.128, 0.02, 0.305));
  }

  // Neck & Head
  const head = new T.Group();
  head.position.set(0, 0.475, 0.005);
  torso.add(head);

  head.add(part(new T.CylinderGeometry(0.048, 0.054, 0.085, 12), skin, 0, 0.038, 0));
  const skull = part(new T.SphereGeometry(0.114, 18, 14), skin, 0, 0.162, 0.008);
  skull.scale.set(0.91, 1.05, 0.96);
  head.add(skull);

  // Subtle sculpted ears, nose and eyes
  for (const side of [-1, 1]) {
    const ear = part(new T.SphereGeometry(0.024, 10, 8), skin, side * 0.102, 0.158, 0.0);
    ear.scale.set(0.55, 1.1, 0.8);
    head.add(ear);
    head.add(part(new T.SphereGeometry(0.0115, 8, 8), eyeInk, side * 0.036, 0.172, 0.105));
    const brow = part(new T.BoxGeometry(0.026, 0.007, 0.009), hair, side * 0.036, 0.194, 0.105);
    brow.rotation.z = -side * 0.08;
    head.add(brow);
  }
  const nose = part(new T.ConeGeometry(0.015, 0.036, 8), skin, 0, 0.15, 0.118);
  nose.rotation.x = Math.PI * 0.42;
  head.add(nose);

  // Hair framing the nape and sides beneath the coastal knit beanie
  const hairBack = part(new T.SphereGeometry(0.118, 16, 12), hair, 0, 0.168, -0.014);
  hairBack.scale.set(0.95, 0.98, 0.92);
  head.add(hairBack);
  const hairNape = part(new T.CylinderGeometry(0.095, 0.072, 0.085, 14), hair, 0, 0.105, -0.032);
  hairNape.rotation.x = 0.25;
  head.add(hairNape);

  // Coastal knit beanie
  const beanieGroup = new T.Group();
  beanieGroup.position.set(0, 0.198, -0.006);
  beanieGroup.rotation.x = -0.22;
  head.add(beanieGroup);

  const beanieCrown = part(new T.SphereGeometry(0.118, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), beanie);
  beanieCrown.scale.set(0.96, 1.08, 1.02);
  beanieGroup.add(beanieCrown);
  const cuff = part(new T.TorusGeometry(0.105, 0.024, 10, 20), beanieCuff, 0, 0.008, 0.004);
  cuff.rotation.x = Math.PI / 2;
  cuff.scale.set(0.96, 1.02, 1);
  beanieGroup.add(cuff);
  beanieGroup.add(part(new T.SphereGeometry(0.026, 10, 8), scarfLight, 0, 0.132, -0.01));

  // Helper to construct symmetric arms
  function buildArm(side: 1 | -1) {
    const shoulder = new T.Group();
    shoulder.position.set(side * 0.214, 0.412, -0.004);
    torso.add(shoulder);

    shoulder.add(part(new T.SphereGeometry(0.066, 12, 10), jacket));
    const upper = part(new T.CylinderGeometry(0.06, 0.049, 0.265, 12), jacket, 0, -0.132, 0);
    shoulder.add(upper);
    shoulder.add(part(new T.SphereGeometry(0.05, 10, 8), jacketShade, 0, -0.265, 0));

    const elbow = new T.Group();
    elbow.position.set(0, -0.265, 0);
    shoulder.add(elbow);

    elbow.add(part(new T.CylinderGeometry(0.049, 0.04, 0.235, 12), jacket, 0, -0.118, 0));
    elbow.add(part(new T.CylinderGeometry(0.045, 0.044, 0.032, 12), scarf, 0, -0.225, 0));
    const hand = part(new T.SphereGeometry(0.04, 10, 8), skin, 0, -0.272, 0.008);
    hand.scale.set(0.76, 1.24, 0.96);
    elbow.add(hand);
    const thumb = part(new T.SphereGeometry(0.015, 8, 6), skin, -side * 0.022, -0.258, 0.032);
    thumb.scale.set(0.8, 1.3, 1);
    elbow.add(thumb);

    // Slight natural outward hang so arms clear the jacket pockets cleanly.
    shoulder.rotation.z = side * 0.085;
    return { shoulder, elbow };
  }

  // Helper to construct symmetric legs & sculpted walking boots
  function buildLeg(side: 1 | -1) {
    const hip = new T.Group();
    hip.position.set(side * HIP_OFFSET_X, 0, 0);
    pelvis.add(hip);

    hip.add(part(new T.SphereGeometry(0.084, 12, 10), denim));
    hip.add(part(new T.CylinderGeometry(0.084, 0.068, THIGH_LENGTH, 12), denim, 0, -THIGH_LENGTH / 2, 0));
    hip.add(part(new T.SphereGeometry(0.068, 12, 10), denim, 0, -THIGH_LENGTH, 0));

    const knee = new T.Group();
    knee.position.set(0, -THIGH_LENGTH, 0);
    hip.add(knee);

    knee.add(part(new T.CylinderGeometry(0.067, 0.054, SHIN_LENGTH, 12), denim, 0, -SHIN_LENGTH / 2, 0));
    knee.add(part(new T.CylinderGeometry(0.06, 0.06, 0.044, 12), denimCuff, 0, -SHIN_LENGTH + 0.032, 0));

    const ankle = new T.Group();
    ankle.position.set(0, -SHIN_LENGTH, 0);
    knee.add(ankle);

    // Walking boot resting cleanly at y = -0.095 (world y = 0.000 at neutral stance)
    ankle.add(part(new T.CylinderGeometry(0.052, 0.056, 0.078, 12), bootLeather, 0, -0.025, -0.005));
    const vamp = part(new T.CapsuleGeometry(0.044, 0.095, 8, 12), bootLeather, 0, -0.052, 0.048);
    vamp.rotation.x = Math.PI / 2;
    vamp.scale.set(1.06, 1, 0.82);
    ankle.add(vamp);
    const sole = part(new T.BoxGeometry(0.096, 0.026, 0.225), bootSole, 0, -0.082, 0.042);
    ankle.add(sole);
    const tongue = part(new T.BoxGeometry(0.042, 0.048, 0.038), leather, 0, -0.018, 0.038);
    tongue.rotation.x = 0.42;
    ankle.add(tongue);

    return { hip, knee, ankle };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);
  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  const joints = {
    pelvis,
    torso,
    head,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    leftAnkle: leftLeg.ankle,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    rightAnkle: rightLeg.ankle,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
  };

  function update(state: Stance, reducedMotion = false) {
    root.position.set(state.x, state.y, state.z);
    root.rotation.y = state.heading;

    const pose = computeGaitPose(
      state.gaitPhase,
      state.strideBlend,
      state.turnRate,
      state.idleTime,
      reducedMotion,
    );
    pelvis.position.set(pose.pelvisX, pose.pelvisY, 0);
    pelvis.rotation.set(0, pose.pelvisYaw, pose.pelvisRoll);

    torso.rotation.set(pose.torsoPitch, pose.torsoYaw, 0);
    head.rotation.set(pose.headPitch, pose.headYaw, 0);
    daypack.position.y = 0.23 + pose.packBob;

    leftLeg.hip.rotation.x = pose.left.hipX;
    leftLeg.knee.rotation.x = pose.left.kneeX;
    leftLeg.ankle.rotation.x = pose.left.ankleX;

    rightLeg.hip.rotation.x = pose.right.hipX;
    rightLeg.knee.rotation.x = pose.right.kneeX;
    rightLeg.ankle.rotation.x = pose.right.ankleX;

    leftArm.shoulder.rotation.x = pose.left.shoulderX;
    leftArm.elbow.rotation.x = pose.left.elbowX;

    rightArm.shoulder.rotation.x = pose.right.shoulderX;
    rightArm.elbow.rotation.x = pose.right.elbowX;
  }

  return { root, update, joints };
}
