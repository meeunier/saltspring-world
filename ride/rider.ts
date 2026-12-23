import * as T from 'three';
import { createPedestrian } from '../walk/pedestrian.ts';
import { dressRider } from './hippie.ts';
import { ball, pipe, ring, tube, v, type Kit, type P } from './parts.ts';

export type Seat = {
  hips: P;
  // Turn of the body and lean of the back, in radians.
  yaw?: number;
  back: number;
  // Both ankles, left first, and the hands when they hold something.
  feet: [P, P];
  hands?: [P, P];
  gaze: number;
};
const thigh = 0.42, shin = 0.37, wide = 0.102;

// Bend two bones in the rider's fore-and-aft plane to reach a pedal or grip.
function reach(dy: number, dz: number, upper: number, lower: number, bend: 1 | -1) {
  const length = Math.min(Math.hypot(dy, dz), (upper + lower) * 0.998);
  const direction = Math.atan2(-dz, -dy);
  const inner = Math.acos((upper * upper + length * length - lower * lower) / (2 * upper * length));
  const fold = Math.PI - Math.acos((upper * upper + lower * lower - length * length) / (2 * upper * lower));
  return { root: direction - bend * inner, joint: bend * fold };
}

// An open-face shell in metalflake, with a cream stripe and a rubber edge.
function openFace({ physical, assemble, black, chrome }: Kit) {
  const helmet = new T.Group();
  helmet.name = 'open-face helmet';
  const centre: P = [0, 0.186, -0.008], size = [0.156, 0.163, 0.177];
  // How far down the shell comes: above the brow in front, past the ears behind.
  const rim = (turn: number) => T.MathUtils.lerp(1.13, 2.02, T.MathUtils.smoothstep(Math.abs(turn), 0.72, 1.32));
  const on = (turn: number, down: number, out = 1): P => [
    centre[0] + size[0] * out * Math.sin(turn) * Math.sin(down), centre[1] + size[1] * out * Math.cos(down), centre[2] + size[2] * out * Math.cos(turn) * Math.sin(down),
  ];
  function skin(point: (u: number, v: number) => P, across: number, along: number) {
    const shape = new T.PlaneGeometry(1, 1, across, along), p = shape.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...point(p.getX(i) + 0.5, 0.5 - p.getY(i)));
    shape.computeVertexNormals();
    return shape;
  }
  const flake = physical('#b8481c', 0.55, 0.3, { clearcoat: 1, clearcoatRoughness: 0.04, side: T.DoubleSide });
  const cream = physical('#efe5cc', 0, 0.35, { clearcoat: 1, clearcoatRoughness: 0.06, side: T.DoubleSide });
  const shell = (u: number, down: number): P => { const turn = (u * 2 - 1) * Math.PI; return on(turn, down * rim(turn)); };
  // Stripes run over the top from the brow to the nape.
  const stripe = (from: number, to: number) => skin((u, t) => {
    const x = from + (to - from) * u, angle = T.MathUtils.lerp(rim(0), -rim(Math.PI), t), out = 1.008;
    const flat = Math.sqrt(1 - (x / size[0]) ** 2);
    return [x, centre[1] + size[1] * out * flat * Math.cos(angle), centre[2] + size[2] * out * flat * Math.sin(angle)];
  }, 2, 48);
  const edge = Array.from({ length: 65 }, (_, i) => shell((i % 64) / 64, 1));
  assemble(helmet, [
    [flake, [skin(shell, 64, 28)]],
    [cream, [stripe(-0.026, 0.026), stripe(-0.044, -0.035), stripe(0.035, 0.044)]],
    [black, [
      pipe(edge, 0.0048, 8, 128),
      // The strap passes under the chin.
      pipe([[0.128, 0.1, 0.02], [0.098, 0.03, 0.045], [0.045, 0.008, 0.075], [-0.045, 0.008, 0.075], [-0.098, 0.03, 0.045], [-0.128, 0.1, 0.02]], 0.0055, 6),
    ]],
    // Press studs for a peak.
    [chrome, [...[-0.5, -0.24, 0.24, 0.5].map((turn) => ball(on(turn, rim(turn) - 0.2, 1.01), [0.0055, 0.0055, 0.0035], 10)),
      ...[-1, 1].map((s) => ball([s * 0.139, 0.112, 0.012], [0.004, 0.009, 0.009], 10))]],
  ]);
  return helmet;
}

