import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPedestrian } from '../walk/pedestrian.ts';
import { WHEEL_RADIUS, WHEELBASE, type Bike } from './bike.ts';

type P = [number, number, number];
const v = (p: P) => new T.Vector3(...p);
const axle = WHEELBASE / 2;
const headTop: P = [0, 0.93, 0.33], headLow: P = [0, 0.74, 0.39];
const cranks: P = [0, 0.29, -0.1];
const crankLength = 0.165;
const grip: P = [0.3, 1.1, 0.185];
const hips: P = [0, 0.99, -0.27];

// A soft sky, tree line and road for the paint and metal to reflect. The map
// has no scene environment, and unlit metal would render black.
function surroundings() {
  const w = 128, h = 64, data = new Uint8Array(w * h * 4);
  const sky = new T.Color('#7fa9cf'), haze = new T.Color('#eef3f4'), trees = new T.Color('#2c3b2d'), road = new T.Color('#6d6b66');
  const tint = new T.Color();
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const up = (j + 0.5) / h * 2 - 1, turn = (i / w) * Math.PI * 2;
      const ridge = 0.1 + 0.05 * Math.sin(turn * 3) + 0.035 * Math.sin(turn * 11 + 1);
      if (up > ridge) tint.copy(haze).lerp(sky, Math.min(1, (up - ridge) * 1.7));
      else tint.copy(trees).lerp(road, T.MathUtils.smoothstep(-up, 0, 0.16));
      const glare = up > 0 ? Math.exp(-((up - 0.6) ** 2 * 30 + (Math.cos(turn) - 1) ** 2 * 12)) : 0;
      data.set([tint.r, tint.g, tint.b].map((c) => Math.min(255, (Math.sqrt(c) * 0.86 + glare) * 255)).concat(255), (j * w + i) * 4);
    }
  const map = new T.DataTexture(data, w, h);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function weave() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3f2a18';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const over = (i + j) % 2;
      const light = ctx.createLinearGradient(i * 16, j * 16, i * 16 + (over ? 0 : 16), j * 16 + (over ? 16 : 0));
      light.addColorStop(0, '#6d4a28');
      light.addColorStop(0.5, '#c79a62');
      light.addColorStop(1, '#6d4a28');
      ctx.fillStyle = light;
      ctx.fillRect(i * 16 + 1, j * 16 + 1, 14, 14);
    }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(5, 3);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function tube(from: P, to: P, radius: number, end = radius, sides = 16) {
  const a = v(from), b = v(to);
  const shape = new T.CylinderGeometry(end, radius, a.distanceTo(b), sides);
  shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  return shape.translate(...a.lerp(b, 0.5).toArray());
}
function pipe(points: P[], radius: number, sides = 12, segments = 32) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v)), segments, radius, sides);
}
function ball(at: P, scale: P, detail = 16) {
  return new T.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(...scale).translate(...at);
}
function block(at: P, size: P, turn: P = [0, 0, 0]) {
  return new T.BoxGeometry(...size).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn))).translate(...at);
}
// Wheels and rings turn in the YZ plane.
const ring = (radius: number, thickness: number, sides = 12, arc = Math.PI * 2, segments = 72) =>
  new T.TorusGeometry(radius, thickness, sides, segments, arc).rotateY(Math.PI / 2);

