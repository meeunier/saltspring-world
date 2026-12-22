import * as T from 'three';
import { machines } from './bike.ts';
import type { Machine } from './cycle.ts';
import { ball, block, pillow, pipe, ring, tube, v, type Kit, type P } from './parts.ts';
import type { Rider } from './rider.ts';

// A 1972 T120R: oil-bearing frame, conical hubs, slim
// tank in gold and white, high bars and a pair of clocks.
const { base, radius: R } = machines.bonneville;
const W = base / 2;
const headLow: P = [0, 0.77, 0.47], headTop: P = [0, 0.93, 0.39];
const grip: P = [0.35, 1.095, 0.235];
const kmh = 3.6, redline = 7000;
// Road speed at the red line in each of the four gears.
const gears = [52, 84, 122, 170];

function tankPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#b5802a';
  pen.fillRect(0, 0, 1024, 512);
  // A white flash on each flank, edged in black. Its nose points forward.
  for (const [x, dir] of [[512, -1], [0, 1], [1024, 1]]) {
    const flash = new Path2D();
    flash.moveTo(x + dir * 205, 232);
    flash.bezierCurveTo(x + dir * 120, 168, x - dir * 40, 176, x - dir * 215, 236);
    flash.bezierCurveTo(x - dir * 90, 262, x + dir * 60, 318, x + dir * 205, 232);
    pen.fillStyle = '#f1ece0';
    pen.strokeStyle = '#17150f';
    pen.lineWidth = 7;
    pen.fill(flash);
    pen.stroke(flash);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function dial(numbers: string[], unit: string, red = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#121415';
  pen.fillRect(0, 0, 256, 256);
  pen.translate(128, 128);
  pen.strokeStyle = pen.fillStyle = '#efeee6';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  const steps = (numbers.length - 1) * 4;
  for (let i = 0; i <= steps; i++) {
    const a = ((-135 + (270 * i) / steps) * Math.PI) / 180, major = i % 4 === 0;
    pen.strokeStyle = i / steps > red ? '#d8412f' : '#efeee6';
    pen.lineWidth = major ? 5 : 2.5;
    pen.beginPath();
    pen.moveTo(Math.sin(a) * 114, -Math.cos(a) * 114);
    pen.lineTo(Math.sin(a) * (major ? 95 : 103), -Math.cos(a) * (major ? 95 : 103));
    pen.stroke();
    if (major) { pen.font = '600 24px system-ui, sans-serif'; pen.fillText(numbers[i / 4], Math.sin(a) * 74, -Math.cos(a) * 74); }
  }
  pen.font = '600 17px system-ui, sans-serif';
  pen.fillText(unit, 0, 46);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshBasicMaterial({ map });
}

export function createBonneville(kit: Kit, rider: Rider): Machine {
  const { physical, assemble, group, decal, chrome, alloy, black, rubber, lens, tail } = kit;
  const polished = physical('#d3d6d8', 1, 0.13);
  const cast = physical('#a5a8a8', 0.75, 0.52);
  const gold = physical('#b5802a', 0.5, 0.3, { clearcoat: 1, clearcoatRoughness: 0.05 });
  const white = physical('#f1ece0', 0, 0.32, { clearcoat: 1, clearcoatRoughness: 0.05 });
  const tank = physical('#ffffff', 0.35, 0.3, { map: tankPaint(), clearcoat: 1, clearcoatRoughness: 0.04 });
  const vinyl = physical('#1b1a1a', 0, 0.62);
  const amber = physical('#e2821f', 0, 0.25, { clearcoat: 1 });
  const both = <A,>(make: (s: number) => A) => [-1, 1].map(make);

  const root = new T.Group();
  root.name = 'motorcycle';
  const lean = group(root), rear = group(lean, [0, R, -W]), frame = group(rear, [0, -R, W]);
  const fins = (y: number, count: number, w: number, d: number, z = 0.07) => Array.from({ length: count }, (_, i) => pillow([0, y + i * 0.0155, z], [w, 0.0075, d], 0.3, 20));
  assemble(frame, [
    [black, [
      // The fat spine carries the oil. Two tubes cradle the engine.
      pipe([[0, 0.86, 0.41], [0, 0.82, 0.2], [0, 0.78, -0.05], [0, 0.66, -0.2]], 0.042, 16),
      tube(headLow, headTop, 0.034),
      ...both((s) => pipe([[s * 0.03, 0.79, 0.445], [s * 0.075, 0.55, 0.36], [s * 0.1, 0.3, 0.27], [s * 0.115, 0.215, 0.12], [s * 0.12, 0.215, -0.15], [s * 0.125, 0.34, -0.29], [s * 0.125, 0.62, -0.27], [s * 0.115, 0.745, -0.4], [s * 0.11, 0.755, -0.78]], 0.0145, 10, 64)),
      ...both((s) => tube([s * 0.095, R, -0.25], [s * 0.095, R, -W - 0.03], 0.016, 0.0135)),
      ...both((s) => pillow([s * 0.128, 0.55, -0.215], [0.035, 0.2, 0.2], 0.4, 24)),
      // Footrests, side stand and chain guard.
      ...both((s) => tube([s * 0.13, 0.29, -0.06], [s * 0.27, 0.3, -0.06], 0.015)),
      pipe([[0.12, 0.22, -0.02], [0.17, 0.21, -0.14], [0.19, 0.2, -0.26]], 0.009),
      block([0.105, 0.47, -0.46], [0.028, 0.03, 0.34], [-0.1, 0, 0]),
      ...both((s) => tube([s * 0.071, 0.605, -0.1], [s * 0.071, 0.605, -0.15], 0.04, 0.04, 24)),
    ]],
    [tank, [pillow([0, 0.845, 0.155], [0.245, 0.17, 0.5], 0.78, 72).applyMatrix4(new T.Matrix4().makeRotationX(0.03))]],
    [vinyl, [
      pillow([0, 0.815, -0.36], [0.235, 0.095, 0.66], 0.36, 48),
      ...Array.from({ length: 13 }, (_, i) => tube([-0.092, 0.8625, -0.12 - i * 0.04], [0.092, 0.8625, -0.12 - i * 0.04], 0.0032, 0.0032, 6)),
    ]],
    [cast, [
      pillow([0, 0.36, 0.06], [0.19, 0.24, 0.3], 0.5), pillow([0, 0.38, -0.12], [0.19, 0.22, 0.26], 0.5),
      ...both((s) => tube([s * 0.066, 0.44, 0.07], [s * 0.066, 0.6, 0.07], 0.049, 0.049, 24)),
      ...fins(0.475, 9, 0.262, 0.17), ...fins(0.62, 5, 0.27, 0.19),
      // Twin carburettors.
      ...both((s) => tube([s * 0.071, 0.605, -0.03], [s * 0.071, 0.605, -0.1], 0.021)),
      ...both((s) => tube([s * 0.071, 0.555, -0.066], [s * 0.071, 0.665, -0.066], 0.018)),
    ]],
    [polished, [
      // Timing cover on the right, long primary cover on the left.
      pillow([-0.11, 0.35, 0.08], [0.07, 0.17, 0.21], 0.72), ball([-0.137, 0.41, 0.075], [0.016, 0.03, 0.035]), pillow([-0.108, 0.37, -0.13], [0.06, 0.17, 0.2], 0.62),
      pillow([0.118, 0.345, -0.02], [0.07, 0.19, 0.42], 0.62),
      // Rocker boxes and their caps.
      ...[0.005, 0.135].map((z) => tube([-0.115, 0.705, z], [0.115, 0.705, z], 0.026)),
    ]],
    [chrome, [
      ...[0.005, 0.135].flatMap((z) => both((s) => tube([s * 0.115, 0.705, z], [s * 0.125, 0.705, z], 0.019, 0.019, 6))),
      ...both((s) => pipe([[s * 0.066, 0.645, 0.15], [s * 0.085, 0.65, 0.24], [s * 0.125, 0.55, 0.325], [s * 0.15, 0.38, 0.315], [s * 0.16, 0.27, 0.2], [s * 0.165, 0.245, 0], [s * 0.168, 0.25, -0.28]], 0.0205, 16, 64)),
      ...both((s) => tube([s * 0.168, 0.25, -0.27], [s * 0.18, 0.285, -0.44], 0.022, 0.044, 28)),
      ...both((s) => tube([s * 0.18, 0.285, -0.44], [s * 0.19, 0.315, -0.86], 0.044, 0.044, 28)),
      ...both((s) => tube([s * 0.19, 0.315, -0.86], [s * 0.194, 0.325, -0.98], 0.044, 0.02, 28)),
      // Rear springs, grab rail and seat trim.
      ...both((s) => tube([s * 0.135, 0.7, -0.52], [s * 0.125, 0.37, -0.68], 0.014)),
      ...both((s) => Array.from({ length: 12 }, (_, i) => {
        const t = 0.1 + i * 0.062;
        return new T.TorusGeometry(0.027, 0.0045, 8, 20).rotateX(Math.PI / 2 + 0.45).translate(s * (0.135 - 0.01 * t), 0.7 - 0.33 * t, -0.52 - 0.16 * t);
      })).flat(),
      pipe([[0.122, 0.79, -0.42], [0.13, 0.83, -0.62], [0.09, 0.865, -0.74], [-0.09, 0.865, -0.74], [-0.13, 0.83, -0.62], [-0.122, 0.79, -0.42]], 0.0075, 10, 48),
      ...both((s) => tube([s * 0.119, 0.785, -0.07], [s * 0.119, 0.785, -0.66], 0.0045)),
      tube([0, 0.925, 0.2], [0, 0.94, 0.2], 0.034, 0.031, 28),
      tube([-0.13, R, -W], [0.13, R, -W], 0.01),
      ...both((s) => tube([s * 0.06, 0.7, -0.8], [s * 0.15, 0.71, -0.82], 0.006)),
      pipe([[-0.135, 0.42, -0.14], [-0.165, 0.5, -0.2], [-0.2, 0.53, -0.21]], 0.0085),
    ]],
    [rubber, both((s) => tube([s * 0.165, 0.294, -0.06], [s * 0.265, 0.3, -0.06], 0.021))],
    [gold, [new T.CylinderGeometry(R + 0.035, R + 0.035, 0.125, 48, 1, true, -0.62, 2.35).rotateZ(Math.PI / 2).translate(0, R, -W)]],
    [white, [new T.CylinderGeometry(R + 0.0365, R + 0.0365, 0.045, 48, 1, true, -0.62, 2.35).rotateZ(Math.PI / 2).translate(0, R, -W)]],
    [alloy, [pillow([0, 0.655, -0.955], [0.09, 0.075, 0.1], 0.5, 24)]],
    [amber, both((s) => ball([s * 0.165, 0.71, -0.832], [0.026, 0.026, 0.024]))],
  ]);
  frame.traverse((m) => { if (m instanceof T.Mesh && (m.material === gold || m.material === white)) m.material.side = T.DoubleSide; });
  frame.add(new T.Mesh(pillow([0, 0.655, -1.005], [0.075, 0.055, 0.03], 0.5, 20), tail));

  // Forks, bars, clocks and headlamp turn together about the steering head.
  const axis = v(headTop).sub(v(headLow)).normalize();
  const steering = group(frame, headLow), front = group(steering, [-headLow[0], -headLow[1], -headLow[2]]);
  assemble(front, [
    [chrome, [
      ...both((s) => tube([s * 0.088, 0.95, 0.42], [s * 0.088, 0.53, 0.61], 0.0175, 0.0175, 24)),
      pipe([[-0.43, 1.085, 0.18], [-0.31, 1.1, 0.262], [-0.2, 1.1, 0.315], [-0.105, 1.045, 0.365], [-0.06, 0.965, 0.402], [0, 0.955, 0.405], [0.06, 0.965, 0.402], [0.105, 1.045, 0.365], [0.2, 1.1, 0.315], [0.31, 1.1, 0.262], [0.43, 1.085, 0.18]], 0.0112, 14, 96),
      ...both((s) => pipe([[s * 0.23, 1.098, 0.325], [s * 0.3, 1.09, 0.32], [s * 0.4, 1.08, 0.255]], 0.005)),
      // Headlamp shell, its ring and the clock bezels.
      new T.SphereGeometry(0.088, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.835, 0.585),
      new T.TorusGeometry(0.088, 0.0065, 10, 48).translate(0, 0.835, 0.587),
      ...both((s) => pipe([[s * 0.088, 0.9, 0.445], [s * 0.115, 0.87, 0.52], [s * 0.09, 0.835, 0.57]], 0.0055)),
      ...both((s) => tube([s * 0.095, 0.8, 0.56], [s * 0.19, 0.8, 0.56], 0.006)),
      tube([-0.12, R, W], [0.12, R, W], 0.01),
      ...both((s) => pipe([[s * 0.092, 0.5, 0.63], [s * 0.075, 0.62, 0.72], [0, R + 0.383, W + 0.02]], 0.004)),
      ...both((s) => tube([s * 0.1, 0.345, W], [s * 0.05, 0.6, W + 0.24], 0.004)),
      // Round mirrors on long stems.
      ...both((s) => pipe([[s * 0.27, 1.105, 0.285], [s * 0.3, 1.2, 0.27], [s * 0.36, 1.275, 0.235]], 0.0045)),
      ...both((s) => new T.SphereGeometry(0.05, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(Math.PI / 2).translate(s * 0.375, 1.3, 0.235)),
    ]],
    [alloy, [
      ...both((s) => tube([s * 0.088, 0.6, 0.578], [s * 0.088, 0.31, 0.71], 0.0265, 0.0245, 24)),
      ...[0.785, 0.93].map((y) => pillow([0, y, 0.462 - (y - 0.77) * 0.5], [0.235, 0.03, 0.075], 0.4, 24)),
    ]],
    [black, [
      ...both((s) => tube([s * 0.057, 0.99, 0.452], [s * 0.057, 1.03, 0.428], 0.041, 0.045, 32)),
      ...both((s) => tube([s * 0.088, 0.615, 0.571], [s * 0.088, 0.59, 0.583], 0.03)),
      ...both((s) => pipe([[s * 0.24, 1.09, 0.315], [s * 0.15, 1.08, 0.48], [s * 0.06, 0.93, 0.5], [s * 0.03, 0.8, 0.38]], 0.0042, 7)),
      ...both((s) => block([s * 0.255, 1.1, 0.29], [0.045, 0.035, 0.03], [0, s * 0.5, 0])),
    ]],
    [rubber, both((s) => tube([s * 0.29, 1.099, 0.273], [s * 0.432, 1.084, 0.178], 0.0175))],
    // Glass that is tipped up a little, so it catches the sky.
    [polished, both((s) => { const glass = new T.CircleGeometry(0.046, 28).rotateY(Math.PI).translate(s * 0.375, 1.3, 0.2345), n = glass.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.42, -0.91); return glass; })],
    [gold, [new T.CylinderGeometry(R + 0.03, R + 0.03, 0.105, 40, 1, true, -0.35, 1.95).rotateZ(Math.PI / 2).translate(0, R, W)]],
    [white, [new T.CylinderGeometry(R + 0.0315, R + 0.0315, 0.038, 40, 1, true, -0.35, 1.95).rotateZ(Math.PI / 2).translate(0, R, W)]],
    [amber, both((s) => ball([s * 0.205, 0.8, 0.56], [0.026, 0.026, 0.024]))],
  ]);
  front.add(new T.Mesh(ball([0, 0.835, 0.587], [0.083, 0.083, 0.022], 24), lens));

  // Speed on the left clock and revs on the right.
  const needles = [dial(['0', '40', '80', '120', '160', '200'], 'km/h'), dial(['0', '2', '4', '6', '8', '10'], 'rpm ×1000', 0.7)].map((face, i) => {
    const clock = group(front, [i ? -0.057 : 0.057, 1.0315, 0.4272]);
    // Local z points up the instrument towards the rider's eyes.
    clock.rotation.set(-2.11, 0, Math.PI, 'XYZ');
    clock.add(new T.Mesh(new T.CircleGeometry(0.0415, 40), face));
    assemble(clock, [[chrome, [new T.TorusGeometry(0.0435, 0.004, 10, 40)]]]);
    const needle = new T.Mesh(new T.PlaneGeometry(0.0022, 0.036).translate(0, 0.012, 0.0016), new T.MeshBasicMaterial({ color: '#f2efe4' }));
    clock.add(needle);
    return needle;
  });

  function wheel(parent: T.Object3D, at: P, tyre: number) {
    const spin = group(parent, at), rim = R - tyre * 1.75;
    assemble(spin, [
      [rubber, [ring(R - tyre, tyre, 20), ...Array.from({ length: 72 }, (_, i) => block([0, 0, 0], [tyre * 1.1, 0.004, 0.011]).translate(0, R - 0.0018, 0).rotateX((i / 72) * Math.PI * 2))]],
      [chrome, [
        new T.CylinderGeometry(rim, rim, tyre * 1.3, 72, 1, true).rotateZ(Math.PI / 2),
        ...both((s) => ring(rim, 0.006, 8).translate(s * tyre * 0.65, 0, 0)),
        ...Array.from({ length: 40 }, (_, i) => {
          const a = (i / 40) * Math.PI * 2, s = i % 2 ? 1 : -1, hub = a + (i % 4 < 2 ? 0.6 : -0.6), reach = s > 0 ? 0.088 : 0.05;
          return tube([s * 0.034, reach * Math.cos(hub), reach * Math.sin(hub)], [0, rim * Math.cos(a), rim * Math.sin(a)], 0.0018, 0.0018, 5);
        }),
      ]],
      // The conical hub hides the brake.
      [alloy, [tube([-0.04, 0, 0], [0.04, 0, 0], 0.05, 0.095, 36), tube([0.04, 0, 0], [0.052, 0, 0], 0.095, 0.085, 36), tube([-0.07, 0, 0], [0.07, 0, 0], 0.02)]],
    ]);
    return spin;
  }
  const rearWheel = wheel(frame, [0, R, -W], 0.05), frontWheel = wheel(front, [0, R, W], 0.042);
  const sleeves = rider.grips(front, grip, 0.58, [0.33, 0.98, -0.2]);

  const contact = decal(root, '8,14,20', 0.62, 2.2, 0, T.NormalBlending);
  contact.material.opacity = 0.66;
  const beam = decal(root, '255,226,170', 4.4, 13, 8, T.AdditiveBlending);
  const turned = new T.Quaternion(), pivot = v(headLow);
  const hold = (s: number, steer: number) => {
    turned.setFromAxisAngle(axis, steer);
    return v([s * (grip[0] - 0.01), grip[1] + 0.03, grip[2] - 0.08]).sub(pivot).applyQuaternion(turned).add(pivot).toArray();
  };
  let revs = 1000;

  return {
    root,
    saddle: frame,
    update(bike, cockpit, _sprint, phase) {
      root.position.set(bike.x, bike.y, bike.z);
      root.rotation.set(-bike.pitch, bike.heading, 0, 'YXZ');
      lean.rotation.z = bike.lean;
      rear.rotation.x = -bike.wheelie;
      steering.quaternion.setFromAxisAngle(axis, -bike.steer);
      rearWheel.rotation.x = frontWheel.rotation.x = bike.wheel;
      const speed = Math.abs(bike.speed) * kmh;
      // Change up at about five thousand.
      const gear = gears.find((g) => speed < g * 0.72) ?? gears[3];
      revs += (Math.max(1000 + bike.effort * 900, (speed / gear) * redline) - revs) * 0.14;
      [speed / 200, revs / 10000].forEach((part, i) => { needles[i].rotation.z = T.MathUtils.degToRad(135 - 270 * Math.min(1, part)); });
      rider.sit({
        hips: [0, 0.955, -0.25], back: 0.1 + bike.effort * 0.06 + Math.min(0.2, speed / 700), gaze: bike.steer * -0.7,
        feet: [[0.215, 0.43, -0.075], [-0.215, 0.43, -0.075]],
        hands: [hold(1, -bike.steer), hold(-1, -bike.steer)],
      });
      rider.figure.visible = !cockpit;
      sleeves.visible = cockpit;
      const dark = T.MathUtils.smoothstep(phase, 0.5, 1.8);
      beam.visible = dark > 0 && bike.wheelie < 0.2;
      beam.material.opacity = dark * 0.6;
    },
    place(point, out) {
      root.updateMatrixWorld(true);
      return out.set(...point).applyMatrix4(frame.matrixWorld);
    },
  };
}
