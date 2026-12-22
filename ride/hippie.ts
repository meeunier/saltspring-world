import * as T from 'three';
import type { Pedestrian } from '../walk/pedestrian.ts';

// The rider's island wardrobe: long loose hair, rose-tinted glasses, a tie-dye
// shirt and flared jeans over the walker's joints. The walker keeps their coat.
type P = [number, number, number];
type Kit = {
  physical: (color: string, metalness: number, roughness: number, extra?: T.MeshPhysicalMaterialParameters) => T.MeshPhysicalMaterial;
  assemble: (parent: T.Object3D, parts: [T.Material, T.BufferGeometry[]][]) => void;
};

function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// A twisted cloth dyed in wedges, with pale creases where the string held.
function tieDye() {
  const n = 256;
  return paint(n, n, (ctx) => {
    const image = ctx.createImageData(n, n), tint = new T.Color(), random = seeded(77);
    const dyes = ['#5e1f57', '#a82840', '#cf6a22', '#d3a02f', '#3f7f4c', '#1d6780', '#28397a'].map((c) => new T.Color(c));
    const cloth = new T.Color('#efe6d2');
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i / n - 0.5) * 2, y = (j / n - 0.5) * 2, r = Math.hypot(x, y), a = Math.atan2(y, x);
        const wobble = 0.2 * Math.sin(a * 5 + r * 9) + 0.1 * Math.sin(a * 13 - r * 21);
        const turn = ((a / (Math.PI * 2) + r * 1.55 + wobble * 0.16) % 1 + 1) % 1 * dyes.length;
        const k = Math.floor(turn), f = turn - k;
        tint.copy(dyes[k % dyes.length]).lerp(dyes[(k + 1) % dyes.length], T.MathUtils.smoothstep(f, 0.55, 1));
        const crease = Math.max(0, Math.sin(a * 22 + r * 30 + wobble * 8)) ** 6 * 0.42 + Math.max(0, Math.sin(r * 34 + wobble * 6)) ** 8 * 0.26;
        tint.lerp(cloth, Math.min(0.6, crease + random() * 0.07));
        tint.convertLinearToSRGB();
        image.data.set([tint.r * 255, tint.g * 255, tint.b * 255, 255], (j * n + i) * 4);
      }
    ctx.putImageData(image, 0, 0);
  });
}

function strands() {
  return paint(64, 8, (ctx) => {
    const random = seeded(19);
    for (let i = 0; i < 64; i++) {
      const v = Math.round(150 + random() * 105);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(i, 0, 1, 8);
    }
  });
}

function headband() {
  return paint(256, 32, (ctx) => {
    ctx.fillStyle = '#8f2f2a';
    ctx.fillRect(0, 0, 256, 32);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? '#e4b457' : '#2d7d83';
      ctx.beginPath();
      ctx.moveTo(i * 16, 16);
      ctx.lineTo(i * 16 + 8, 5);
      ctx.lineTo(i * 16 + 16, 16);
      ctx.lineTo(i * 16 + 8, 27);
      ctx.fill();
    }
    ctx.fillStyle = '#efe0be';
    ctx.fillRect(0, 1, 256, 2);
    ctx.fillRect(0, 29, 256, 2);
  });
}

// Project the dye flat onto the front and back, as if tied on a table.
function flat(shape: T.BufferGeometry, scale: number, y: number) {
  const pos = shape.getAttribute('position'), uv = shape.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) * scale, 0.5 + (pos.getY(i) - y) * scale);
  return shape;
}