export function createCycle() {
  const envMap = surroundings();
  const physical = (color: string, metalness: number, roughness: number, extra: T.MeshPhysicalMaterialParameters = {}) =>
    new T.MeshPhysicalMaterial({ color, metalness, roughness, envMap, envMapIntensity: 0.9, ...extra });
  const paint = physical('#17504d', 0.35, 0.38, { clearcoat: 1, clearcoatRoughness: 0.07 });
  const cream = physical('#d9cfb6', 0.05, 0.4, { clearcoat: 0.8, clearcoatRoughness: 0.12 });
  const chrome = physical('#c9ced2', 1, 0.2);
  const alloy = physical('#8d9296', 0.95, 0.36);
  const black = physical('#17191b', 0.15, 0.5);
  const rubber = physical('#1a1a19', 0, 0.92);
  const leather = physical('#6f4223', 0, 0.56, { sheen: 0.4 });
  const glove = physical('#2a2523', 0, 0.78, { sheen: 0.6, sheenRoughness: 0.5 });
  const seam = physical('#5b4a3a', 0, 0.8);
  const jacket = physical('#b87629', 0, 0.86, { sheen: 0.7, sheenRoughness: 0.6, side: T.DoubleSide });
  const knit = physical('#1f3e55', 0, 0.95);
  const wicker = physical('#ffffff', 0, 0.8, { map: weave(), side: T.DoubleSide });
  const brass = physical('#c99c45', 1, 0.24);
  const lens = new T.MeshBasicMaterial({ color: '#fff3d4' });
  const tail = new T.MeshBasicMaterial({ color: '#d8261c' });
  const materials = [paint, cream, chrome, alloy, black, rubber, leather, glove, seam, jacket, knit, wicker, brass];

  function assemble(parent: T.Object3D, parts: [T.Material, T.BufferGeometry[]][]) {
    for (const [material, shapes] of parts) {
      const mesh = new T.Mesh(mergeGeometries(shapes.map((s) => s.index ? s.toNonIndexed() : s)), material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
  const group = (parent: T.Object3D, at: P = [0, 0, 0]) => {
    const g = new T.Group();
    g.position.set(...at);
    parent.add(g);
    return g;
  };

  const root = new T.Group();
  root.name = 'bicycle';
  // Lean about the tyres, then lift about the rear axle for a wheelie.
  const lean = group(root), rear = group(lean, [0, WHEEL_RADIUS, -axle]), frame = group(rear, [0, -WHEEL_RADIUS, axle]);

  const seat: P = [0, 0.86, -0.3];
  const stays = [-1, 1].flatMap((s) => [
    pipe([[s * 0.035, 0.3, -0.13], [s * 0.055, 0.32, -0.3], [s * 0.062, WHEEL_RADIUS, -axle]], 0.011),
    pipe([[s * 0.02, 0.62, -0.215], [s * 0.05, 0.52, -0.33], [s * 0.062, WHEEL_RADIUS, -axle]], 0.0085),
  ]);
  const spine = pipe([[0, 0.835, 0.35], [0, 0.63, 0.25], [0, 0.42, 0.1], [0, 0.31, -0.08]], 0.043, 20, 40).scale(0.82, 1, 1);
  assemble(frame, [
    [paint, [
      spine,
      tube([0, 0.3, -0.105], [0, 0.66, -0.228], 0.021),
      tube([0, 0.72, 0.397], [0, 0.95, 0.323], 0.027),
      pipe([[0, 0.7, 0.29], [0, 0.55, 0.05], [0, 0.56, -0.195]], 0.016),
      ...stays,
      ball(cranks, [0.052, 0.062, 0.075]),
    ]],
    [cream, [
      // Rear mudguard and chain guard.
      new T.CylinderGeometry(0.385, 0.385, 0.058, 48, 1, true, -0.5, 2.75).rotateZ(Math.PI / 2).translate(0, WHEEL_RADIUS, -axle),
      block([-0.068, 0.36, -0.29], [0.012, 0.055, 0.42], [0.1, 0, 0]),
    ]],
    [chrome, [
      tube([0, 0.62, -0.216], seat, 0.0135),
      tube([0, 0.655, -0.227], [0, 0.683, -0.236], 0.026),
      ...[-1, 1].map((s) => pipe([[s * 0.06, WHEEL_RADIUS, -axle], [s * 0.075, 0.6, -0.62], [s * 0.07, 0.75, -0.6]], 0.006)),
      tube([-0.1, WHEEL_RADIUS, -axle], [0.1, WHEEL_RADIUS, -axle], 0.007),
    ]],
    [black, [
      // Rack, stand and the battery seam on the spine.
      ...[-1, 1].map((s) => pipe([[s * 0.03, 0.735, -0.27], [s * 0.07, 0.755, -0.4], [s * 0.07, 0.755, -0.82], [0, 0.755, -0.86]], 0.007)),
      ...[-0.45, -0.56, -0.67, -0.78].map((z) => tube([-0.07, 0.755, z], [0.07, 0.755, z], 0.005)),
      pipe([[0.05, 0.31, -0.2], [0.09, 0.33, -0.36], [0.1, 0.36, -0.52]], 0.009),
      block([0, 0.74, -0.905], [0.075, 0.05, 0.03]),
      ...[-1, 1].map((s) => pipe([[s * 0.036, 0.75, 0.31], [s * 0.037, 0.6, 0.225], [s * 0.037, 0.45, 0.115]], 0.002, 6)),
    ]],
    [alloy, [
      ring(0.082, 0.004, 6).translate(-0.056, 0.29, -0.1),
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return tube([-0.056, 0.29, -0.1], [-0.056, 0.29 + 0.08 * Math.cos(a), -0.1 + 0.08 * Math.sin(a)], 0.007);
      }),
      tube([-0.055, 0.372, -0.1], [-0.055, 0.383, -axle], 0.003),
      tube([-0.055, 0.21, -0.1], [-0.055, 0.31, -axle], 0.003),
    ]],
    [leather, [
      ball([0, 0.885, -0.36], [0.088, 0.032, 0.095], 24),
      ball([0, 0.888, -0.26], [0.047, 0.024, 0.135], 24),
    ]],
  ]);
  const tailLamp = new T.Mesh(block([0, 0.74, -0.922], [0.06, 0.032, 0.008]), tail);
  frame.add(tailLamp);

  // Forks, bars, basket and front mudguard turn together about the head tube.
  const axis = v(headTop).sub(v(headLow)).normalize();
  const steering = group(frame, headLow);
  const front = group(steering, [-headLow[0], -headLow[1], -headLow[2]]);
  const basket = new T.CylinderGeometry(0.185, 0.145, 0.2, 4, 1, true).rotateY(Math.PI / 4).scale(1.2, 1, 0.86).translate(0, 0.9, 0.585);
  assemble(front, [
    [paint, [-1, 1].map((s) => pipe([[s * 0.03, 0.73, 0.392], [s * 0.052, 0.66, 0.415], [s * 0.056, 0.5, 0.47], [s * 0.056, WHEEL_RADIUS, axle]], 0.0135))],
    [cream, [new T.CylinderGeometry(0.385, 0.385, 0.056, 40, 1, true, -0.15, 1.95).rotateZ(Math.PI / 2).translate(0, WHEEL_RADIUS, axle)]],
    [wicker, [basket, block([0, 0.802, 0.585], [0.24, 0.008, 0.17])]],
    [leather, [
      pipe([[0.158, 1, 0.698], [-0.158, 1, 0.698], [-0.158, 1, 0.472], [0.158, 1, 0.472], [0.158, 1, 0.698]], 0.009, 8, 64),
      ...[-1, 1].map((s) => tube([s * 0.215, 1.1, 0.262], [s * 0.345, 1.1, 0.15], 0.0165)),
    ]],
    [chrome, [
      tube([0, 0.94, 0.327], [0, 1.075, 0.3], 0.0145),
      pipe([[-0.34, 1.1, 0.155], [-0.215, 1.1, 0.262], [-0.12, 1.088, 0.302], [0, 1.08, 0.308], [0.12, 1.088, 0.302], [0.215, 1.1, 0.262], [0.34, 1.1, 0.155]], 0.0112, 14, 64),
      ...[-1, 1].map((s) => pipe([[s * 0.19, 1.093, 0.29], [s * 0.235, 1.088, 0.302], [s * 0.31, 1.084, 0.235]], 0.0048)),
      tube([-0.1, WHEEL_RADIUS, axle], [0.1, WHEEL_RADIUS, axle], 0.007),
    ]],
    [black, [
      block([0, 1.118, 0.3], [0.094, 0.018, 0.062], [-0.55, 0, 0]),
      ...[-1, 1].map((s) => tube([s * 0.178, 1.093, 0.287], [s * 0.2, 1.096, 0.272], 0.0185)),
      // Cables droop from the levers and meet at the head tube.
      ...[-1, 1].map((s) => pipe([[s * 0.185, 1.092, 0.293], [s * 0.12, 1.085, 0.4], [s * 0.03, 0.99, 0.42], [s * 0.012, 0.84, 0.375]], 0.0032, 7)),
      tube([0, 0.715, 0.46], [0, 0.715, 0.5], 0.03, 0.034),
    ]],
    [brass, [
      ball([0.128, 1.115, 0.302], [0.026, 0.019, 0.026], 20),
      tube([0.128, 1.09, 0.302], [0.128, 1.102, 0.302], 0.027),
    ]],
  ]);
  const lamp = new T.Mesh(tube([0, 0.715, 0.5], [0, 0.715, 0.504], 0.029), lens);
  front.add(lamp);

  // Read the speed off the bars, as on the real thing.
  const screen = document.createElement('canvas');
  screen.width = 256;
  screen.height = 160;
  const pen = screen.getContext('2d')!;
  const readout = new T.CanvasTexture(screen);
  readout.colorSpace = T.SRGBColorSpace;
  readout.anisotropy = 4;
  const glass = new T.Mesh(new T.PlaneGeometry(0.086, 0.054), new T.MeshBasicMaterial({ map: readout }));
  // Face the rider, tilted up from the stem.
  glass.position.set(0, 1.1265, 0.2948);
  glass.rotation.set(-Math.PI / 2 - 0.55, 0, Math.PI, 'XYZ');
  front.add(glass);
  let shown = '';
  function display(speed: number, sprint: boolean) {
    const text = String(Math.round(Math.abs(speed) * 3.6));
    if (text + sprint === shown) return;
    shown = text + sprint;
    pen.fillStyle = '#0b1114';
    pen.fillRect(0, 0, 256, 160);
    pen.fillStyle = '#eef6f2';
    pen.textAlign = 'center';
    pen.textBaseline = 'alphabetic';
    pen.font = '600 108px "DIN Alternate", ui-monospace, monospace';
    pen.fillText(text, 118, 112);
    pen.font = '600 24px system-ui, sans-serif';
    pen.fillStyle = '#9fb4b1';
    pen.fillText('km/h', 214, 112);
    for (let i = 0; i < 5; i++) {
      pen.fillStyle = i < 4 ? '#8fd08a' : '#34423f';
      pen.fillRect(192 + i * 9, 24, 6, 15);
    }
    pen.fillStyle = sprint ? '#ffb648' : '#34423f';
    pen.fillRect(20, 134, 216, 6);
    readout.needsUpdate = true;
  }

  function wheel(parent: T.Object3D, at: P) {
    const spin = group(parent, at);
    const spokes = Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2, side = i % 2 ? 1 : -1, hub = a + (i % 4 < 2 ? 0.95 : -0.95);
      return tube([side * 0.026, 0.028 * Math.cos(hub), 0.028 * Math.sin(hub)], [0, 0.305 * Math.cos(a), 0.305 * Math.sin(a)], 0.0011, 0.0011, 5);
    });
    assemble(spin, [
      [rubber, [ring(WHEEL_RADIUS - 0.022, 0.022, 16), ...Array.from({ length: 60 }, (_, i) =>
        block([0, 0, 0], [0.026, 0.003, 0.007]).translate(0, WHEEL_RADIUS - 0.0015, 0).rotateX((i / 60) * Math.PI * 2))]],
      [alloy, [
        new T.CylinderGeometry(0.306, 0.306, 0.026, 72, 1, true).rotateZ(Math.PI / 2),
        ring(0.306, 0.0065, 8).translate(0.012, 0, 0), ring(0.306, 0.0065, 8).translate(-0.012, 0, 0),
        tube([-0.05, 0, 0], [0.05, 0, 0], 0.02), ring(0.028, 0.004, 6).translate(0.026, 0, 0), ring(0.028, 0.004, 6).translate(-0.026, 0, 0),
        tube([0, 0.285, 0], [0, 0.24, 0], 0.0035),
      ]],
      [chrome, spokes],
      [tail, [block([0.004, 0.21, 0], [0.008, 0.028, 0.06])]],
    ]);
    return spin;
  }
  const rearWheel = wheel(frame, [0, WHEEL_RADIUS, -axle]);
  const frontWheel = wheel(front, [0, WHEEL_RADIUS, axle]);
  assemble(rearWheel, [[black, [tube([-0.045, 0, 0], [0.045, 0, 0], 0.062, 0.062, 32)]]]);

  const crank = group(frame, cranks);
  assemble(crank, [[alloy, [-1, 1].map((s) => tube([s * 0.075, 0, 0], [s * 0.088, s * crankLength, 0], 0.012, 0.0095))]]);
  const pedals = [-1, 1].map((s) => {
    const pedal = group(crank, [s * 0.135, s * crankLength, 0]);
    assemble(pedal, [
      [black, [block([0, 0, 0.034], [0.084, 0.018, 0.014]), block([0, 0, -0.034], [0.084, 0.018, 0.014]), tube([-0.045, 0, 0], [0.045, 0, 0], 0.009)]],
      [physical('#d97b1c', 0, 0.5), [block([0, 0, 0.0415], [0.05, 0.011, 0.002]), block([0, 0, -0.0415], [0.05, 0.011, 0.002])]],
    ]);
    return pedal;
  });

  // Gloved hands wrap the grips in both views. The sleeves are only for the
  // view over the bars, where the rider's own arms would cross the camera.
  const sleeves = group(front);
  for (const s of [-1, 1]) {
    const hand = group(front, [s * grip[0], grip[1], grip[2]]);
    // Turn local X along the grip, pointing outward.
    hand.rotation.y = s * 0.71;
    const fingers = [-0.03, -0.01, 0.01, 0.03].map((x, i) =>
      new T.TorusGeometry(0.0265, 0.0098 - i * 0.0003, 10, 20, 3.7).rotateY(Math.PI / 2).rotateX(-1.35).translate(s * x, 0, 0));
    assemble(hand, [
      [glove, [
        ...fingers,
        ball([0, 0.019, -0.03], [0.047, 0.02, 0.043], 20),
        ball([s * -0.034, -0.004, -0.032], [0.016, 0.016, 0.034]),
        tube([0, 0.012, -0.05], [0, 0.016, -0.105], 0.031, 0.029, 20),
      ]],
      [seam, [
        ...[-0.03, -0.01, 0.01, 0.03].map((x) => ball([s * x, 0.031, -0.006], [0.0085, 0.006, 0.011], 10)),
        tube([0, 0.0155, -0.098], [0, 0.0165, -0.112], 0.0325, 0.0325, 20),
      ]],
    ]);
    const cuff: P = [s * 0.232, grip[1] + 0.015, 0.105];
    const elbow: P = [s * 0.27, 0.98, -0.24];
    const along = (t: number): P => cuff.map((c, i) => c + (elbow[i] - c) * t) as P;
    // Folds where the cloth gathers above the cuff.
    assemble(sleeves, [
      [jacket, [tube(along(0.08), along(1.45), 0.041, 0.064, 24), ...[0.12, 0.2, 0.3, 0.44].map((t, i) =>
        ball(along(t), [0.046 + i * 0.0025, 0.044 + i * 0.002, 0.017], 20))]],
      [knit, [tube(along(0), along(0.11), 0.036, 0.0385, 24)]],
    ]);
  }

  const rider = createPedestrian();
  const figure = rider.root;
  figure.children[0].visible = false;
  frame.add(figure);
  const { joints } = rider;
  const helmet = group(joints.head, [0, 0.215, -0.004]);
  helmet.rotation.x = -0.13;
  assemble(helmet, [
    [cream, [new T.SphereGeometry(0.146, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.53).scale(0.92, 0.98, 1.1)]],
    [black, [
      ...[-0.06, 0, 0.06].map((x) => block([x, 0.119 - Math.abs(x) * 0.42, 0.045], [0.017, 0.022, 0.1], [0.38, 0, -x * 5])),
      ring(0.137, 0.007, 8).rotateZ(Math.PI / 2).scale(0.93, 1, 1.11),
      ...[-1, 1].map((s) => pipe([[s * 0.118, -0.01, 0.01], [s * 0.1, -0.09, 0.03], [0, -0.175, 0.05]], 0.0045, 6)),
    ]],
  ]);
  // The knit hat would poke through the shell.
  joints.head.children.find((c) => c instanceof T.Group && c !== helmet)!.visible = false;

  const patch = document.createElement('canvas');
  patch.width = patch.height = 64;
  const soft = patch.getContext('2d')!;
  function glowMap(color: string) {
    const fade = soft.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, `rgba(${color},.9)`);
    fade.addColorStop(0.5, `rgba(${color},.32)`);
    fade.addColorStop(1, `rgba(${color},0)`);
    soft.clearRect(0, 0, 64, 64);
    soft.fillStyle = fade;
    soft.fillRect(0, 0, 64, 64);
    const copy = document.createElement('canvas');
    copy.width = copy.height = 64;
    copy.getContext('2d')!.drawImage(patch, 0, 0);
    return new T.CanvasTexture(copy);
  }
  const decal = (color: string, w: number, d: number, z: number, blending: T.Blending) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({
      map: glowMap(color), transparent: true, depthWrite: false, blending, polygonOffset: true, polygonOffsetFactor: -3,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.03, z);
    root.add(mesh);
    return mesh;
  };
  const contact = decal('8,14,20', 0.42, 1.75, 0, T.NormalBlending);
  contact.material.opacity = 0.62;
  const beam = decal('255,226,170', 3.2, 8, 5.2, T.AdditiveBlending);

  const target = new T.Vector3(), hip = new T.Vector3(...hips), shoulder = new T.Vector3();
  const turned = new T.Quaternion();
  const TORSO = 0.33;
  // Bend two bones in the rider's fore-and-aft plane to reach a pedal or grip.
  function reach(dy: number, dz: number, upper: number, lower: number, bend: 1 | -1) {
    const length = Math.min(Math.hypot(dy, dz), (upper + lower) * 0.998);
    const direction = Math.atan2(-dz, -dy);
    const inner = Math.acos((upper * upper + length * length - lower * lower) / (2 * upper * length));
    const fold = Math.PI - Math.acos((upper * upper + lower * lower - length * length) / (2 * upper * lower));
    return { root: direction - bend * inner, joint: bend * fold };
  }
  function pose(bike: Bike, cockpit: boolean) {
    joints.pelvis.position.copy(hip);
    joints.pelvis.rotation.set(0, 0, 0);
    joints.torso.rotation.set(TORSO, 0, 0);
    joints.head.rotation.set(-TORSO * 0.9, bike.steer * 0.7, 0);
    [joints.leftHip, joints.rightHip].forEach((thigh, i) => {
      const s = i ? -1 : 1;
      const shin = i ? joints.rightKnee : joints.leftKnee, foot = i ? joints.rightAnkle : joints.leftAnkle;
      // The crank turns forward over the top.
      const y = cranks[1] + s * crankLength * Math.cos(bike.crank) + 0.115;
      const z = cranks[2] + s * crankLength * Math.sin(bike.crank) - 0.045;
      const leg = reach(y - hips[1], z - hips[2], 0.42, 0.37, 1);
      thigh.rotation.set(leg.root, 0, s * 0.035);
      shin.rotation.x = leg.joint;
      foot.rotation.x = 0.12 - leg.root - leg.joint;
    });
    turned.setFromAxisAngle(axis, bike.steer);
    [joints.leftShoulder, joints.rightShoulder].forEach((upper, i) => {
      const s = i ? -1 : 1;
      target.set(s * (grip[0] - 0.01), grip[1] + 0.03, grip[2] - 0.075).sub(v(headLow)).applyQuaternion(turned).add(v(headLow));
      // Work in the torso's own frame, above the hips.
      shoulder.copy(target).sub(hip).sub(new T.Vector3(0, 0.08, 0)).applyAxisAngle(new T.Vector3(1, 0, 0), -TORSO);
      const arm = reach(shoulder.y - 0.412, shoulder.z + 0.004, 0.265, 0.262, -1);
      upper.rotation.set(arm.root, 0, Math.atan2(shoulder.x - s * 0.214, 0.5));
      (i ? joints.rightElbow : joints.leftElbow).rotation.x = arm.joint;
    });
    figure.visible = !cockpit;
    sleeves.visible = cockpit;
  }

  function update(bike: Bike, cockpit: boolean, sprint: boolean, phase: number) {
    root.position.set(bike.x, bike.y, bike.z);
    root.rotation.set(-bike.pitch, bike.heading, 0, 'YXZ');
    lean.rotation.z = bike.lean;
    rear.rotation.x = -bike.wheelie;
    steering.quaternion.setFromAxisAngle(axis, -bike.steer);
    rearWheel.rotation.x = frontWheel.rotation.x = bike.wheel;
    crank.rotation.x = bike.crank;
    for (const p of pedals) p.rotation.x = -bike.crank;
    pose({ ...bike, steer: -bike.steer }, cockpit);
    display(bike.speed, sprint);
    const dark = T.MathUtils.smoothstep(phase, 0.5, 1.8);
    beam.visible = dark > 0 && bike.wheelie < 0.2;
    beam.material.opacity = dark * 0.5;
    for (const m of materials) m.envMapIntensity = 0.9 - 0.38 * phase;
  }
  // Riding coordinates of a point on the machine, for the camera.
  const place = (point: P, out: T.Vector3) => {
    root.updateMatrixWorld(true);
    return out.set(...point).applyMatrix4(rear.matrixWorld);
  };
  return { root, update, place, joints };
}
export type Cycle = ReturnType<typeof createCycle>;
