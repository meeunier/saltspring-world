import { reliefTiles } from './tiles.ts';
import { readMap, unpackMap } from '../network/read.ts';
import * as T from 'three';
import { decodeGrid } from '../terrain/grid.ts';
import { elevation } from '../elevation.ts';
import { terrainNormals } from '../terrain/normals.ts';
import { lonLatToUtm10N } from './projection.ts';
import { corridor } from './corridor.ts';
import { east, south } from './navigation.ts';

type Height = (x: number, z: number) => number;
export async function loadIsland(local: Height) {
  return islandTerrain(await fetchRelief(), local);
}

export async function fetchRelief(url = '') {
  const inset = url ? undefined : unpackMap(new URL('./corridor.bin', import.meta.url)).catch(() => undefined);
  const line = readMap(new URL('./fulford-ganges-osm.json', import.meta.url), async response =>
    (await response.json()).coordinates as number[][]).catch(() => undefined);
  const bytes = await unpackMap(url || new URL('./relief.bin', import.meta.url));
  // The map is complete without the finer inset or the drawn route, and each
  // works without the other. Give them a moment once the island is here.
  const late = new Promise<undefined>(resolve => setTimeout(resolve, 2500));
  const [detail, road] = await Promise.all([Promise.race([inset, late]), Promise.race([line, late])]);
  return { bytes, detail, road };
}