// One hippie for every machine. They climb onto whichever is picked.
export function createRider(kit: Kit) {
  const { assemble, group } = kit;
  const pedestrian = createPedestrian(), { root: figure, joints } = pedestrian;
  figure.children[0].visible = false;
  const outfit = dressRider(pedestrian, kit);
  // The clothes above the legs, without the walker's hidden coat.
  const jeans = joints.pelvis.children.filter((part) => part instanceof T.Mesh && part.visible), upper = [joints.torso, ...jeans];
  const helmet = openFace(kit);
  joints.head.add(helmet);

  // Hands wrap the grips in both views. The sleeves are only for the view over
  // the bars, where the rider's own arms would cross the camera.
  function grips(bars: T.Object3D, at: P, sweep: number, elbow: P) {
    const sleeves = group(bars);
    for (const s of [-1, 1]) {
      const hand = group(bars, [s * at[0], at[1], at[2]]);
      // Turn local X along the grip, pointing outward.
      hand.rotation.y = s * sweep;
      const fingers = [-0.03, -0.01, 0.01, 0.03].map((x, i) =>
        new T.TorusGeometry(0.0265, 0.0098 - i * 0.0003, 10, 20, 3.7).rotateY(Math.PI / 2).rotateX(-1.35).translate(s * x, 0, 0));
      assemble(hand, [
        [outfit.skin, [
          ...fingers,
          ball([0, 0.019, -0.03], [0.047, 0.02, 0.043], 20),
          ball([s * -0.034, -0.004, -0.032], [0.016, 0.016, 0.034]),
          tube([0, 0.012, -0.05], [0, 0.016, -0.105], 0.031, 0.029, 20),
        ]],
        ...outfit.beads.map((bead, i): [T.Material, T.BufferGeometry[]] => [bead, [
          ring(0.0315, 0.0038, 8, Math.PI * 2, 28).rotateY(Math.PI / 2).translate(0, 0.0155, -0.088 - i * 0.0085),
        ]]),
      ]);
      const wrist = v([0, 0.0155, -0.106]).applyAxisAngle(new T.Vector3(0, 1, 0), s * sweep).add(v([s * at[0], at[1], at[2]]));
      const along = (t: number): P => wrist.toArray().map((c, i) => c + ((i ? elbow[i] : s * elbow[0]) - c) * t) as P;
      // Folds where the cloth gathers above the cuff.
      assemble(sleeves, [
        [outfit.shirt, [tube(along(0.08), along(1.45), 0.041, 0.064, 24), ...[0.12, 0.2, 0.3, 0.44].map((t, i) =>
          ball(along(t), [0.046 + i * 0.0025, 0.044 + i * 0.002, 0.017], 20))]],
        [outfit.skin, [tube(along(-0.06), along(0.14), 0.029, 0.033, 24)]],
      ]);
    }
    return sleeves;
  }

  const hip = new T.Vector3(), point = new T.Vector3(), up = new T.Vector3(0, 1, 0), right = new T.Vector3(1, 0, 0);
  function sit({ hips, yaw = 0, back, feet, hands, gaze }: Seat) {
    hip.set(...hips);
    for (const part of jeans) part.scale.set(1, 1, 1);
    joints.pelvis.position.copy(hip);
    joints.pelvis.rotation.set(0, yaw, 0);
    // The shoulders and then the eyes follow the road more than the hips do.
    joints.torso.rotation.set(back, -yaw * 0.25, 0);
    joints.head.rotation.set(-back * 0.9, gaze - yaw * 0.72, 0, 'YXZ');
    feet.forEach((foot, i) => {
      const s = i ? -1 : 1;
      point.set(...foot).sub(hip).applyAxisAngle(up, -yaw);
      const leg = reach(point.y, point.z, thigh, shin, 1), splay = Math.atan2(point.x - s * wide, -point.y);
      (i ? joints.rightHip : joints.leftHip).rotation.set(leg.root, 0, splay);
      (i ? joints.rightKnee : joints.leftKnee).rotation.x = leg.joint;
      (i ? joints.rightAnkle : joints.leftAnkle).rotation.set(0.12 - leg.root - leg.joint, 0, -splay);
    });
    hands?.forEach((hand, i) => {
      const s = i ? -1 : 1;
      // Work in the torso's own frame, above the hips.
      point.set(...hand).sub(hip);
      point.y -= 0.08;
      point.applyAxisAngle(right, -back);
      const arm = reach(point.y - 0.412, point.z + 0.004, 0.265, 0.262, -1);
      (i ? joints.rightShoulder : joints.leftShoulder).rotation.set(arm.root, 0, Math.atan2(point.x - s * 0.214, 0.5));
      (i ? joints.rightElbow : joints.leftElbow).rotation.x = arm.joint;
    });
  }
  // On foot, the walker's own gait moves the joints that sit() left bent.
  function stride({ phase, blend, turn, idle, still }: { phase: number; blend: number; turn: number; idle: number; still: boolean }) {
    for (const joint of Object.values(joints)) joint.rotation.set(0, 0, 0, 'XYZ');
    joints.leftShoulder.rotation.z = 0.085;
    joints.rightShoulder.rotation.z = -0.085;
    // Standing up, the shirt hangs loose over the belt.
    for (const part of jeans) part.scale.set(0.93, 1, 0.8);
    pedestrian.update({ x: 0, y: 0, z: 0, heading: 0, gaitPhase: phase, strideBlend: blend, turnRate: turn, idleTime: idle }, still);
  }
  const show = (whole: boolean) => { for (const part of upper) part.visible = whole; };
  return { figure, joints, helmet, grips, sit, stride, show, blow: outfit.blow };
}
export type Rider = ReturnType<typeof createRider>;