const crown = 0.178;
// One lock from the centre parting, over the scalp and down past the shoulders.
function lock(random: () => number, side: number, bearing: number, length: number): T.Vector3[] {
  const s = Math.sin(bearing), c = Math.cos(bearing);
  const lift = 1 + random() * 0.07;
  const points: T.Vector3[] = [];
  const part = 0.062 * c - 0.012;
  for (const t of [0, 0.3, 0.62, 0.95]) {
    const down = t * 1.62;
    points.push(new T.Vector3(
      side * (0.004 + 0.106 * lift * s * Math.sin(down)),
      crown + 0.128 * lift * Math.cos(down),
      part * (1 - Math.sin(down)) + (0.112 * lift * c * Math.sin(down) - 0.004),
    ));
  }
  // Behind the ears it falls down the back, which leans away under the head.
  // In front it follows the jaw and rests on the chest.
  const ahead = c > 0.12, wave = random() * 6, body = 0.007 + random() * 0.009;
  const spread = side * (ahead ? 0.108 + random() * 0.024 : 0.004 + 0.138 * s * (0.35 + 0.65 * s) + (random() - 0.5) * 0.03);
  for (const t of [0.18, 0.36, 0.54, 0.72, 0.88, 1]) {
    const y = 0.12 - t * length, below = Math.max(0, 0.03 - y);
    const z = ahead ? 0.055 + 0.05 * Math.min(1, t * 2.4) - below * 0.12 : -0.122 - random() * 0.012 - below * 0.33;
    points.push(new T.Vector3(
      T.MathUtils.lerp(points[3].x, spread, Math.min(1, t * 1.9)) + body * Math.sin(wave + t * 11),
      y,
      T.MathUtils.lerp(points[3].z, z, Math.min(1, t * 2.1)) + body * Math.cos(wave + t * 9),
    ));
  }
  return points;
}

export function hairstyle(count = 210, sides = 5, steps = 14) {
  const random = seeded(1967);
  const position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], loose: number[] = [], index: number[] = [];
  const dark = new T.Color('#4a2a13'), light = new T.Color('#c08a4c'), tint = new T.Color();
  const point = new T.Vector3(), tangent = new T.Vector3(), across = new T.Vector3(), out = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    // Leave the face open between the parting and the cheekbones.
    const bearing = 0.92 + ((i >> 1) / (count / 2)) * (Math.PI - 0.92) + (random() - 0.5) * 0.05;
    const curve = new T.CatmullRomCurve3(lock(random, side, bearing, 0.33 + random() * 0.13));
    const width = (0.012 + random() * 0.008) * Math.sqrt(210 / count), sun = random(), sway = i + random() * 0.05, start = position.length / 3;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      curve.getPoint(t, point);
      curve.getTangent(t, tangent);
      out.set(point.x, (point.y - crown) * 0.4, point.z).normalize();
      across.crossVectors(tangent, out).normalize();
      out.crossVectors(across, tangent).normalize();
      const w = width * Math.min(1, 0.5 + t * 3) * (1 - T.MathUtils.smoothstep(t, 0.72, 1) * 0.88);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
        position.push(point.x + across.x * w * x + out.x * w * 0.5 * y, point.y + across.y * w * x + out.y * w * 0.5 * y, point.z + across.z * w * x + out.z * w * 0.5 * y);
        const n = across.clone().multiplyScalar(x * 0.7).addScaledVector(out, y).normalize();
        normal.push(n.x, n.y, n.z);
        uv.push(sun * 5 + k / sides * 0.5, t);
        // Sun-bleached towards the ends, darker underneath.
        tint.copy(dark).lerp(light, T.MathUtils.clamp(0.14 + sun * 0.5 + t * 0.45, 0, 1)).multiplyScalar(0.72 + 0.28 * y);
        color.push(tint.r, tint.g, tint.b);
        loose.push(T.MathUtils.smoothstep(t, 0.42, 1), sway, side);
        if (j < steps && k < sides) {
          const p = start + j * (sides + 1) + k, q = p + sides + 1;
          index.push(p, q, p + 1, p + 1, q, q + 1);
        }
      }
    }
  }
  const shape = new T.BufferGeometry();
  shape.setIndex(index);
  shape.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  shape.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  shape.setAttribute('loose', new T.Float32BufferAttribute(loose, 3));
  return shape;
}

