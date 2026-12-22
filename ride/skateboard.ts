import * as T from 'three';
import { machines } from './bike.ts';
import type { Machine } from './cycle.ts';
import { block, tube, type Kit, type P } from './parts.ts';
import type { Rider } from './rider.ts';

const { base, radius } = machines.skateboard;
const deck = 0.112, half = 0.41;

// Seven maple plies with a kicked nose and tail.
function board(y: number, thickness: number, inset = 0) {
  const shape = new T.BoxGeometry(0.21 - inset, thickness, half * 2 - inset, 10, 1, 64), p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), far = Math.abs(z), round = Math.max(0, (far - 0.305) / (half + 0.002 - 0.305));
    const x = p.getX(i) * Math.sqrt(1 - round * round), kick = Math.max(0, far - 0.27);
    p.setXYZ(i, x, p.getY(i) + y + kick * kick * 2.6 + (x * x) * 0.55, z);
  }
  shape.computeVertexNormals();
  return shape;
}

// A peace sign over sunset stripes, for anyone who looks underneath.
function art() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const pen = canvas.getContext('2d')!;
  ['#e8b23f', '#e07b2f', '#c9482b', '#8e2f4c', '#3f3a6b', '#2d7f86', '#7fb7a3', '#efe0b9'].forEach((c, i) => { pen.fillStyle = c; pen.fillRect(0, i * 64, 128, 65); });
  pen.strokeStyle = '#fff6df';
  pen.lineWidth = 9;
  pen.beginPath();
  pen.arc(64, 256, 46, 0, Math.PI * 2);
  for (const a of [-Math.PI / 2, Math.PI / 2, Math.PI / 4, (Math.PI * 3) / 4]) { pen.moveTo(64, 256); pen.lineTo(64 + 46 * Math.cos(a), 256 + 46 * Math.sin(a)); }
  pen.stroke();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function createSkateboard(kit: Kit, rider: Rider): Machine {
  const { physical, assemble, group, alloy, chrome, black } = kit;
  const griptape = physical('#1b1b1c', 0, 0.97), paint = physical('#ffffff', 0, 0.35, { map: art(), clearcoat: 0.6 });
  const maple = physical('#c79a62', 0, 0.6), urethane = physical('#e9d9b0', 0, 0.42);
  const root = new T.Group();
  root.name = 'skateboard';
  // A manual balances on the back wheels.
  const lean = group(root), rear = group(lean, [0, radius, -base / 2]), frame = group(rear, [0, -radius, base / 2]);
  const plank = group(frame);
  assemble(plank, [
    [griptape, [board(deck + 0.0055, 0.0012, 0.003)]],
    [maple, [board(deck, 0.0105)]],
    [paint, [board(deck - 0.0062, 0.0014, 0.004)]],
    [chrome, [-1, 1].flatMap((s) => [-0.02, 0.02].flatMap((x) => [-0.026, 0.026].map((z) => tube([x, deck + 0.004, (s * base) / 2 + z], [x, deck + 0.0075, (s * base) / 2 + z], 0.004, 0.004, 8))))],
  ]);
  const trucks = [-1, 1].map((s) => {
    const truck = group(frame, [0, 0, (s * base) / 2]);
    assemble(truck, [
      [alloy, [
        block([0, deck - 0.012, 0], [0.056, 0.008, 0.08]),
        tube([0, deck - 0.018, -s * 0.012], [0, radius + 0.012, 0], 0.017, 0.012),
        tube([-0.066, radius + 0.004, 0], [0.066, radius + 0.004, 0], 0.0115),
        tube([-0.115, radius, 0], [0.115, radius, 0], 0.004, 0.004, 8),
      ]],
      [black, [tube([0, radius + 0.026, 0], [0, radius + 0.044, 0], 0.0165)]],
    ]);
    const wheels = group(truck, [0, radius, 0]);
    assemble(wheels, [
      [urethane, [-1, 1].map((x) => tube([x * 0.076, 0, 0], [x * 0.108, 0, 0], radius, radius * 0.94, 28))],
      [alloy, [-1, 1].map((x) => tube([x * 0.1075, 0, 0], [x * 0.1095, 0, 0], 0.011, 0.011, 6))],
    ]);
    return { truck, wheels, s };
  });
  const contact = kit.decal(root, '8,14,20', 0.44, 1.05, 0, T.NormalBlending);
  contact.material.opacity = 0.6;

  return {
    root,
    saddle: frame,
    update(bike, cockpit) {
      root.position.set(bike.x, bike.y, bike.z);
      root.rotation.set(-bike.pitch, bike.heading, 0, 'YXZ');
      lean.rotation.z = bike.lean * 0.7;
      rear.rotation.x = -bike.wheelie;
      plank.rotation.z = bike.lean * 0.35;
      for (const { truck, wheels, s } of trucks) { truck.rotation.y = -s * bike.steer * 0.5; wheels.rotation.x = bike.wheel; }
      // Two pushes, then glide for a while.
      const cycle = (bike.crank / (Math.PI * 2)) % 5, stroke = bike.crank % (Math.PI * 2);
      const smooth = T.MathUtils.smoothstep;
      const push = bike.effort * smooth(cycle, 0, 0.3) * (1 - smooth(cycle, 1.75, 2.1)) * (1 - bike.wheelie / machines.skateboard.lift);
      const mix = (a: number, b: number) => a + (b - a) * push;
      // The back foot sweeps along the ground, then swings forward again.
      const sweep = Math.cos(stroke), lift = Math.max(0, -Math.sin(stroke));
      const on = deck + 0.118;
      const feet: [P, P] = [
        [mix(0.005, 0.02), on, mix(0.185, 0.12)],
        [mix(0.005, -0.235), mix(on, 0.12 + lift * 0.17), mix(-0.2, -0.06 + 0.33 * sweep)],
      ];
      const crouch = Math.min(0.05, Math.abs(bike.lean) * 0.12) + bike.wheelie * 0.12;
      rider.sit({
        hips: [mix(0.03, -0.055), mix(0.955, 0.9) - crouch, mix(-0.01, 0.02) - bike.wheelie * 0.25],
        yaw: mix(-1.22, -0.22), back: mix(0.14, 0.42), gaze: -bike.steer * 0.3, feet,
      });
      const swing = push * sweep * 0.55, { joints } = rider, out = 0.36 + Math.abs(bike.lean) * 1.1 + bike.wheelie * 1.6;
      joints.leftShoulder.rotation.set(0.12 + swing, 0, mix(out, 0.2));
      joints.rightShoulder.rotation.set(0.12 - swing, 0, -mix(out, 0.2));
      joints.leftElbow.rotation.x = joints.rightElbow.rotation.x = -mix(0.38, 0.75);
      rider.figure.visible = true;
      // Looking down shows the legs and board, not the inside of the clothes.
      rider.show(!cockpit);
    },
    place(point, out) {
      root.updateMatrixWorld(true);
      return out.set(...point).applyMatrix4(frame.matrixWorld);
    },
  };
}
