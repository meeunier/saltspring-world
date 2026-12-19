// Rasterize an illustrative, ground-level diffuse light field. Metres, +Z south.
const byte = (x) => Math.min(255, Math.max(0, Math.round(x * 255)));
const directions = Array.from({ length: 12 }, (_, i) => {
  const a = ((i + 0.5) * Math.PI) / 6;
  return [Math.cos(a), Math.sin(a)];
});

const rays = directions.map(([u, v]) => {
  const offsets = [];
  for (let d = 1; d <= 24; d += d < 5 ? 1 : d < 10 ? 2 : 4)
    offsets.push({ x: Math.round(d * u), z: Math.round(d * v), inverse: 1 / d });
  return offsets;
});

export function harbourField({ boxes, trees, lamps, ground }, n = 1024, west = -512, north = -400) {
  const floor = new Float32Array(n * n),
    top = new Float32Array(n * n);
  const lampHeight = new Float32Array(n * n);
  const surface = new Float32Array(n * n * 2),
    lights = new Float32Array(n * n);
  for (let z = 0, i = 0; z < n; z++)
    for (let x = 0; x < n; x++, i++)
      floor[i] = top[i] = Math.max(0, ground(x + west + 0.5, z + north + 0.5));
  function patch(x, z, radius, write) {
    x -= west;
    z -= north;
    const endX = Math.min(n, Math.ceil(x + radius)),
      endZ = Math.min(n, Math.ceil(z + radius));
    for (let j = Math.max(0, Math.floor(z - radius)); j < endZ; j++)
      for (let i = Math.max(0, Math.floor(x - radius)); i < endX; i++)
        write(j * n + i, i + 0.5 - x, j + 0.5 - z);
  }
  for (let k = 0; k < boxes.length; k += 8) {
    const w = boxes[k + 4] / 32,
      h = boxes[k + 5] / 16,
      d = boxes[k + 6] / 32;
    if (h < 1.4) continue;
    const tint = boxes[k + 3],
      yaw = boxes[k + 7] / 1000,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const roof = boxes[k + 1] / 8 + h / 2;
    patch(boxes[k] / 8, boxes[k + 2] / 8, Math.hypot(w, d), (i, x, z) => {
      if (roof <= top[i] || Math.abs(c * x - s * z) > w + 0.35 || Math.abs(s * x + c * z) > d + 0.35)
        return;
      top[i] = roof;
      for (let j = 0; j < 2; j++) surface[2 * i + j] = (((tint >> (10 - 5 * j)) & 31) / 31) ** 2.2;
    });
  }
  for (let k = 0; k < trees.length; k += 4) {
    const h = trees[k + 3] >> 7,
      r = Math.min(5, h * 0.19);
    patch(trees[k], trees[k + 2], r, (i, x, z) => {
      const y = trees[k + 1] + h * 0.67 * (1 - (x * x + z * z) / (r * r));
      if (y > top[i]) {
        top[i] = y;
        surface.set([0.09, 0.23], i * 2);
      }
    });
  }
  for (const [x, y, z, power] of lamps)
    patch(x, z, 12, (i, u, v) => {
      const d2 = u * u + v * v;
      const dy = Math.max(1, y - floor[i]);
      const energy = (power * Math.max(0, 1 - d2 / 144) ** 2) / (1 + 0.22 * d2 + 0.09 * dy * dy);
      lights[i] += energy;
      lampHeight[i] += energy * y;
    });
  const result = new Uint8Array(n * n * 4);
  // Two diffuse transfers on a height field. Rays sample the most obstructing
  // horizon in each sector. Keep skylight separate from direct moving shadows.
  let incoming = new Float32Array(n * n * 2).fill(1);
  for (let bounce = 0; bounce < 2; bounce++) {
    const next = new Float32Array(incoming.length);
    for (let z = 0, i = 0; z < n; z++)
      for (let x = 0; x < n; x++, i++) {
        let r = 0,
          g = 0;
        const eye = Math.max(floor[i] + 0.85, top[i] - 0.25);
        for (const ray of rays) {
          let slope = 0,
            hit = 0;
          for (const offset of ray) {
            const a = x + offset.x,
              c = z + offset.z;
            if (a < 0 || a >= n || c < 0 || c >= n) break;
            const j = c * n + a,
              s = (top[j] - eye) * offset.inverse;
            if (s > slope) {
              slope = s;
              hit = j * 2;
            }
          }
          const weight = (slope * slope) / (1 + slope * slope);
          r += weight * (1 - surface[hit] * incoming[hit] * 0.78);
          g += weight * (1 - surface[hit + 1] * incoming[hit + 1] * 0.78);
        }
        next[2 * i] = 1 - r / 12;
        next[2 * i + 1] = 1 - g / 12;
        if (bounce) {
          for (let j = 0; j < 2; j++) result[4 * i + j] = byte(next[2 * i + j]);
          // Encode lamp elevation alongside red and green transfer. The blue
          // component is reconstructed as cool skylight in the shader.
          result[4 * i + 2] = byte(lights[i] ? lampHeight[i] / lights[i] / 40 : 0);
          result[4 * i + 3] = byte(1 - Math.exp(-lights[i] * 0.64));
        }
      }
    incoming = next;
  }
  return result;
}

// Distance to land, opposing horizon slopes and valley enclosure. The first
// channel colours the shallows artistically and is not a sounding.
export function islandField(ground, n = 1024, span = 32768) {
  const size = span / n,
    heights = new Float32Array(n * n),
    distance = new Float32Array(n * n);
  for (let z = 0, i = 0; z < n; z++)
    for (let x = 0; x < n; x++, i++) {
      heights[i] = ground((x + 0.5) * size - span / 2, (z + 0.5) * size - span / 2);
      distance[i] = heights[i] > 0 ? 0 : 100;
    }
  for (const dir of [1, -1])
    for (let k = 0; k < n * n; k++) {
      const i = dir > 0 ? k : n * n - 1 - k;
      const side = i % n !== (dir > 0 ? 0 : n - 1);
      const row = i - dir * n;
      if (side) distance[i] = Math.min(distance[i], distance[i - dir] + 1);
      if (row >= 0 && row < n * n) {
        distance[i] = Math.min(distance[i], distance[row] + 1);
        if (side) distance[i] = Math.min(distance[i], distance[row - dir] + Math.SQRT2);
        if (i % n !== (dir > 0 ? n - 1 : 0))
          distance[i] = Math.min(distance[i], distance[row + dir] + Math.SQRT2);
      }
    }
  const rgb = new Uint8Array(n * n * 3);
  for (let z = 0, i = 0; z < n; z++)
    for (let x = 0; x < n; x++, i++) {
      rgb[3 * i] = byte(Math.exp((-distance[i] * size) / 230));
      if (heights[i] <= 0) {
        rgb[3 * i + 1] = 128;
        continue;
      }
      let shade = 0,
        west = 0,
        east = 0;
      for (const [u, v] of directions) {
        let slope = 0;
        for (let d = 2; d < 90; d = Math.ceil(d * 1.45)) {
          const a = x + Math.round(d * u),
            b = z + Math.round(d * v);
          if (a < 0 || b < 0 || a >= n || b >= n) break;
          slope = Math.max(slope, (heights[b * n + a] - heights[i]) / (d * size));
        }
        shade += slope;
        if (u < -0.6 && v > 0) west = Math.max(west, slope);
        if (u > 0.6 && v < 0) east = Math.max(east, slope);
      }
      rgb[3 * i + 1] = byte(0.5 + (east - west) * 0.95);
      rgb[3 * i + 2] = byte(shade / 4);
    }
  return rgb;
}
