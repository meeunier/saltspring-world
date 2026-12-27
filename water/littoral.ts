import * as T from 'three';
import { marinaFloats } from '../boats/salt-spring.ts';
import { dockFittings } from '../marina/sites.ts';

function filtered(data: Uint8Array, size: number, format: T.PixelFormat) {
  const map = new T.DataTexture(data, size, size, format);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

// A repeating 32 m patch. Paint the bed once, so a distant pixel averages
// whole groups of stones and blades instead of sampling a procedural edge.
export function seabed() {
  const n = 512;
  const pixels = new Uint8Array(n * n * 4);
  let seed = 1743;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = 4 * (y * n + x);
    const u = x * Math.PI * 2 / n, v = y * Math.PI * 2 / n;
    const sand = 0.79 + random() * 0.18 + 0.08 * Math.cos(3 * u + Math.sin(5 * v));
    pixels[i] = 87 * sand;
    pixels[i + 1] = 93 * sand;
    pixels[i + 2] = 65 * sand;
    // Distorted light bands. Cross two drifting samples in the water shader.
    const line = Math.sin(9 * u + 3 * v + Math.sin(8 * v + Math.cos(5 * u)) * 2);
    pixels[i + 3] = 255 * Math.max(0, 1 - Math.abs(line) * 3);
  }
  function dab(cx: number, cy: number, a: number, b: number, angle: number, rgb: number[], cover = 1) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const w = Math.hypot(a * c, b * s), h = Math.hypot(a * s, b * c);
    for (let y = Math.floor(cy - h); y <= cy + h; y++) for (let x = Math.floor(cx - w); x <= cx + w; x++) {
      const u = ((x - cx) * c + (y - cy) * s) / a;
      const v = ((y - cy) * c - (x - cx) * s) / b;
      const mix = cover * Math.min(1, 2.4 * (1 - u * u - v * v));
      if (mix <= 0) continue;
      const i = 4 * (((y + n) % n) * n + (x + n) % n);
      const shade = 1 + .4 * v - .16 * u;
      for (let k = 0; k < 3; k++) pixels[i + k] += (rgb[k] * shade - pixels[i + k]) * mix;
    }
  }
  // Scattered cobbles, in loose drifts of mixed sizes.
  for (let i = 0; i < 54; i++) {
    const x = random() * n, y = random() * n, lean = random() * 3;
    for (let j = 0; j < 34; j++) {
      const r = 1 + 9 * random() ** 4, tone = .3 + .75 * random();
      const u = 58 * (random() + random() - 1), v = 26 * (random() + random() - 1);
      dab(x + u * Math.cos(lean) - v * Math.sin(lean), y + u * Math.sin(lean) + v * Math.cos(lean),
        r, r * .72, random() * 3, [72 * tone, 72 * tone, 58 * tone]);
    }
  }
  // Eelgrass and kelp lie over with the current, thinning towards the edge of each bed.
  for (let i = 0; i < 22; i++) {
    const x = random() * n, y = random() * n, size = 18 + 32 * random();
    for (let j = 0; j < size * 11; j++) {
      const a = random() * 6.283, r = size * Math.sqrt(-Math.log(1 - .97 * random())) * .8;
      const u = x + 1.5 * r * Math.cos(a), v = y + r * Math.sin(a), tone = .6 + .7 * random();
      dab(u, v, 4 + 8 * random(), .9 + random(), .5 + .5 * Math.sin(u / 41 + i) + .3 * random(),
        [17 * tone, 30 * tone, 13 * tone], .9);
    }
  }
  const map = filtered(pixels, n, T.RGBAFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

// One distance mask for all the float guides. No per-pile draws or search
// in the fragment shader. The 192 m square has a clear border on all sides.
export function pileWash() {
  const n = 1024, scale = n / 192;
  const pixels = new Uint8Array(n * n);
  for (const { x, z } of dockFittings(marinaFloats).piles) {
    const u = (x + 96) * scale - .5, v = (z + 128) * scale - .5;
    for (let j = Math.floor(v - 6); j <= v + 6; j++) for (let i = Math.floor(u - 6); i <= u + 6; i++) {
      const d = Math.hypot(i - u, j - v) / scale;
      pixels[j * n + i] = 255 * (1 - T.MathUtils.smoothstep(d, .25, .92));
    }
  }
  return filtered(pixels, n, T.RedFormat);
}
