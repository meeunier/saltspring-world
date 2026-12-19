import * as T from 'three';
import { readMap } from './network/read.ts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { otterMotion, otters, waterHeight } from './otter-route.ts';
import { coat } from './otter-fur.ts';
import { face } from './otter-face.ts';
import { createWake, hindPhase, paddleRate } from './otter-wake.ts';
import { spray } from './otter-splash.ts';

function contactShadow() {
  const geometry = new T.CircleGeometry(1, 24);
  const colors = [0.09, 0.05, 0.03, 0.57];
  for (let i = 1; i < geometry.attributes.position.count; i++) colors.push(0.09, 0.05, 0.03, 0);
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  const shadow = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(-0.05, 0.002, 0);
  shadow.scale.set(0.65, 0.21, 1);
  return shadow;
}

const down = new T.Vector3(0, -1, 0);
const tau = Math.PI * 2;
type Motion = ReturnType<typeof otterMotion>;

// Each control has an independent bind transform in the Blender armature.
// Apply a model-space delta to it, also used by the corneas and whiskers.
function rig(model: T.Group, index: number) {
  const skin = model.getObjectByName('Pelt') as T.SkinnedMesh;
  const nose = model.getObjectByName('Rhinarium') as T.SkinnedMesh;
  const fur = coat(skin, nose, otters[index].tone);
  const { head, light, blink, damp } = face(skin);
  model.add(head);
  const shadow = contactShadow();
  const pawShadows = new T.InstancedMesh(shadow.geometry, shadow.material, 4);
  pawShadows.boundingSphere = new T.Sphere(new T.Vector3(), 1);
  model.add(shadow, pawShadows);
  for (const mesh of [skin, nose]) mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1.2);

  const bones = skin.skeleton.bones.map((bone) => {
    bone.updateMatrix();
    bone.matrixAutoUpdate = false;
    return { bone, rest: bone.matrix.clone(), origin: bone.position.clone() };
  });
  const delta = new T.Matrix4(),
    rot = new T.Euler(),
    offset = new T.Vector3(),
    end = new T.Vector3();
  function apply(i: number) {
    const { bone, rest } = bones[i];
    bone.matrix.multiplyMatrices(delta, rest);
    bone.matrixWorldNeedsUpdate = true;
  }
  // Transform a bind-pose limb segment to the current joint endpoints.
  const axis = new T.Vector3(),
    aim = new T.Vector3(),
    q = new T.Quaternion(),
    base = new T.Matrix4();
  function segment(i: number, a: T.Vector3, b: T.Vector3) {
    const start = bones[i].origin;
    axis.subVectors(bones[i + 1].origin, start);
    aim.subVectors(b, a);
    const stretch = aim.length() / axis.length();
    base.makeRotationFromQuaternion(q.setFromUnitVectors(axis.normalize(), down));
    delta.makeRotationFromQuaternion(q.setFromUnitVectors(down, aim.normalize()));
    delta.scale(offset.set(1, stretch, 1)).multiply(base);
    delta.setPosition(offset.copy(start).applyMatrix4(delta).negate().add(a));
    apply(i);
  }

  const spine = Array.from({ length: 10 }, () => new T.Vector3());
  const hip = new T.Vector3(),
    knee = new T.Vector3(),
    foot = new T.Vector3(),
    pose = new T.Object3D();
  return (seconds: number, m: Motion, phase: number, close: boolean, jaw: T.Vector3) => {
    const { speed, wet, flight, swim } = m;
    fur(wet, close);
    damp(wet, close);
    const blinkTime = (seconds + 0.45 + 0.25 * Math.sin(seconds * 1.4)) % 4.7;
    const closing = 1 - T.MathUtils.smoothstep(Math.abs(blinkTime - 1.36), 0.018, 0.114);
    const dive =
      m.kind === 'jump'
        ? T.MathUtils.smoothstep(m.progress, 0.64, 0.84)
        : m.kind === 'swim'
          ? 1 - T.MathUtils.smoothstep(m.time, 0.27, 0.54)
          : 0;
    blink(Math.max(closing, dive));
    light.value = 1 - phase * 0.4;
    const beat = m.phase * tau;
    const idle = m.kind === 'run' ? 1 - speed - flight : 0;
    const gather = speed * (0.5 + 0.5 * Math.cos(beat));
    const climb = m.kind === 'climb' ? Math.sin(Math.PI * m.progress) : 0;
    const lift = idle * (0.062 + 0.047 * Math.sin(3 * seconds)) + 0.04 * climb + 0.054 * swim;
    const look = idle * 0.41 * Math.sin(seconds * 2.4 + 1) + swim * 0.15 * Math.sin(seconds * 2);
    const nod = 0.026 * speed * Math.sin(beat);
    // Travelling curvature through the lumbar spine and tail. Keep the
    // skull steady in a swim while the shoulders sink below the surface.
    for (let i = 0; i < 10; i++) {
      const { x, y } = bones[i].origin;
      const neck = T.MathUtils.smoothstep(x, 0.14, 0.337);
      const tail = T.MathUtils.smoothstep(-x, 0.28, 0.82);
      const wave = Math.sin(seconds * 7 + 5 * x);
      const back = Math.exp(-(((x + 0.108) / 0.243) ** 2));
      spine[i].set(
        x - Math.max(x, -0.28) * gather * 0.14,
        y +
          back * gather * 0.108 +
          neck * (lift + nod) +
          tail * (speed * (0.069 + 0.06 * Math.cos(beat + 0.6 * tail)) + 0.1 * flight) +
          swim * ((1 - neck) * (0.024 * wave - 0.038) + 0.04 * tail),
        tail * (0.066 * Math.sin(seconds * 3.7 - 2 * tail) + swim * 0.088 * wave) -
          neck * 0.08 * Math.sin(look) +
          swim * 0.016 * wave * (1 - neck),
      );
    }
    for (let i = 0; i < 10; i++) {
      const from = Math.max(0, i - 1),
        to = Math.min(9, i + 1);
      axis.subVectors(bones[to].origin, bones[from].origin);
      aim.subVectors(spine[to], spine[from]);
      if (i === 9)
        delta.makeRotationFromEuler(rot.set(0, look, 1.32 * lift + nod * 2.6 - 0.052 + 0.13 * swim, 'YXZ'));
      else delta.makeRotationFromQuaternion(q.setFromUnitVectors(axis.normalize(), aim.normalize()));
      delta.setPosition(offset.copy(bones[i].origin).applyMatrix4(delta).negate().add(spine[i]));
      apply(i);
    }
    jaw.set(0.45, 0.17, 0).applyMatrix4(delta);
    head.matrix.copy(delta);
    head.matrixWorldNeedsUpdate = true;

    shadow.visible = pawShadows.visible = m.kind === 'run';
    for (let k = 0; k < 4; k++) {
      const front = k % 2 === 0,
        sign = k < 2 ? -1 : 1;
      const i = 10 + 3 * k,
        anchor = front ? 7 : 4;
      hip.copy(bones[i].origin).add(spine[anchor]).sub(bones[anchor].origin);
      const cycle = (m.phase + (front ? 0.34 : 0.9) + sign * 0.033) % 1;
      const swing = T.MathUtils.clamp((cycle - 0.29) / 0.71, 0, 1);
      const step = 0.145 - cycle + T.MathUtils.smoothstep(swing, 0, 1);
      const paddle = swim * Math.sin(seconds * paddleRate + (front ? 0 : hindPhase) + (sign * Math.PI) / 2);
      foot.copy(bones[i + 2].origin);
      foot.x +=
        step * speed * 1.045 +
        climb * (front ? 0.086 : -0.09) +
        flight * (front ? 0.08 : -0.167) +
        swim * ((front ? -0.085 : -0.16) + 0.067 * paddle);
      foot.y +=
        speed * 0.057 * Math.sin(Math.PI * swing) +
        flight * (front ? 0.054 : 0.074) +
        climb * (front ? 0.052 : 0.017) +
        swim * (0.05 + 0.03 * paddle);
      foot.z += sign * (swim * 0.026 + (front ? -0.009 : 0.008) * gather);
      // Both climbs cross 1.34 m of water and deck. Hold the toes on
      // the lip while the shoulders rise, then reach for the next plank.
      let grip = 0;
      if (front && m.kind === 'climb') {
        const u = m.progress;
        grip = T.MathUtils.smoothstep(u, 0.34, 0.42) * (1 - T.MathUtils.smoothstep(u, 0.55, 0.706));
        const x = 0.82 - 1.34 * u,
          y = m.deckOffset + 0.132;
        const c = Math.cos(m.pitch),
          s = Math.sin(m.pitch);
        foot.x = T.MathUtils.lerp(foot.x, x * c + y * s, grip);
        foot.y = T.MathUtils.lerp(foot.y, y * c - x * s, grip);
        foot.z = T.MathUtils.lerp(foot.z, bones[i + 2].origin.z, grip);
      }
      knee.lerpVectors(hip, foot, 0.54);
      knee.x += (front ? -0.044 : 0.048) * (1 - Math.min(1, Math.abs(hip.x - foot.x) * 3.8));
      knee.z += sign * 0.008;
      segment(i, hip, knee);
      segment(i + 1, knee, foot);
      const curl =
        -0.55 * speed * Math.sin(Math.PI * swing) -
        0.58 * swim +
        0.1 * paddle +
        flight * (front ? -0.69 : -1.5);
      delta.makeRotationZ(T.MathUtils.lerp(curl, -m.pitch, grip));
      delta.setPosition(
        end
          .copy(bones[i + 2].origin)
          .applyMatrix4(delta)
          .negate()
          .add(foot),
      );
      apply(i + 2);
      pose.rotation.x = -Math.PI / 2;
      pose.position.set(foot.x + 0.02, 0.0025, foot.z);
      pose.scale.set(0.098, 0.063, 1).multiplyScalar(Math.max(0, 1.25 - foot.y * 11));
      pose.updateMatrix();
      pawShadows.setMatrixAt(k, pose.matrix);
    }
    pawShadows.instanceMatrix.needsUpdate = true;
  };
}

