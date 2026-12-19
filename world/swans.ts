import * as T from 'three';
import type { SwansWorldItem } from './types.ts';

export type MountedSwans = {
  group: T.Group;
  update(seconds: number, phase: number, reduced: boolean, tideY: number): void;
  dispose(): void;
};

type SwanRig = {
  root: T.Group;
  hull: T.Group;
  neck: T.Group;
  head: T.Group;
  leftWing: T.Group;
  rightWing: T.Group;
  tail: T.Group;
  wakeGroup: T.Group;
  rippleA: T.Mesh;
  rippleB: T.Mesh;
  wakeMatA: T.MeshBasicMaterial;
  wakeMatB: T.MeshBasicMaterial;
  chevronMat: T.MeshBasicMaterial;
  index: number;
  count: number;
  baseScale: number;
  phaseOffset: number;
};

type DisposableBag = {
  geometries: T.BufferGeometry[];
  materials: T.Material[];
};

// Build a smoothly lofted teardrop swan hull along Z in [-0.47, +0.43] (metres).
// Outward-facing CCW triangles are verified by crossing +Z longitudinal tangent with +theta.
function createSwanBodyGeometry(): T.BufferGeometry {
  const rings = 22;
  const segs = 18;
  const zMin = -0.47;
  const zMax = 0.43;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const u = i / rings; // 0 = stern tip, 1 = breast front
    const z = zMin + (zMax - zMin) * u;

    // Smooth width envelope: tapered stern, buoyant mid-chest, rounded prow.
    const widthProfile = Math.sin(Math.PI * Math.pow(u, 0.78));
    const rx = 0.205 * Math.pow(Math.max(0, widthProfile), 0.76);

    // Top back silhouette rises softly at upturned stern, saddles subtly behind shoulders,
    // and curves gracefully down into the chest.
    const sternLift = 0.11 * Math.pow(1 - u, 2.4);
    const backDome = 0.215 * Math.sin(Math.PI * Math.pow(u, 0.82));
    const yTop = Math.max(0.055, backDome + sternLift);

    // Waterline belly sits ~6.5 cm below y=0 under mid-body so the hull rides in the water.
    const bellyDip = -0.068 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 1.15);
    const sternKeel = 0.15 * Math.pow(1 - u, 2.6);
    const prowRise = 0.065 * Math.pow(u, 3.2);
    const yBot = bellyDip + sternKeel + prowRise;

    const yMid = (yTop + yBot) * 0.5;
    const ry = Math.max(0.002, (yTop - yBot) * 0.5);

    for (let j = 0; j <= segs; j++) {
      const theta = (j / segs) * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);

      // Gently fuller flanks and slight dorsal hollow along the back between folded wings.
      const flankBoost = 1 + 0.08 * Math.exp(-Math.pow(s + 0.15, 2) * 4);
      const backHollow =
        s > 0.45 && u > 0.22 && u < 0.72
          ? -0.016 * Math.pow((s - 0.45) / 0.55, 2) * Math.sin(((u - 0.22) / 0.5) * Math.PI)
          : 0;
      const x = rx * c * flankBoost;
      const y = yMid + ry * s + backHollow;
      positions.push(x, y, z);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      // For +Z = (b - a) and d/dtheta = (-sin, cos, 0) = (d - a),
      // (d - a) x (b - a) = (cos, sin, 0) = outward normal!
      indices.push(a, d, c);
      indices.push(a, c, b);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Smooth S-curved tapered swan neck in the YZ plane, anchored inside the upper chest
