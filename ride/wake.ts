import * as T from 'three';
import type { Bike } from './bike.ts';

// Foam that stays where the hull left it, widens and breaks up. The rows are
// past positions of the stem. The columns run across the track.
const rows = 132, cols = 28, step = 0.55, life = 15, drops = 150;
const smooth = T.MathUtils.smoothstep;

// Bubbles gather into a lace of cells as they burst.
function lace() {
  const n = 256, canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const pen = canvas.getContext('2d')!, image = pen.createImageData(n, n);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layers = [[9, 0.5], [19, 0.32], [43, 0.18]].map(([count, weight]) => ({
    count, weight, points: Array.from({ length: count * count }, () => [random(), random()]),
  }));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let foam = 0;
      for (const { count, weight, points } of layers) {
        const u = (x / n) * count, w = (y / n) * count, i = Math.floor(u), j = Math.floor(w);
        let near = 9, next = 9;
        for (let q = -1; q < 2; q++)
          for (let p = -1; p < 2; p++) {
            const [a, b] = points[((j + q + count) % count) * count + ((i + p + count) % count)];
            const d = Math.hypot(i + p + a - u, j + q + b - w);
            if (d < near) { next = near; near = d; } else if (d < next) next = d;
          }
        // Bright along the walls between two cells.
        foam += weight * (1 - smooth(next - near, 0.02, 0.5));
      }
      const k = (y * n + x) * 4;
      image.data[k] = image.data[k + 1] = image.data[k + 2] = 255;
      image.data[k + 3] = Math.min(1, foam * 1.25) * 255;
    }
  pen.putImageData(image, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}
function droplet() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const pen = canvas.getContext('2d')!, fade = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, 'rgba(255,255,255,.9)');
  fade.addColorStop(0.4, 'rgba(255,255,255,.4)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 32, 32);
  return new T.CanvasTexture(canvas);
}

type Mark = { x: number; z: number; u: number; v: number; way: number; pace: number; at: number };

