import * as T from 'three';
import { brush } from '../pigment.ts';
import { pourConcrete } from '../street/ground.ts';
import { curbside } from '../downtown/parking.ts';
import { type Network, projection, service } from './network.ts';

// Trace the outside of the combined streets, so an intersecting road
// cuts an opening in both curbs. One-metre samples suffice for the walk;
// the road and lane paint below are evaluated per fragment.
const west = -235, north = 156, width = 369, height = 490;
function contours(roads: Network) {
  const field = new Float32Array(width * height);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = west + i,
        z = north + j;
      let d = 5;
      for (const s of roads.nearby(x, z)) if (s[6] > service) d = Math.min(d, projection(s, x, z));
      field[j * width + i] = d - 1.55;
    }
  // A crossing is keyed by its grid edge. Walk the linked edges in
  // order, starting at open ends, then handle closed blocks.
  const points = new Map<number, T.Vector2>(),
    next = new Map<number, number>(),
    incoming = new Set<number>();
  function triangle(a: number, b: number, c: number) {
    let start = -1,
      end = -1;
    function edge(i: number, j: number) {
      if (field[i] < 0 === field[j] < 0) return;
      const key = Math.min(i, j) * 3 + (Math.abs(i - j) === 1 ? 0 : Math.abs(i - j) === width ? 1 : 2);
      if (field[i] < 0) start = key;
      else end = key;
      if (points.has(key)) return;
      const t = field[i] / (field[i] - field[j]);
      points.set(
        key,
        new T.Vector2(west + (i % width), north + Math.floor(i / width)).lerp(
          new T.Vector2(west + (j % width), north + Math.floor(j / width)),
          t,
        ),
      );
    }
    edge(a, b);
    edge(b, c);
    edge(c, a);
    if (start >= 0) {
      next.set(start, end);
      incoming.add(end);
    }
  }
  for (let j = 0; j < height - 1; j++)
    for (let i = 0; i < width - 1; i++) {
      const a = j * width + i;
      if (field[a] > 2 || field[a] < -2) continue;
      triangle(a, a + 1, a + width);
      triangle(a + 1, a + width + 1, a + width);
    }
  const paths: T.Vector2[][] = [];
  const trace = (start: number) => {
    let k = start;
    const path = [points.get(k)!];
    while (next.has(k)) {
      const n = next.get(k)!;
      next.delete(k);
      k = n;
      path.push(points.get(k)!);
    }
    if (path.length > 4) paths.push(path);
  };
  for (const k of next.keys()) if (!incoming.has(k)) trace(k);
  for (const k of next.keys()) trace(k);
  return paths;
}

export function sidewalks(scene: T.Scene, roads: Network, ground: (x: number, z: number) => number) {
  const xyz: number[] = [],
    rgb: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const color = new T.Color();
  const stall = curbside(roads);
  for (const path of contours(roads)) {
    // Arc length sampling keeps slab seams equally spaced around bends.
    const lengths = [0];
    for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + path[i].distanceTo(path[i - 1]));
    const length = lengths.at(-1)!;
    const count = Math.round(length / 1.55);
    if (count < 3) continue;
    const closed = path[0] === path.at(-1);
    let j = 1;
    const samples = Array.from({ length: count + 1 }, (_, i) => {
      const d = (i / count) * length;
      while (lengths[j] < d) j++;
      return path[j - 1].clone().lerp(path[j], (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1));
    });
    const sample = (i: number) =>
      samples[closed ? (i + count) % count : Math.min(count, Math.max(0, i))].clone();
    function section(i: number) {
      const prev = sample(i - 1),
        p = sample(i),
        after = sample(i + 1);
      p.multiplyScalar(0.6).addScaledVector(prev, 0.2).addScaledVector(after, 0.2);
      const tangent = after.sub(prev).normalize();
      const normal = new T.Vector2(-tangent.y, tangent.x);
      const inside = p.clone().addScaledVector(normal, 1.55);
      const { x, y: z } = p;
      // Leave the hand-built junction, parking aisles and minor driveways open.
      let gap = Math.min(Math.max(-72 - x, x - 12, 415 - z, z - 491), stall(x, z), stall(inside.x, inside.y));
      for (const s of roads.nearby(x, z))
        if (s[6] === service) gap = Math.min(gap, projection(s, x, z), projection(s, inside.x, inside.y));
      let ramp = Math.min(gap, x - west, west + width - 1 - x, z - north, north + height - 1 - z);
      for (const s of roads.nearby(x, z))
        if (s[6] < 0) ramp = Math.min(ramp, projection(s, inside.x, inside.y));
      const lift = 0.15 * T.MathUtils.smoothstep(ramp, 0, 1.6);
      function vertex(offset: number, h: number) {
        const v = p.clone().addScaledVector(normal, offset);
        return [v.x, ground(v.x, v.y) + h, v.y];
      }
      return {
        gap,
        points: [
          vertex(0, -0.04),
          vertex(0, lift),
          vertex(1.34, lift),
          vertex(1.56, lift),
          vertex(1.56, -0.06),
        ],
      };
    }
    let a = section(0);
    for (let i = 1; i <= count; i++) {
      const b = section(i);
      if (a.gap + b.gap > 0) {
        const tints = ['#796f63', i % 3 ? '#aba699' : '#a9a293', '#cbc2ae', '#756e62'];
        for (let k = 0; k < 4; k++) {
          const id = xyz.length / 3;
          color.set(tints[k]);
          for (const row of [a, b])
            for (const j of [k, k + 1]) {
              uv.push(row === a ? 0 : 1, k === 1 ? 1 : 0);
              xyz.push(...row.points[j]);
              rgb.push(color.r, color.g, color.b);
            }
          indices.push(id, id + 1, id + 2, id + 2, id + 1, id + 3);
        }
      }
      a = b;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const concrete = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  concrete.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 slab;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n slab=uv;');
    shader.fragmentShader =
      'varying vec2 slab;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float filterWidth=max(.006,fwidth(slab.x));
      float joint=1.-smoothstep(.012-filterWidth,.012+filterWidth,min(slab.x,1.-slab.x));
      diffuseColor.rgb*=1.-.46*joint*slab.y*(1.-smoothstep(.025,.12,filterWidth));
    `,
      );
  };
  brush(concrete, 'detail');
  const compile = concrete.onBeforeCompile.bind(concrete);
  concrete.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    pourConcrete(shader);
  };
  concrete.customProgramCacheKey = () => 'village-sidewalk';
  const mesh = new T.Mesh(geometry, concrete);
  mesh.userData.sidewalk = true;
  mesh.name = 'Ganges sidewalks';
  mesh.receiveShadow = true;
  scene.add(mesh);
}
