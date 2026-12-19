import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';

export function ripples() {
  const noise = new ImprovedNoise();
  const pixels = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 256 * 256; i++) {
    const x = i % 256,
      y = Math.floor(i / 256);
    for (let k = 0; k < 2; k++) {
      const sample = (x: number, y: number) =>
        noise.noise(x / 11, y / 5, k) + 0.42 * noise.noise(x / 4, y / 2, 9 + k);
      const a = x / 256,
        b = y / 256;
      const ripple =
        (1 - b) * ((1 - a) * sample(x, y) + a * sample(x - 256, y)) +
        b * ((1 - a) * sample(x, y - 256) + a * sample(x - 256, y - 256));
      pixels[i * 4 + k] = 128 + ripple * 45;
    }
    pixels[i * 4 + 2] = pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

export function marks() {
  const noise = new ImprovedNoise(),
    data = new Uint8Array(256 * 256 * 4);
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 256; i++) {
      const u = i / 256,
        v = j / 256;
      for (let k = 0; k < 3; k++) {
        const freq = [5, 26, 91][k];
        const sample = (a: number, b: number) => noise.noise(a * freq, b * freq, k + 1);
        const value =
          (1 - v) * ((1 - u) * sample(u, v) + u * sample(u - 1, v)) +
          v * ((1 - u) * sample(u, v - 1) + u * sample(u - 1, v - 1));
        data[4 * (256 * j + i) + k] = Math.max(0, Math.min(255, 128 + value * 154));
      }
      data[4 * (256 * j + i) + 3] = 255;
    }
  return data;
}