// at (0, 0, 0) and terminating cleanly at the head socket (0, 0.412, 0.150).
function createSwanNeckGeometry(): T.BufferGeometry {
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(0, -0.045, -0.032),
    new T.Vector3(0, 0.055, 0.052),
    new T.Vector3(0, 0.195, 0.018),
    new T.Vector3(0, 0.34, 0.042),
    new T.Vector3(0, 0.422, 0.112),
    new T.Vector3(0, 0.412, 0.152),
  ]);

  const rings = 24;
  const segs = 14;
  const positions: number[] = [];
  const indices: number[] = [];
  const sideAxis = new T.Vector3(1, 0, 0);
  const tangent = new T.Vector3();
  const forwardAxis = new T.Vector3();
  const center = new T.Vector3();

  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    curve.getPoint(u, center);
    curve.getTangent(u, tangent).normalize();
    // SideAxis (+X) x Tangent (in YZ) gives an in-plane vector pointing forward (+Z when going +Y).
    forwardAxis.crossVectors(sideAxis, tangent).normalize();

    // Smooth taper from broad chest collar (0.074 m) to slender upper neck (0.034 m).
    const radius = 0.034 + 0.040 * Math.pow(1 - u, 1.85);
    const radiusX = radius * 0.94;
    const radiusF = radius * 1.07;

    for (let j = 0; j <= segs; j++) {
      const theta = (j / segs) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const px = center.x + sideAxis.x * cos * radiusX + forwardAxis.x * sin * radiusF;
      const py = center.y + sideAxis.y * cos * radiusX + forwardAxis.y * sin * radiusF;
      const pz = center.z + sideAxis.z * cos * radiusX + forwardAxis.z * sin * radiusF;
      positions.push(px, py, pz);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      // Tangent (b - a) x d/dtheta (d - a) points outward along cos*sideAxis + sin*forwardAxis.
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted arched folded wing shell for one side (+1 = left/+X, -1 = right/-X),
// extending back from the shoulder pivot (0, 0, 0) toward -Z with a graceful busking arch.
function createSwanWingGeometry(side: 1 | -1): T.BufferGeometry {
  const rings = 14;
  const segs = 12;
  const length = 0.56;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const u = i / rings; // 0 = shoulder, 1 = trailing primary feather tip
    const z = -u * length;
    // Arch rises slightly above the flank mid-wing and sweeps gently up at the feather tips.
    const archY = 0.085 * Math.sin(Math.PI * Math.pow(u, 0.72)) + 0.025 * Math.pow(u, 2.2);
    // Hugs the curved body flank, bowing gently outward mid-wing then tucking toward the tail.
    const offsetX = side * (0.045 + 0.055 * Math.sin(Math.PI * Math.pow(u, 0.65)) - 0.055 * Math.pow(u, 1.8));
    const envelope = Math.sin(Math.PI * Math.pow(u, 0.62));
    const thickX = 0.052 * Math.pow(Math.max(0.001, envelope), 0.75);
    const heightY = 0.105 * Math.pow(Math.max(0.001, envelope), 0.78);

    for (let j = 0; j <= segs; j++) {
      const theta = (j / segs) * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      // Cup the inner surface slightly concave and outer covert rounded.
      const x = offsetX + thickX * c;
      const y = archY + heightY * s;
      positions.push(x, y, z);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      // Moving along -Z means (b - a) = -Z; (b - a) x (d - a) = (cos, sin, 0) = outward!
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Delicate curved V-wake chevron band trailing behind the swan on the water plane.
function createWakeChevronGeometry(): T.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const steps = 12;

  for (const side of [-1, 1] as const) {
    const baseVertex = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const z = 0.24 - u * 1.55;
      const spread = 0.16 + Math.pow(u, 0.92) * 0.56;
      const halfBand = (0.025 + 0.05 * Math.sin(Math.PI * u)) * (1 - 0.35 * u);
      const xInner = side * Math.max(0.04, spread - halfBand);
      const xOuter = side * (spread + halfBand);
      positions.push(xInner, 0, z);
      positions.push(xOuter, 0, z);
    }
    for (let i = 0; i < steps; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Closed smooth gliding path for each swan in the formation.
// Same angular frequency across a group guarantees companionable separation forever with zero collisions.
function swanPathPoint(index: number, count: number, seconds: number): { x: number; z: number } {
  if (count === 1) {
    const w = 0.11;
    const t = seconds * w;
    return {
      x: 2.2 * Math.sin(t) + 0.32 * Math.sin(2 * t),
      z: 1.65 * Math.cos(t),
    };
  }

  if (count === 2) {
    const w = 0.105;
    // Companionable pair: cob leads gently, pen trails ~0.78 rad behind on a slightly inner track.
    const t = seconds * w - index * 0.78;
    const scale = index === 0 ? 1.0 : 0.86;
    return {
      x: scale * (2.65 * Math.sin(t) + 0.32 * Math.sin(2 * t)),
      z: scale * (1.95 * Math.cos(t)),
    };
  }

  // Larger groups (3..6) share angular speed with evenly spaced phases and gently staggered tracks.
  const angleOffset = (index / count) * Math.PI * 2;
  const ring = index % 2;
  const w = 0.092;
  const t = seconds * w + angleOffset;
  const rx = 2.5 + ring * 0.85;
  const rz = 1.95 + ring * 0.65;
  return {
    x: rx * Math.sin(t) + 0.24 * Math.sin(2 * t),
    z: rz * Math.cos(t),
  };
}

function evaluateSwanKinematics(index: number, count: number, seconds: number) {
  const dt = 0.04;
  const p = swanPathPoint(index, count, seconds);
  const pPrev = swanPathPoint(index, count, seconds - dt);
  const pNext = swanPathPoint(index, count, seconds + dt);
  const vx = (pNext.x - pPrev.x) / (2 * dt);
  const vz = (pNext.z - pPrev.z) / (2 * dt);
  const heading = Math.atan2(vx, vz);

  // Compute gentle turning rate for subtle natural roll into curves.
  const pNext2 = swanPathPoint(index, count, seconds + dt * 2);
  const vx2 = (pNext2.x - p.x) / (2 * dt);
  const vz2 = (pNext2.z - p.z) / (2 * dt);
  const heading2 = Math.atan2(vx2, vz2);
  const turnRate = Math.atan2(Math.sin(heading2 - heading), Math.cos(heading2 - heading)) / dt;

  return { x: p.x, z: p.z, heading, turnRate };
}

function buildSingleSwan(
  index: number,
  count: number,
  shared: {
    bodyGeo: T.BufferGeometry;
    neckGeo: T.BufferGeometry;
    leftWingGeo: T.BufferGeometry;
    rightWingGeo: T.BufferGeometry;
    featherGeo: T.BufferGeometry;
    headGeo: T.BufferGeometry;
    knobGeo: T.BufferGeometry;
    eyeGeo: T.BufferGeometry;
    upperBillGeo: T.BufferGeometry;
    lowerBillGeo: T.BufferGeometry;
    nailGeo: T.BufferGeometry;
    tailFeatherGeo: T.BufferGeometry;
    rippleGeo: T.BufferGeometry;
    chevronGeo: T.BufferGeometry;
    plumageMat: T.MeshStandardMaterial;
    wingBrightMat: T.MeshStandardMaterial;
    wingShadeMat: T.MeshStandardMaterial;
    billMat: T.MeshStandardMaterial;
    lowerBillMat: T.MeshStandardMaterial;
    darkKnobMat: T.MeshStandardMaterial;
    eyeMat: T.MeshStandardMaterial;
  },
  bag: DisposableBag,
): SwanRig {
  const root = new T.Group();
  root.name = `swan-${index + 1}`;
  const baseScale = count === 2 ? (index === 0 ? 1.0 : 0.92) : 0.9 + (index % 3) * 0.05;
  root.scale.setScalar(baseScale);

  const hull = new T.Group();
  hull.name = 'swan-hull';
  root.add(hull);

  const body = new T.Mesh(shared.bodyGeo, shared.plumageMat);
  body.castShadow = true;
  body.receiveShadow = true;
  hull.add(body);

  // Articulated neck anchored at upper chest.
  const neck = new T.Group();
  neck.name = 'swan-neck';
  neck.position.set(0, 0.14, 0.30);
  hull.add(neck);

  const neckMesh = new T.Mesh(shared.neckGeo, shared.plumageMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neck.add(neckMesh);

  // Articulated head anchored at the top forward bow of the S-curved neck.
  const head = new T.Group();
  head.name = 'swan-head';
  head.position.set(0, 0.412, 0.150);
  neck.add(head);

  const cranium = new T.Mesh(shared.headGeo, shared.plumageMat);
  cranium.scale.set(0.95, 0.92, 1.48);
  cranium.position.set(0, 0.008, 0.030);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  head.add(cranium);

  // Signature Mute Swan black basal knob and dark lore bridge to the eyes.
  const knob = new T.Mesh(shared.knobGeo, shared.darkKnobMat);
  knob.scale.set(0.92, 1.08, 1.35);
  knob.position.set(0, 0.017, 0.084);
  head.add(knob);

  for (const side of [-1, 1] as const) {
    const lore = new T.Mesh(shared.knobGeo, shared.darkKnobMat);
    lore.scale.set(0.45, 0.42, 1.15);
    lore.position.set(side * 0.025, 0.012, 0.068);
    head.add(lore);

    const eye = new T.Mesh(shared.eyeGeo, shared.eyeMat);
    eye.position.set(side * 0.035, 0.016, 0.056);
    head.add(eye);
  }

  // Tapered two-piece orange-amber bill with dark tip nail.
  const upperBill = new T.Mesh(shared.upperBillGeo, shared.billMat);
  upperBill.rotation.x = Math.PI / 2 + 0.16;
  upperBill.scale.set(1.0, 1.0, 0.62);
  upperBill.position.set(0, 0.003, 0.128);
  upperBill.castShadow = true;
  head.add(upperBill);

  const lowerBill = new T.Mesh(shared.lowerBillGeo, shared.lowerBillMat);
  lowerBill.rotation.x = Math.PI / 2 + 0.12;
  lowerBill.scale.set(0.84, 1.0, 0.46);
  lowerBill.position.set(0, -0.009, 0.122);
  head.add(lowerBill);

  const nail = new T.Mesh(shared.nailGeo, shared.darkKnobMat);
  nail.scale.set(0.9, 0.72, 1.15);
  nail.position.set(0, -0.007, 0.172);
  head.add(nail);

  // Articulated left and right folded wings with layered primary plumes.
  const makeWing = (side: 1 | -1) => {
    const wing = new T.Group();
    wing.name = side > 0 ? 'swan-wing-left' : 'swan-wing-right';
    wing.position.set(side * 0.125, 0.142, 0.175);

    const shell = new T.Mesh(side > 0 ? shared.leftWingGeo : shared.rightWingGeo, shared.wingBrightMat);
    shell.castShadow = true;
    shell.receiveShadow = true;
    wing.add(shell);

    // Layered secondary & primary feather tips cascading cleanly toward the tail.
    for (let f = 0; f < 3; f++) {
      const feather = new T.Mesh(
        shared.featherGeo,
        f === 0 ? shared.wingBrightMat : shared.wingShadeMat,
      );
      feather.scale.set(0.55 - f * 0.08, 0.48 - f * 0.06, 1.0 + f * 0.18);
      feather.position.set(
        side * (0.048 - f * 0.012),
        0.072 + f * 0.014,
        -0.30 - f * 0.085,
      );
      feather.rotation.set(0.18 + f * 0.06, side * (-0.12 - f * 0.04), side * (-0.18));
      feather.castShadow = true;
      feather.receiveShadow = true;
      wing.add(feather);
    }

    hull.add(wing);
    return wing;
  };

  const leftWing = makeWing(1);
  const rightWing = makeWing(-1);

  // Sculpted upturned tail feathers.
  const tail = new T.Group();
  tail.name = 'swan-tail';
  tail.position.set(0, 0.175, -0.405);
  hull.add(tail);

  for (let t = -1; t <= 1; t++) {
    const plume = new T.Mesh(
      shared.tailFeatherGeo,
      t === 0 ? shared.wingBrightMat : shared.wingShadeMat,
    );
    plume.rotation.x = -Math.PI / 2 + 0.36;
    plume.rotation.z = t * 0.18;
    plume.scale.set(t === 0 ? 1.15 : 0.9, 1.0, 0.42);
    plume.position.set(t * 0.032, 0.025, -0.055);
    plume.castShadow = true;
    plume.receiveShadow = true;
    tail.add(plume);
  }

  // Subtle translucent water wakes sitting right on the waterline (excluded from shadows & picking).
  const wakeGroup = new T.Group();
  wakeGroup.name = 'swan-wake';
  wakeGroup.position.set(0, 0.016, 0);
  wakeGroup.userData.ignorePick = true;
  root.add(wakeGroup);

  const wakeMatA = new T.MeshBasicMaterial({
    color: new T.Color('#d8ecef'),
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const wakeMatB = new T.MeshBasicMaterial({
    color: new T.Color('#d8ecef'),
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const chevronMat = new T.MeshBasicMaterial({
    color: new T.Color('#d4e9ec'),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: T.DoubleSide,
  });
  bag.materials.push(wakeMatA, wakeMatB, chevronMat);

  const rippleA = new T.Mesh(shared.rippleGeo, wakeMatA);
  rippleA.rotation.x = -Math.PI / 2;
  rippleA.scale.set(0.85, 1.25, 1);
  rippleA.userData.ignorePick = true;
  wakeGroup.add(rippleA);

  const rippleB = new T.Mesh(shared.rippleGeo, wakeMatB);
  rippleB.rotation.x = -Math.PI / 2;
  rippleB.scale.set(1.12, 1.55, 1);
  rippleB.userData.ignorePick = true;
  wakeGroup.add(rippleB);

  const chevron = new T.Mesh(shared.chevronGeo, chevronMat);
  chevron.userData.ignorePick = true;
  wakeGroup.add(chevron);

  return {
    root,
    hull,
    neck,
    head,
    leftWing,
    rightWing,
    tail,
    wakeGroup,
    rippleA,
    rippleB,
    wakeMatA,
    wakeMatB,
    chevronMat,
    index,
    count,
    baseScale,
    phaseOffset: index * 2.15 + 0.4,
  };
}

export function createSwansGroup(item: SwansWorldItem): MountedSwans {
  const group = new T.Group();
  group.name = `world-swans:${item.label}`;
  group.position.set(item.x, item.y, item.z);
  group.rotation.y = item.yaw;
  group.scale.setScalar(item.scale);
  group.userData.tideAnchored = item.water;

  const bag: DisposableBag = { geometries: [], materials: [] };

  const bodyGeo = createSwanBodyGeometry();
  const neckGeo = createSwanNeckGeometry();
  const leftWingGeo = createSwanWingGeometry(1);
  const rightWingGeo = createSwanWingGeometry(-1);
  const featherGeo = new T.ConeGeometry(0.055, 0.24, 8);
  featherGeo.rotateX(-Math.PI / 2);
  const headGeo = new T.SphereGeometry(0.042, 14, 10);
  const knobGeo = new T.SphereGeometry(0.017, 10, 8);
  const eyeGeo = new T.SphereGeometry(0.0085, 8, 6);
  const upperBillGeo = new T.ConeGeometry(0.025, 0.095, 10);
  const lowerBillGeo = new T.ConeGeometry(0.018, 0.082, 8);
  const nailGeo = new T.SphereGeometry(0.009, 8, 6);
  const tailFeatherGeo = new T.ConeGeometry(0.052, 0.22, 8);
  const rippleGeo = new T.RingGeometry(0.32, 0.37, 28);
  const chevronGeo = createWakeChevronGeometry();

  bag.geometries.push(
    bodyGeo,
    neckGeo,
    leftWingGeo,
    rightWingGeo,
    featherGeo,
    headGeo,
    knobGeo,
    eyeGeo,
    upperBillGeo,
    lowerBillGeo,
    nailGeo,
    tailFeatherGeo,
    rippleGeo,
    chevronGeo,
  );

  const plumageMat = new T.MeshStandardMaterial({
    color: new T.Color('#d6d4cb'),
    roughness: 0.82,
    metalness: 0.02,
  });
  const wingBrightMat = new T.MeshStandardMaterial({
    color: new T.Color('#e7e4db'),
    roughness: 0.78,
    metalness: 0.02,
  });
  const wingShadeMat = new T.MeshStandardMaterial({
    color: new T.Color('#c1bbad'),
    roughness: 0.86,
    metalness: 0.02,
  });
  const billMat = new T.MeshStandardMaterial({
    color: new T.Color('#e07424'),
    roughness: 0.42,
    metalness: 0.04,
  });
  const lowerBillMat = new T.MeshStandardMaterial({
    color: new T.Color('#c65c1b'),
    roughness: 0.48,
    metalness: 0.04,
  });
  const darkKnobMat = new T.MeshStandardMaterial({
    color: new T.Color('#1c1f23'),
    roughness: 0.45,
    metalness: 0.06,
  });
  const eyeMat = new T.MeshStandardMaterial({
    color: new T.Color('#111417'),
    roughness: 0.12,
    metalness: 0.15,
  });

  bag.materials.push(
    plumageMat,
    wingBrightMat,
    wingShadeMat,
    billMat,
    lowerBillMat,
    darkKnobMat,
    eyeMat,
  );

  const count = item.count ?? 2;
  const rigs: SwanRig[] = [];
  for (let i = 0; i < count; i++) {
    const rig = buildSingleSwan(
      i,
      count,
      {
        bodyGeo,
        neckGeo,
        leftWingGeo,
        rightWingGeo,
        featherGeo,
        headGeo,
        knobGeo,
        eyeGeo,
        upperBillGeo,
        lowerBillGeo,
        nailGeo,
        tailFeatherGeo,
        rippleGeo,
        chevronGeo,
        plumageMat,
        wingBrightMat,
        wingShadeMat,
        billMat,
        lowerBillMat,
        darkKnobMat,
        eyeMat,
      },
      bag,
    );
    rigs.push(rig);
    group.add(rig.root);
  }

  let disposed = false;

  const update = (seconds: number, phase: number, reduced: boolean, tideY: number) => {
    if (disposed) return;

    // Track real changing tide when water-anchored.
    group.position.y = item.water ? tideY + item.y : item.y;

    // Dim wake ripples smoothly from day (phase=0) through sunset (1) to night (2).
    const nightFactor = T.MathUtils.clamp(phase / 2, 0, 1);
    const wakeDaylight = T.MathUtils.lerp(1.0, 0.28, nightFactor);

    for (const rig of rigs) {
      const tPath = reduced ? 0 : seconds;
      const kin = evaluateSwanKinematics(rig.index, rig.count, tPath);
      rig.root.position.set(kin.x, 0, kin.z);
      rig.root.rotation.y = kin.heading;

      if (reduced) {
        rig.hull.position.y = 0;
        rig.hull.rotation.set(0, 0, 0);
        rig.neck.rotation.set(0, 0, 0);
        rig.head.rotation.set(0, 0, 0);
        rig.leftWing.rotation.set(0, 0, 0);
        rig.rightWing.rotation.set(0, 0, 0);
        rig.tail.rotation.set(0, 0, 0);
        rig.rippleA.scale.set(0.95, 1.35, 1);
        rig.rippleB.scale.set(1.22, 1.65, 1);
        rig.wakeMatA.opacity = 0.16 * wakeDaylight;
        rig.wakeMatB.opacity = 0.09 * wakeDaylight;
        rig.chevronMat.opacity = 0.07 * wakeDaylight;
        continue;
      }

      const p = rig.phaseOffset;
      const heave =
        Math.sin(seconds * 1.42 + p) * 0.022 + Math.sin(seconds * 0.84 + p * 1.7) * 0.009;
      const pitch = Math.sin(seconds * 1.42 + p - 0.55) * 0.032;
      const roll =
        Math.sin(seconds * 1.02 + p * 1.3) * 0.026 +
        T.MathUtils.clamp(kin.turnRate * 0.14, -0.05, 0.05);

      rig.hull.position.y = heave;
      rig.hull.rotation.set(pitch, 0, roll);

      // Calm graceful neck sway and occasional curious head glances.
      rig.neck.rotation.set(
        Math.sin(seconds * 0.72 + p) * 0.052,
        0,
        Math.sin(seconds * 0.46 + p * 1.2) * 0.032,
      );
      rig.head.rotation.set(
        Math.sin(seconds * 0.88 + p) * 0.055,
        Math.sin(seconds * 0.52 + p * 2.1) * 0.24 + Math.sin(seconds * 0.21 + p) * 0.14,
        0,
      );

      // Gentle breathing and periodic calm wing-settling lift.
      const rustle = Math.pow(Math.max(0, Math.sin(seconds * 0.34 + p)), 4) * 0.055;
      const breath = Math.sin(seconds * 1.15 + p) * 0.014;
      rig.leftWing.rotation.set(rustle * 0.5, 0, -(rustle + breath));
      rig.rightWing.rotation.set(rustle * 0.5, 0, rustle + breath);

      rig.tail.rotation.x = Math.sin(seconds * 1.42 + p + 0.4) * 0.035;

      // Subtle expanding alternating water ripples + soft V-wake shimmer.
      const cycleA = ((seconds * 0.26 + rig.index * 0.37) % 1 + 1) % 1;
      const cycleB = ((cycleA + 0.5) % 1 + 1) % 1;
      const scaleA = 0.82 + cycleA * 0.72;
      const scaleB = 0.82 + cycleB * 0.72;
      rig.rippleA.scale.set(scaleA, scaleA * 1.42, 1);
      rig.rippleB.scale.set(scaleB, scaleB * 1.42, 1);
      rig.wakeMatA.opacity = Math.sin(cycleA * Math.PI) * 0.22 * wakeDaylight;
      rig.wakeMatB.opacity = Math.sin(cycleB * Math.PI) * 0.22 * wakeDaylight;
      rig.chevronMat.opacity = (0.08 + 0.02 * Math.sin(seconds * 1.6 + p)) * wakeDaylight;
    }
  };

  // Position cleanly at rest immediately on mount before the first animation frame.
  update(0, 0, true, 0);

  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const geo of bag.geometries) geo.dispose();
      for (const mat of bag.materials) mat.dispose();
    },
  };
}
