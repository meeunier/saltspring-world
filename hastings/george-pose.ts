import * as T from 'three';
import { cycle, georgeAt, stride, track } from './george-path.ts';

type Pose = ReturnType<typeof georgeAt>;
export const scale = 0.81;
export const centre = 0.108;
const tau = Math.PI * 2;

// Place the toe at a fixed point on the path for the entire support phase.
// Each hind paw leads the forepaw on the same side by a quarter cycle.
function footprint(p: Pose, front: boolean, side: number) {
  const phase = (side > 0 ? 0.125 : 0.625) + (front ? 0.25 : 0);
  const step = p.step;
  const next = Math.floor(step - phase + 0.5) + phase;
  // Lift before reaching forward, then lower onto the same footprint.
  const u = T.MathUtils.smoothstep(step - next, -0.16, 0.16);
  const lift = T.MathUtils.smoothstep(step - next, -0.208, 0.208);
  const lead = front ? 0.17 : -0.163;
  const spread = side * (front ? 0.042 : 0.052);
  const contact = (s: number) => {
    const target = track(s * stride + lead);
    return new T.Vector3(
      target.x + spread * Math.cos(target.yaw),
      0,
      target.z - spread * Math.sin(target.yaw),
    );
  };
  const start = T.MathUtils.clamp(next - 0.5, p.from, p.to);
  const end = T.MathUtils.clamp(next + 0.5, p.from, p.to);
  const foot = contact(start).lerp(contact(end), u);
  foot.x -= p.x;
  foot.z -= p.z;
  foot.applyAxisAngle(T.Object3D.DEFAULT_UP, -p.yaw);

  foot.y = 0.032 * 4 * lift * (1 - lift) * Math.sqrt(end - start);
  foot.z += centre;
  return foot.divideScalar(scale);
}

// Solve the elbow or knee in the vertical plane of the leg. The hock
// folds in the opposite direction to the elbow.
function leg(upper: T.Bone, front: boolean) {
  const lower = upper.children[0] as T.Bone;
  const ankle = lower.children[0] as T.Bone;
  const paw = ankle.children[0] as T.Bone;
  const toe = paw.children[0] as T.Bone;
  const a = lower.position.length(),
    b = ankle.position.length();

  const upperAxis = lower.position.clone().normalize(),
    lowerAxis = ankle.position.clone().normalize();
  const rest = paw.position.clone();
  return (foot: T.Vector3) => {
    // The shoulder blade slides along the ribs as the foreleg reaches.
    const reach = foot.z - (front ? 0.343 : -0.068);
    upper.position.z += reach * (front ? 0.38 : 0.2);
    upper.position.y -= reach * reach * 0.46;
    const start = upper.position.clone();
    const parent = new T.Quaternion();
    for (let b = upper.parent; b && (b as T.Bone).isBone; b = b.parent) {
      start.applyQuaternion(b.quaternion).add(b.position);
      parent.premultiply(b.quaternion);
    }
    const lift = foot.y;
    const pitch = lift * 8;
    const roll = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), pitch);
    const heel = foot.clone();
    heel.y += front ? 0.035 : 0.036;
    heel.z -= toe.position.z;
    const flex = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -reach * 2.1 - lift * 4);
    const end = heel.clone().sub(rest.clone().applyQuaternion(flex));
    const delta = end.clone().sub(start);
    const distance = delta.length();
    const along = Math.min(a, (a * a - b * b + distance * distance) / (2 * distance));
    const bend = Math.sqrt(Math.max(0, a * a - along * along));
    const axis = delta.normalize();
    const across = new T.Vector3(0, axis.z, -axis.y).normalize();
    const first = axis.multiplyScalar(along).addScaledVector(across, front ? -bend : bend);
    const second = end.sub(start).sub(first);
    const q1 = new T.Quaternion().setFromUnitVectors(upperAxis, first.clone().normalize());
    const q2 = new T.Quaternion().setFromUnitVectors(lowerAxis, second.clone().normalize());
    upper.quaternion.copy(parent.invert()).multiply(q1);
    lower.quaternion.copy(q1).invert().multiply(q2);
    ankle.position.copy(second).applyQuaternion(q2.invert());
    ankle.quaternion.copy(q2).multiply(flex);
    paw.quaternion.copy(flex.invert()).multiply(roll);
  };
}