export function islandTerrain({ bytes, detail, road }: { bytes: ArrayBuffer; detail?: ArrayBuffer; road?: number[][] }, local: Height) {
  const grid = decodeGrid(bytes);
  const { axis, n, heights } = grid;
  let patch: ReturnType<typeof corridor> | undefined;
  try {
    if (detail) patch = corridor(grid, decodeGrid(detail));
  } catch (error) {
    console.warn('Keeping the coarse valley', error);
  }
  const size = n * n + (patch ? patch.fine.n ** 2 : 0);
  const outer = elevation(axis, heights, 'mesh');
  const edge = 4868; // last sample of terrain.py
  function ground(x: number, z: number) {
    if (Math.max(Math.abs(x), Math.abs(z)) <= edge) return local(x, z);
    if (x < axis[0] || z < axis[0] || x > axis[n - 1] || z > axis[n - 1]) return -15;
    const u = x - east,
      v = z - south;
    // Match the modelled grade from fulford/coast.py on the road into the terminal.
    if (u > -220 && u < 175 && v > -150 && v < 190) {
      const bank = Math.max(0, Math.min((u - 52) / 24, 1, (144 - u) / 10));
      const ramp = Math.max(0, Math.min((64 - v) * 0.21, 7.6, (55 + v) * 0.22));
      return 3 + Math.max(0, u - 144, -v - 55) * 0.27 + ramp * bank;
    }
    return patch?.height(x, z) ?? outer(x, z);
  }
  const mesh = new T.BufferGeometry();
  const inside: number[] = [];
  const positions = new T.BufferAttribute(new Float32Array(size * 3), 3);
  const colors = new T.BufferAttribute(new Uint8Array(size * 3), 3, true);
  const indices: number[] = [];
  const pine = new T.Color('#224434'),
    rock = new T.Color('#968769'),
    tint = new T.Color();
  const clampEdge = (v: number) => T.MathUtils.clamp(v, -edge, edge);
  // Local seed so changes here never move the Ganges trees.
  let seed = 72;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let j = 0; j < n; j++) {
    const z = axis[j];
    for (let i = 0; i < n; i++) {
      const x = axis[i],
        a = j * n + i;
      const d = Math.max(Math.abs(x), Math.abs(z));
      // Tuck the coarse inner row just below the existing Ganges terrain.
      if (d >= 4840 && d <= 4880) {
        const sample = local(clampEdge(x), clampEdge(z));
        heights[a] = Math.round((sample + (d < edge ? -12 : 5)) * 10);
      }
      const h = heights[a] / 10;
      positions.setXYZ(a, x, h, z);
      tint.copy(rock).lerp(pine, T.MathUtils.smoothstep(h, 0, 12));
      const shade = 0.72 + 0.43 * random() + 0.1 * Math.sin(x * 0.01 + Math.sin(z * 0.017));
      colors.setXYZ(a, tint.r * shade, tint.g * shade, tint.b * shade);
    }
  }
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      if (patch?.stitch(i, j, indices)) continue;
      const inner = Math.max(Math.abs(axis[i] + 20), Math.abs(axis[j] + 20)) < 4840;
      const a = j * n + i;
      if (Math.max(heights[a], heights[a + 1], heights[a + n], heights[a + n + 1]) < -32) continue;
      (inner ? inside : indices).push(a, a + n, a + 1, a + n, a + n + 1, a + 1);
    }
  const normals = new Float32Array(size * 3);
  normals.set(terrainNormals(grid));
  if (patch) {
    const grainSeed = seed;
    const { fine, vertex } = patch;
    const m = fine.n;
    normals.set(terrainNormals(fine), n * n * 3);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const a = vertex(i, j);
      const x = fine.axis[i], z = fine.axis[j] + 5040;
      const h = fine.heights[j * m + i] / 10;
      if (a >= n * n) {
        positions.setXYZ(a, x, h, z);
        // Bare ground belongs to the shore. The surveyed creek bed is lower than
        // the contours there, but wooded.
        tint.copy(rock).lerp(pine, T.MathUtils.smoothstep(outer(x, z), 0, 12));
        // Along the join, continue the coarse shading between its vertices.
        const [u, v] = j % (m - 1) === 0 ? [1, 0] : i % (m - 1) === 0 ? [0, 1] : [0, 0];
        if (u + v) for (let k = 0; k < 3; k++)
          normals[a * 3 + k] = (normals[vertex(i - u, j - v) * 3 + k] + normals[vertex(i + u, j + v) * 3 + k]) / 2;
        const shade = 0.8 + 0.27 * random() + 0.1 * Math.sin(x * 0.01 + Math.sin(z * 0.017));
        colors.setXYZ(a, tint.r * shade, tint.g * shade, tint.b * shade);
      }
      if (i < m - 1 && j < m - 1) {
        const b = vertex(i, j + 1), c = vertex(i + 1, j);
        indices.push(a, b, c, b, vertex(i + 1, j + 1), c);
      }
    }
    seed = grainSeed;
  }
  mesh.setAttribute('position', positions);
  mesh.setAttribute('color', colors);
  mesh.setAttribute('normal', new T.BufferAttribute(normals, 3));
  mesh.setIndex(indices);
  // Mipmaps average the canopy at island scale instead of shimmering as the camera pans.
  const pixels = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const deciduous = random() < 0.16;
    const light = 0.48 + 0.52 * random();
    pixels.set([light * (deciduous ? 254 : 173), light * 192, light * (deciduous ? 105 : 183), 255], i);
  }
  const grain = new T.DataTexture(pixels, 256, 256);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.magFilter = T.LinearFilter;
  grain.minFilter = T.LinearMipMapLinearFilter;
  grain.generateMipmaps = grain.needsUpdate = true;
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.canopy = { value: grain };
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsite=position;');
    shader.fragmentShader =
      'varying vec3 site; uniform sampler2D canopy;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 textureA=texture2D(canopy,site.xz/1880.).rgb;
      vec3 textureB=texture2D(canopy,site.zx/6924.).rgb;
      diffuseColor.rgb*=.24+textureA*.85+textureB*.63;
    `,
      );
  };
  const land = new T.Mesh(mesh, material);
  land.name = 'Salt Spring Island';
  if (n > 300) reliefTiles(land);
  // A narrow cartographic line, draped on the terrain between the hand-built streets.
  const points: T.Vector3[] = [];
  let previous: T.Vector3 | undefined;
  for (const [lon, lat] of road ?? []) {
    const [e, north] = lonLatToUtm10N(lon, lat);
    const p = new T.Vector3(e - 463350, 0, 5411750 - north);
    if (previous) {
      const steps = Math.ceil(p.distanceTo(previous) / 6);
      for (let i = 0; i < steps; i++) {
        const q = previous.clone().lerp(p, i / steps);
        if (q.z < 740 || Math.hypot(q.x - east, q.z - south) < 325) continue;
        q.y = Math.max(1, ground(q.x, q.z)) + 2;
        points.push(q);
      }
    }
    previous = p;
  }
  const route = new T.Line(
    new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({ color: '#f1d596', transparent: true }),
  );
  route.userData.ignorePick = true;
  land.add(route);
  // At island scale use the same contour vertices inside the Ganges square.
  // Skip the thousands of individual buildings, trees and boats below a pixel.
  const wide = new T.Scene();
  const full = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(mesh.attributes)) full.setAttribute(name, attribute);
  full.setIndex(indices.concat(inside));
  const sun = new T.DirectionalLight(0xffefd1, 4);
  sun.position.set(-0.82, 0.69, 0.59);
  const sky = new T.HemisphereLight(0xcce8ff, 0x96a988, 1.6);
  const sea = new T.Mesh(new T.PlaneGeometry(160000, 160000), new T.MeshBasicMaterial());
  sea.rotation.x = -Math.PI / 2;
  sea.userData.pickSurface = 'water';
  sea.userData.tideAnchored = true;
  const relief = new T.Mesh(full, material);
  const wideRoute = route.clone();
  wide.add(relief, wideRoute, sea, sun, sky);
  const sunset = new T.Color(0xffad76);
  const day = new T.Color('#275e72'),
    dusk = new T.Color('#495975'),
    night = new T.Color('#13283d');
  function update(radius: number, phase: number, level: number) {
    route.material.opacity = T.MathUtils.smoothstep(radius, 400, 1400) * 0.92;
    sea.position.y = level;
    sea.material.color
      .copy(day)
      .lerp(dusk, Math.min(phase, 1))
      .lerp(night, Math.max(0, phase - 1));
    sun.color.set(0xffefd1).lerp(sunset, Math.min(phase, 1));
    sun.intensity = 4 - phase * 1.8;
    sky.intensity = 1.6 - phase * 0.55;
  }
  return { land, axis, ground, wide, update, relief, grain, sea, sun, sky, wideRoute };
}
