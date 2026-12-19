import * as T from 'three';

// RGB stores short blades, stone grit and flecks of dry grass. Generate a
// tile once, then let mipmaps filter out the fine detail on the aerial views.
export function turf() {
  const n = 256;
  const pixels = new Uint8ClampedArray(n * n * 4);
  const rand = T.MathUtils.seededRandom;
  rand(159);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 103;
    pixels[i + 1] = rand() * 255;
    pixels[i + 2] = 0;
    pixels[i + 3] = 255;
  }
  for (let i = 0; i < 27000; i++) {
    const x = rand() * n,
      y = rand() * n;
    const lean = 3.6 * (rand() - 0.38) + 1.2 * Math.sin(y * 0.098);
    const length = 2 + rand() * 5;
    const light = 42 + rand() * 158,
      straw = rand() > 0.964;
    for (let j = 0; j < length; j++) {
      const f = j / length;
      const k = 4 * ((Math.floor(x + lean * f) & 255) + n * (Math.floor(y + j) & 255));
      pixels[k] = light * (0.55 + f * 1.1);
      pixels[k + 2] = straw ? 238 : 0;
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}
