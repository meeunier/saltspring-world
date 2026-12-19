import * as T from 'three';

// Small cutouts for the tips of branches. Each is drawn once, with its own
// seed so changing the garden never moves trees or boats elsewhere in town.
export function sprig(kind: 'fir' | 'leaf' | 'petal') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const rand = T.MathUtils.seededRandom;
  rand(7321);
  function ink(brightness: number) {
    const k = Math.floor(255 * brightness);
    c.fillStyle = c.strokeStyle = 'rgb(' + k + ',' + k + ',' + k + ')';
  }
  function line(x: number, y: number, u: number, v: number, width: number) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.lineWidth = width;
    c.stroke();
  }
  function dab(x: number, y: number, r: number, w: number, a: number) {
    c.beginPath();
    c.ellipse(x, y, r, w, a, 0, Math.PI * 2);
    c.fill();
  }

  if (kind === 'fir') {
    // A flattened spray with irregular, drooping lateral shoots and a leader.
    ink(0.27);
    line(128, 255, 129, 15, 3);
    for (let i = 0; i < 54; i++) {
      const t = i / 54,
        side = i % 2 ? 1 : -1;
      const span = (0.38 + 0.62 * rand()) * Math.pow(1 - t, 0.56);
      const x = 128 + side * 104 * span,
        y = 239 - 211 * t;
      const dy = Math.min(y - 14, 15 + span * 87 * rand());
      const light = 0.43 + 0.39 * rand() + t * 0.17;
      ink(light * 0.52);
      line(128, y, x, y - dy, 2.3);
      for (let j = 0; j < 28 * span + 5; j++) {
        const f = rand();
        const u = 128 + f * (x - 128),
          v = y - f * dy;
        const d = (rand() - 0.32) * 25 * (1 - f * 0.35);
        ink(light * (0.55 + rand() * 0.65 + f * 0.35));
        const len = 5 + 12 * rand();
        line(u, v, u + side * d, v - len, 2.5 + 2 * rand());
        for (let k = 0; k < 6; k++) {
          const w = k / 6;
          dab(u + side * d * w, v - len * w, 3.8 + 5 * rand(), 0.7 + rand(), -side * rand() * 1.7);
        }
      }
    }
  } else if (kind === 'leaf') {
    for (let i = 0; i < 28; i++) {
      const a = rand() * 6.28,
        radius = 90 * Math.sqrt(rand());
      const x = 128 + radius * Math.cos(a),
        y = 129 + radius * Math.sin(a);
      const light = 0.34 + rand() * 0.42 + 0.19 * (1 - y / 256);
      ink(0.24);
      line(128, 151, x, y, 2);
      for (let j = 0; j < 34; j++) {
        const b = rand() * 6.28,
          r = Math.sqrt(rand()) * 33;
        const u = x + r * Math.cos(b),
          v = y + r * Math.sin(b);
        const size = 2.5 + rand() * 6;
        ink(light * (0.64 + rand() * 0.76 - (v - y) * 0.012));
        dab(u, v, size, size * 0.54, b);
        ink(light * 1.42);
        dab(u, v - 1, size * 0.67, size * 0.1, b);
      }
    }
  } else {
    // A loose head of five-petalled flowers, with light catching the upper petals.
    for (let i = 0; i < 45; i++) {
      const r = Math.sqrt(1 - i / 45) * 98,
        a = i * 2.4;
      const x = 128 + r * Math.cos(a),
        y = 128 + r * Math.sin(a);
      const light = 0.95 - r * 0.002 - (y - 128) * 0.002;
      for (let j = 0; j < 5; j++) {
        const b = j * 1.257 + a;
        ink(light * (0.8 + rand() * 0.36));
        dab(x + 10 * Math.cos(b), y + 10 * Math.sin(b), 12, 8.5, b);
      }
      c.fillStyle = '#e5ab51';
      dab(x, y, 4, 4, 0);
    }
  }
  ink(0.74);
  c.fillRect(123, 123, 10, 10);
  return new T.CanvasTexture(canvas);
}
