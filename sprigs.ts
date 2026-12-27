import * as T from 'three';

// Small cutouts for the tips of branches. Each is drawn once, with its own
// seed so changing the garden never moves trees or boats elsewhere in town.
export function petals() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const rand = T.MathUtils.seededRandom;
  rand(7321);
  function ink(brightness: number) {
    const k = Math.floor(255 * brightness);
    c.fillStyle = 'rgb(' + k + ',' + k + ',' + k + ')';
  }
  function dab(x: number, y: number, r: number, w: number, a: number) {
    c.beginPath();
    c.ellipse(x, y, r, w, a, 0, Math.PI * 2);
    c.fill();
  }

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
  ink(0.74);
  c.fillRect(123, 123, 10, 10);
  return new T.CanvasTexture(canvas);
}