export function dressRider({ joints }: Pedestrian, { physical, assemble }: Kit) {
  // Phones draw fewer, thicker locks.
  const few = matchMedia('(pointer: coarse)').matches;
  const dye = tieDye();
  const shirt = physical('#ffffff', 0, 0.9, { map: dye, sheen: 0.35, sheenRoughness: 0.7, side: T.DoubleSide });
  const skin = physical('#cf9c78', 0, 0.62, { sheen: 0.25, sheenRoughness: 0.5 });
  const lips = physical('#a9604f', 0, 0.55);
  const ink = physical('#20262a', 0, 0.3);
  const denim = physical('#54708c', 0, 0.92, { side: T.DoubleSide });
  const braid = physical('#ffffff', 0, 0.85, { map: headband() });
  const wire = physical('#d9b05a', 1, 0.22);
  const suede = physical('#7b4f2c', 0, 0.9);
  const petal = physical('#f4efe2', 0, 0.8, { side: T.DoubleSide });
  const beads = ['#2d8c93', '#c9552f', '#e2b84e'].map((c) => physical(c, 0, 0.35));
  // Tinted, not opaque: the eyes stay visible behind the rose glass.
  const rose = physical('#f0608a', 0, 0.06, { transparent: true, opacity: 0.6, depthWrite: false, clearcoat: 1, side: T.DoubleSide });
  const mane = physical('#ffffff', 0, 0.52, { map: strands(), vertexColors: true, side: T.DoubleSide, sheen: 0.5, sheenRoughness: 0.4 });
  const wind = { value: new T.Vector3() };
  mane.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind;
    shader.vertexShader = 'attribute vec3 loose; uniform vec3 wind;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      // x: airflow, y: time, z: lean. Each lock moves as one in its own small gust.
      float free = loose.x * loose.x;
      float gust = sin(wind.y * 5.3 + loose.y * 2.4) * .5 + sin(wind.y * 8.7 + loose.y * 1.3) * .28;
      transformed.z -= free * wind.x * (.15 + .05 * gust);
      transformed.y += free * wind.x * (.075 + .03 * gust);
      transformed.x += free * (wind.x * .035 * gust * loose.z + wind.z);`,
    );
  };

  // Keep the joints and swap what hangs from them.
  const { torso, head, pelvis } = joints;
  const limbs = new Set<T.Object3D>([torso, head, joints.leftShoulder, joints.rightShoulder, joints.leftHip, joints.rightHip]);
  for (const part of [torso, head]) for (const child of part.children) if (!limbs.has(child)) child.visible = false;
  for (const child of pelvis.children) if (!limbs.has(child)) child.visible = false;
  for (const joint of [joints.leftShoulder, joints.rightShoulder, joints.leftElbow, joints.rightElbow,
    joints.leftHip, joints.rightHip, joints.leftKnee, joints.rightKnee])
    for (const child of joint.children) if (child instanceof T.Mesh) child.visible = false;

  const lathe = (points: [number, number][], sx: number, sz: number) =>
    new T.LatheGeometry(new T.CatmullRomCurve3(points.map(([r, y]) => new T.Vector3(r, y, 0))).getPoints(28).map((p) => new T.Vector2(p.x, p.y)), 40).scale(sx, 1, sz);
  assemble(torso, [
    [shirt, [
      flat(lathe([[0.168, -0.15], [0.158, -0.08], [0.15, 0.04], [0.16, 0.2], [0.172, 0.33], [0.158, 0.405], [0.105, 0.45], [0.066, 0.468]], 1.12, 0.76), 1.75, 0.2),
    ]],
    [skin, [new T.CylinderGeometry(0.048, 0.062, 0.1, 20).translate(0, 0.475, 0.004)]],
    // A long string of beads with a peace sign.
    ...beads.map((bead, k): [T.Material, T.BufferGeometry[]] => [bead, Array.from({ length: 48 }, (_, i) => i).filter((i) => i % 3 === k).map((i) => {
      const a = (i / 48) * Math.PI * 2, drop = (1 + Math.cos(a)) / 2;
      return new T.SphereGeometry(0.0062, 8, 6).translate(Math.sin(a) * (0.082 + 0.012 * drop), 0.445 - 0.2 * drop ** 1.5, 0.004 + (drop > 0.25 ? 0.1 + 0.032 * Math.sin(drop * 2.6) : -0.06 + drop * 0.64));
    })]),
    [wire, [
      new T.TorusGeometry(0.026, 0.0034, 8, 32).translate(0, 0.214, 0.14),
      new T.CylinderGeometry(0.0028, 0.0028, 0.052, 8).translate(0, 0.214, 0.14),
      ...[-1, 1].map((s) => new T.CylinderGeometry(0.0028, 0.0028, 0.026, 8).translate(0, -0.013, 0).rotateZ(s * 0.78).translate(0, 0.214, 0.14)),
    ]],
  ]);
  assemble(pelvis, [
    [denim, [lathe([[0.02, -0.085], [0.12, -0.078], [0.15, -0.02], [0.147, 0.07], [0.142, 0.1]], 1.14, 0.86)]],
    [suede, [new T.CylinderGeometry(0.15, 0.152, 0.036, 32, 1, true).scale(1.14, 1, 0.86).translate(0, 0.07, 0)]],
  ]);

  // A softer face than the walker's, since the chase view can swing around it.
  const face = new T.SphereGeometry(0.112, 40, 30);
  const p = face.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 0.112, jaw = T.MathUtils.smoothstep(-y, 0.05, 1);
    const front = Math.max(0, p.getZ(i) / 0.112);
    p.setXYZ(i, p.getX(i) * (0.88 - 0.3 * jaw), p.getY(i) * (1.12 + 0.1 * jaw), p.getZ(i) * (0.98 - 0.12 * jaw) + 0.016 * jaw * front);
  }
  face.computeVertexNormals();
  const eyes = [-1, 1].map((s): P => [s * 0.037, 0.176, 0.112]);
  assemble(head, [
    [skin, [
      face.translate(0, 0.166, 0.004),
      ...[-1, 1].map((s) => new T.SphereGeometry(0.024, 12, 10).scale(0.5, 1.15, 0.8).translate(s * 0.098, 0.158, -0.002)),
      new T.SphereGeometry(0.0135, 16, 12).scale(0.95, 0.85, 1).translate(0, 0.143, 0.123),
      new T.CylinderGeometry(0.0055, 0.0105, 0.044, 12).rotateX(-0.24).translate(0, 0.165, 0.115),
    ]],
    [lips, [new T.TorusGeometry(0.021, 0.0042, 8, 20, 1.9).rotateZ(-Math.PI / 2 - 0.95).scale(1, 0.62, 1).translate(0, 0.123, 0.1)]],
    [ink, eyes.map(([x, y]) => new T.SphereGeometry(0.0088, 12, 10).translate(x, y, 0.098))],
    [braid, [new T.CylinderGeometry(0.1275, 0.1305, 0.024, 56, 1, true).scale(0.93, 1, 1).rotateX(-0.14).translate(0, 0.226, -0.006)]],
    [suede, [-1, 1].map((s) => new T.BoxGeometry(0.012, 0.13, 0.003).rotateX(0.22).rotateZ(s * 0.16).translate(s * 0.014, 0.146, -0.158))],
    // A daisy tucked into the band.
    [petal, Array.from({ length: 9 }, (_, i) => new T.SphereGeometry(0.0095, 8, 6).scale(1, 0.34, 0.6).translate(0.0145, 0, 0).rotateY((i / 9) * Math.PI * 2).rotateZ(-1.35).translate(0.119, 0.232, 0.042))],
    [beads[2], [new T.SphereGeometry(0.0072, 10, 8).translate(0.1215, 0.233, 0.042)]],
    [wire, [
      ...eyes.map((e) => new T.TorusGeometry(0.0285, 0.0017, 8, 40).translate(...e)),
      new T.TorusGeometry(0.0105, 0.0016, 6, 14, Math.PI).translate(0, 0.18, 0.114),
      ...[-1, 1].map((s) => new T.TubeGeometry(new T.CatmullRomCurve3([
        new T.Vector3(s * 0.0655, 0.18, 0.111), new T.Vector3(s * 0.091, 0.18, 0.07), new T.Vector3(s * 0.106, 0.176, 0.005), new T.Vector3(s * 0.105, 0.156, -0.02),
      ]), 14, 0.0017, 6)),
    ]],
  ]);
  const lenses = new T.Mesh(new T.CircleGeometry(0.028, 32), rose);
  lenses.position.set(...eyes[0]);
  const other = lenses.clone();
  other.position.set(...eyes[1]);
  head.add(lenses, other);
  const hair = new T.Mesh(few ? hairstyle(130, 4, 10) : hairstyle(), mane);
  hair.name = 'long hair';
  hair.castShadow = hair.receiveShadow = true;
  // The breeze moves the ends outside the bounds of the resting shape.
  hair.frustumCulled = false;
  head.add(hair);

  for (const s of [1, -1]) {
    const shoulder = s > 0 ? joints.leftShoulder : joints.rightShoulder, elbow = s > 0 ? joints.leftElbow : joints.rightElbow;
    const hip = s > 0 ? joints.leftHip : joints.rightHip, knee = s > 0 ? joints.leftKnee : joints.rightKnee;
    assemble(shoulder, [[shirt, [
      flat(new T.SphereGeometry(0.066, 24, 18).scale(0.92, 0.98, 0.95).translate(-s * 0.012, -0.006, 0), 1.75, 0.02),
      flat(new T.CylinderGeometry(0.059, 0.055, 0.265, 24, 6).translate(0, -0.132, 0), 1.75, -0.1),
      flat(new T.SphereGeometry(0.055, 20, 14).translate(0, -0.265, 0), 1.75, -0.1),
    ]]]);
    assemble(elbow, [
      [shirt, [flat(new T.CylinderGeometry(0.055, 0.052, 0.15, 24, 4, true).translate(0, -0.075, 0), 1.75, 0.1)]],
      [skin, [new T.CylinderGeometry(0.036, 0.027, 0.2, 20).translate(0, -0.15, 0)]],
      ...beads.map((bead, k): [T.Material, T.BufferGeometry[]] => [bead, [new T.TorusGeometry(0.03, 0.0036, 6, 20).rotateX(Math.PI / 2).translate(0, -0.222 - k * 0.0078, 0)]]),
    ]);
    assemble(hip, [[denim, [
      new T.SphereGeometry(0.086, 24, 16),
      new T.CylinderGeometry(0.085, 0.066, 0.42, 24).translate(0, -0.21, 0),
      new T.SphereGeometry(0.066, 20, 14).translate(0, -0.42, 0),
    ]]]);
    assemble(knee, [
      [denim, [lathe([[0.066, 0], [0.06, -0.08], [0.062, -0.17], [0.078, -0.27], [0.104, -0.372]], 0.92, 1.12)]],
      [braid, [new T.CylinderGeometry(0.1, 0.106, 0.026, 32, 1, true).scale(0.93, 1, 1.13).translate(0, -0.357, 0)]],
    ]);
  }
  let blown = 0;
  return {
    shirt,
    skin,
    beads,
    materials: [shirt, skin, lips, ink, denim, braid, wire, suede, petal, rose, mane, ...beads],
    // Speed in m/s, seconds and lean in radians.
    blow(speed: number, seconds: number, lean: number, dt: number) {
      blown += (Math.min(1, Math.max(0, speed) / 8) - blown) * (1 - Math.exp(-2.5 * dt));
      wind.value.set(0.06 + blown * 0.94, seconds, -lean * 0.12);
    },
  };
}