function individual(parent: T.Group, index: number) {
  const animal = new T.Group();
  animal.name = index ? 'River otter ' + (index + 1) : 'River otter';
  animal.userData.ignorePick = true;
  parent.add(animal);
  const forward = new T.Vector3();
  let motion = otterMotion(0, animal.position, forward, index);
  const wake = createWake();
  const splash = spray(parent);
  let update: ReturnType<typeof rig> | undefined;

  function attach(asset: T.Group) {
    animal.add(asset);
    update = rig(asset, index);
  }

  let height = waterHeight;
  function move(seconds: number, sample = waterHeight) {
    height = sample;
    motion = otterMotion(seconds, animal.position, forward, index, sample);
    animal.rotation.set(0, Math.atan2(-forward.z, forward.x), motion.pitch, 'YXZ');
    wake.swimmer.set(animal.position.x, animal.position.z, forward.x, forward.z);
    wake.impact.set(motion.entryX, motion.entryZ, motion.splash, motion.swim);
    return animal.position;
  }
  function animate(seconds: number, eye: T.Vector3, lightPhase = 0) {
    const distance = animal.position.distanceToSquared(eye);
    animal.visible = distance < 160 ** 2;
    if (!update || !animal.visible) {
      wake.clear();
      wake.impact.set(0, 0, -1, 0);
      splash(-1, 0, 0, seconds, lightPhase);
      return;
    }
    splash(motion.splash, motion.entryX, motion.entryZ, seconds, lightPhase, height);
    update(seconds + otters[index].phase, motion, lightPhase, distance < 10 ** 2, wake.jaw);
    wake.jaw.applyQuaternion(animal.quaternion).add(animal.position);
    wake.jaw.y = height(wake.jaw.x, wake.jaw.z, seconds);
    wake.trace(motion.track, seconds);
  }
  return { move, animate, attach, animal, wake, follow: () => motion.follow };
}