export function georgePose(model: T.Group, body: T.SkinnedMesh, seated: T.AnimationClip) {
  const bone = (name: string) => body.skeleton.getBoneByName(name)!;
  const bones = body.skeleton.bones;
  const snapshot = () => bones.map((b) => ({ position: b.position.clone(), rotation: b.quaternion.clone() }));
  const rest = snapshot();
  const mixer = new T.AnimationMixer(model);
  mixer.clipAction(seated).play();
  mixer.update(0);
  const sit = snapshot();
  mixer.stopAllAction();
  const legs = ['frontUprL', 'frontUprR', 'rearUprL', 'rearUprR'].map((name, i) => ({
    pose: leg(bone(name), i < 2),
    front: i < 2,
    side: i % 2 === 0 ? 1 : -1,
  }));
  return (p: Pose) => {
    bones.forEach((b, i) => {
      b.position.copy(rest[i].position);
      b.quaternion.copy(rest[i].rotation);
    });
    const beat = (tau * p.distance) / stride;
    const time = (tau * p.t) / cycle;
    const breath = 0.003 * Math.sin(17 * time);
    const root = bone('root');
    root.position.x += 0.008 * Math.sin(beat) * p.walk;
    root.position.y += breath - 0.014 + 0.005 * Math.sin(2 * beat) * p.walk;
    bone('spine_04').position.y -= 0.021 * p.inspect;
    const chest = bone('chest');
    chest.position.y -= 0.016 + 0.016 * p.inspect;
    chest.position.x -= 0.014 * Math.sin(beat) * p.walk;
    // Let the neck pivot at the chest when he investigates the ground.
    const neck = bone('neck2');
    neck.position.applyAxisAngle(new T.Vector3(1, 0, 0), 0.27 + 0.18 * p.inspect);
    neck.rotateX(0.23 + 0.39 * p.inspect);
    bone('head').rotateX(-0.12 + 0.11 * p.inspect);
    bone('tail1').rotateX(-1.18 + 0.21 * p.walk + 0.08 * Math.sin(5 * time));
    bone('tail2').rotateX(0.04);
    bone('tail3').rotateX(0.19);
    // Evaluate leg targets in unscaled model coordinates.
    for (const l of legs) l.pose(footprint(p, l.front, l.side));
    if (p.sit > 0)
      bones.forEach((b, i) => {
        b.position.lerp(sit[i].position, p.sit);
        b.quaternion.slerp(sit[i].rotation, p.sit);
      });
    // The hind feet step under the body as he sits.
    const fold = p.sit * (1 - p.sit);
    for (const side of ['L', 'R']) {
      bone('rearUpr' + side).position.y += 0.126 * fold;
      bone('frontUpr' + side).position.y -= 0.04 * fold;
    }
    const look = (a: number, b: number) =>
      T.MathUtils.smoothstep(p.t, a, a + 0.85) - T.MathUtils.smoothstep(p.t, b, b + 1.2);
    const head = bone('head');
    head.rotateY(
      0.22 * p.sit +
        0.16 * p.walk +
        0.52 * look(3.8, 6.6) -
        0.63 * look(25.1, 28.1) +
        0.8 * look(41, 46.5) -
        0.36 * look(59.5, 62.4) +
        0.06 * Math.sin(time * 9),
    );
    head.rotateX(-0.16 * p.sit + 0.04 * Math.sin(time * 13));
    head.position.y += breath * p.sit;
    const flick = (start: number) =>
      T.MathUtils.smoothstep(p.t, start, start + 0.13) -
      T.MathUtils.smoothstep(p.t, start + 0.16, start + 0.55);
    bone('earL_01').rotateZ(-0.32 * (flick(3.65) + flick(42.2)));
    bone('earR_01').rotateZ(0.29 * (flick(18.1) + flick(47.7) + flick(61.6)));
    bone('tail2').rotateY(0.29 * Math.sin(7 * time) * (1 - p.sit));
    bone('tail3').rotateY(0.22 * Math.sin(7 * time - 0.6));
    bone('tail4').rotateY(0.26 * Math.sin(11 * time - 1.1));
  };
}