export function createWake() {
  const shape = new T.PlaneGeometry(1, 1, cols, rows), count = (rows + 1) * (cols + 1);
  const position = shape.getAttribute('position') as T.BufferAttribute, uv = shape.getAttribute('uv') as T.BufferAttribute;
  const tint = new T.BufferAttribute(new Float32Array(count * 4), 4);
  shape.setAttribute('color', tint);
  for (const a of [position, uv, tint]) a.setUsage(T.DynamicDrawUsage);
  const material = new T.MeshBasicMaterial({ map: lace(), vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide });
  // Fresh foam is solid. Thin foam keeps only the walls between bubbles, over
  // a stain of green water full of air.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `
        float lace = texture2D(map, vMapUv).a * .45 + texture2D(map, vMapUv * mat2(2.1,.9,-.9,2.1) + .37).a * .33 + texture2D(map, vMapUv * 5.3 + .11).a * .22;`)
      .replace('#include <color_fragment>', `
        float thick = vColor.a, foam = smoothstep(.98 - thick, 1.42 - thick * .78, lace + thick * .24);
        diffuseColor.rgb = vColor.rgb * mix(vec3(.13,.47,.47), vec3(.52 + .5 * lace), foam);
        diffuseColor.a = clamp(foam * .94 + (1. - foam) * thick * .42, 0., 1.);`);
  };
  const mesh = new T.Mesh(shape, material);
  mesh.name = 'cruiser wake';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  const flecks = new T.BufferGeometry(), spot = new T.BufferAttribute(new Float32Array(drops * 3), 3), bright = new T.BufferAttribute(new Float32Array(drops * 4), 4);
  flecks.setAttribute('position', spot.setUsage(T.DynamicDrawUsage));
  flecks.setAttribute('color', bright.setUsage(T.DynamicDrawUsage));
  // WebGPU draws points one pixel wide and reads the middle of the droplet.
  flecks.setAttribute('uv', new T.BufferAttribute(new Float32Array(drops * 2).fill(0.5), 2));
  const mist = new T.PointsMaterial({ map: droplet(), size: 0.3, vertexColors: true, transparent: true, depthWrite: false });
  const spray = new T.Points(flecks, mist);
  spray.frustumCulled = false;
  spray.renderOrder = 4;
  const flying = Array.from({ length: drops }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 9 }));

  const root = new T.Group();
  root.add(mesh, spray);
  const marks: Mark[] = [];
  let clock = 0, next = 0, owed = 0;
  const dusk = new T.Color(), day = new T.Color('#ffffff'), glow = new T.Color('#ffe6d6'), night = new T.Color('#5d6b80');

  function update(b: Bike, level: number, wave: (x: number, z: number) => number, phase: number, dt: number) {
    clock += dt;
    const u = Math.sin(b.heading), v = Math.cos(b.heading), top = 9.3;
    const stem = { x: b.x + u * 6.35, z: b.z + v * 6.35, u, v, pace: Math.min(1, Math.abs(b.speed) / top), at: clock };
    const last = marks[0], moved = last ? Math.hypot(stem.x - last.x, stem.z - last.z) : 0;
    if (!last || moved > 30) { marks.length = 0; marks.unshift({ ...stem, way: 0 }); }
    else if (moved >= step) { marks.unshift({ ...stem, way: last.way + moved }); if (marks.length > rows) marks.pop(); }
    const way = marks[0].way + Math.hypot(stem.x - marks[0].x, stem.z - marks[0].z);
    while (marks.length > 1 && clock - marks[marks.length - 1].at > life) marks.pop();
    // Nothing to draw beside the dock.
    root.visible = marks.length > 1 || Math.abs(b.speed) > 0.3 || flying.some((f) => f.age < 0.9);
    if (!root.visible) return;
    // Day, sunset, night.
    dusk.copy(day).lerp(glow, Math.min(1, phase)).multiplyScalar(1 - 0.12 * Math.min(1, phase));
    if (phase > 1) dusk.lerp(night, phase - 1);
    for (let i = 0, n = 0; i <= rows; i++) {
      const m = i ? marks[Math.min(i - 1, marks.length - 1)] : { ...stem, way };
      const d = way - m.way, age = clock - m.at, late = i > marks.length ? 0 : 1;
      const behind = Math.max(0, d - 12.6), open = age * m.pace * 0.75;
      // The bow wave leaves the stem, follows the topsides and then spreads.
      const rail = Math.min(2.2, Math.sqrt(d) * 0.95) + Math.min(behind * 0.3, open * 1.5);
      const half = rail + 1.5 + behind * 0.03, strength = smooth(m.pace, 0.1, 0.75) * late;
      const fade = (1 - smooth(age, life * 0.35, life)) * (1 - smooth(i, rows * 0.8, rows));
      const wash = 1.25 + Math.min(1.5, behind * 0.045);
      for (let j = 0; j <= cols; j++, n++) {
        const side = (j / cols) * 2 - 1, across = side * half;
        const x = m.x + m.v * across, z = m.z - m.u * across, off = Math.abs(across) - rail;
        const crest = Math.exp(-((off + 0.12) ** 2) / (off < 0 ? 0.5 : 0.16));
        const curl = crest * (1 - smooth(d, 5, 13)) * smooth(d, 0, 0.7);
        const arm = crest * smooth(d, 3, 9) * (1 - smooth(behind, 8, 46)) * 0.62;
        const boil = Math.exp(-((across / wash) ** 2) * 1.4) * smooth(d, 11.6, 13.4) * (1 - smooth(behind, 16, 60) * 0.55);
        const foam = Math.min(1, (curl * 1.15 + arm + boil * 1.2 * Math.exp(-behind * 0.038)) * strength * fade) * (1 - smooth(Math.abs(side), 0.86, 1));
        // Water piles up at the bow and in the hump behind the transom.
        const lift = strength * (curl * 0.34 * Math.exp(-d * 0.16) + arm * 0.09 + boil * 0.2 * Math.exp(-((behind - 3.2) ** 2) / 9));
        position.setXYZ(n, x, foam > 0.002 ? level + wave(x, z) + 0.045 + lift : level, z);
        uv.setXY(n, across / 3.6, m.way / 3.6);
        tint.setXYZW(n, dusk.r, dusk.g, dusk.b, foam);
      }
    }
    position.needsUpdate = uv.needsUpdate = tint.needsUpdate = true;

    // A little spray thrown off both shoulders at speed.
    owed = b.speed > 4.5 ? owed + dt * (b.speed - 4) * 26 : 0;
    for (; owed > 1; owed--) {
      const f = flying[next = (next + 1) % drops], s = next % 2 ? 1 : -1, back = Math.random() * 2.6;
      const out = s * (0.3 + Math.sqrt(back) * 0.75);
      const x = stem.x - u * back + v * out, z = stem.z - v * back - u * out, away = s * (1.1 + Math.random() * 1.5);
      Object.assign(f, { x, y: level + wave(x, z) + 0.2, z, vx: u * b.speed * 0.45 + v * away, vy: 0.7 + Math.random() * 1.5, vz: v * b.speed * 0.45 - u * away, age: 0 });
    }
    flying.forEach((f, i) => {
      f.age += dt;
      f.vy -= 9.81 * dt * 0.75;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const seen = f.age < 0.9 && f.y > level - 0.1;
      spot.setXYZ(i, f.x, seen ? f.y : -99, f.z);
      bright.setXYZW(i, dusk.r, dusk.g, dusk.b, seen ? 0.5 * (1 - f.age / 0.9) : 0);
    });
    spot.needsUpdate = bright.needsUpdate = true;
  }
  return { root, update, clear() { marks.length = 0; for (const f of flying) f.age = 9; } };
}