// Load the mesh once. SkeletonUtils gives each otter its own joints while
// sharing the vertex buffers, including the dense close-up coat.
export function riverOtters(parent: T.Group, invalidate: () => void, model?: T.Group) {
  const group = otters.map((_, i) => individual(parent, i));
  let requested = false;
  function attach(asset: T.Group) {
    for (const otter of group) otter.attach(clone(asset) as T.Group);
    invalidate();
  }
  if (model) attach(model);
  function move(seconds: number, sample = waterHeight) {
    for (const otter of group) otter.move(seconds, sample);
    return group[0].animal.position;
  }
  function animate(seconds: number, eye: T.Vector3, phase = 0) {
    if (!model && !requested && group.some((o) => o.animal.position.distanceToSquared(eye) < 160 ** 2)) {
      requested = true;
      const url = new URL('./study/river-otter.glb', import.meta.url);
      void readMap(url, (response) => response.arrayBuffer())
        .then((data) => new GLTFLoader().parseAsync(data, ''))
        .then((asset) => attach(asset.scene))
        .catch((error) => {
          console.warn('River otter model unavailable', error);
          window.setTimeout(() => { requested = false; invalidate(); }, 30000);
        });
    }
    for (const otter of group) otter.animate(seconds, eye, phase);
  }
  return {
    move,
    animate,
    mirror(eye: T.Vector3, level: number) {
      let nearest = 8, offset = 0;
      for (const { wake: { jaw, impact } } of group) {
        if (impact.w <= 0) continue;
        const d = Math.hypot(eye.x - jaw.x, eye.z - jaw.z, eye.y - level);
        if (d >= nearest) continue;
        nearest = d;
        offset = jaw.y * impact.w * (1 - T.MathUtils.smoothstep(d, 3, 8));
      }
      return offset;
    },
    wakes: group.map((o) => o.wake),
    follow: group[0].follow,
    positions: group.map((o) => o.animal.position),
  };
}
