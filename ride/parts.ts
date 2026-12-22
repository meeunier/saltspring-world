import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Shapes and finishes shared by the rider and every machine.
export type P = [number, number, number];
export const v = (p: P) => new T.Vector3(...p);

// A soft sky, tree line and road for the paint and metal to reflect. The map
// has no scene environment, and unlit metal would render black.
function surroundings() {
  const w = 128, h = 64, data = new Uint8Array(w * h * 4);
  const sky = new T.Color('#7fa9cf'), haze = new T.Color('#eef3f4'), trees = new T.Color('#2c3b2d'), road = new T.Color('#6d6b66');
  const tint = new T.Color();
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const up = (j + 0.5) / h * 2 - 1, turn = (i / w) * Math.PI * 2;
      const ridge = 0.1 + 0.05 * Math.sin(turn * 3) + 0.035 * Math.sin(turn * 11 + 1);
      if (up > ridge) tint.copy(haze).lerp(sky, Math.min(1, (up - ridge) * 1.7));
      else tint.copy(trees).lerp(road, T.MathUtils.smoothstep(-up, 0, 0.16));
      const glare = up > 0 ? Math.exp(-((up - 0.6) ** 2 * 30 + (Math.cos(turn) - 1) ** 2 * 12)) : 0;
      data.set([tint.r, tint.g, tint.b].map((c) => Math.min(255, (Math.sqrt(c) * 0.86 + glare) * 255)).concat(255), (j * w + i) * 4);
    }
  const map = new T.DataTexture(data, w, h);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function tube(from: P, to: P, radius: number, end = radius, sides = 16) {
  const a = v(from), b = v(to);
  const shape = new T.CylinderGeometry(end, radius, a.distanceTo(b), sides);
  shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  return shape.translate(...a.lerp(b, 0.5).toArray());
}
export function pipe(points: P[], radius: number, sides = 12, segments = 32) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v)), segments, radius, sides);
}
export function ball(at: P, scale: P, detail = 16) {
  return new T.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(...scale).translate(...at);
}
export function block(at: P, size: P, turn: P = [0, 0, 0]) {
  return new T.BoxGeometry(...size).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn))).translate(...at);
}
// Wheels and rings turn in the YZ plane.
export const ring = (radius: number, thickness: number, sides = 12, arc = Math.PI * 2, segments = 72) =>
  new T.TorusGeometry(radius, thickness, sides, segments, arc).rotateY(Math.PI / 2);

// A box with soft, full sides, for seats, covers and tanks.
export function pillow(at: P, size: P, power = 0.45, detail = 40) {
  const shape = new T.SphereGeometry(1, detail, Math.ceil(detail * 0.7)), p = shape.getAttribute('position');
  const swell = (n: number) => Math.sign(n) * Math.abs(n) ** power;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, (swell(p.getX(i)) * size[0]) / 2, (swell(p.getY(i)) * size[1]) / 2, (swell(p.getZ(i)) * size[2]) / 2);
  shape.computeVertexNormals();
  return shape.translate(...at);
}

export function createKit() {
  const drawn = surroundings();
  let envMap: T.Texture = drawn;
  const materials: T.MeshPhysicalMaterial[] = [];
  const physical = (color: string, metalness: number, roughness: number, extra: T.MeshPhysicalMaterialParameters = {}) => {
    const material = new T.MeshPhysicalMaterial({ color, metalness, roughness, envMap, envMapIntensity: 0.9, ...extra });
    materials.push(material);
    return material;
  };
  function assemble(parent: T.Object3D, parts: [T.Material, T.BufferGeometry[]][]) {
    for (const [material, shapes] of parts) {
      const mesh = new T.Mesh(mergeGeometries(shapes.map((s) => s.index ? s.toNonIndexed() : s)), material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
  const group = (parent: T.Object3D, at: P = [0, 0, 0]) => {
    const g = new T.Group();
    g.position.set(...at);
    parent.add(g);
    return g;
  };
  const patch = document.createElement('canvas');
  patch.width = patch.height = 64;
  const soft = patch.getContext('2d')!;
  function glowMap(color: string) {
    const fade = soft.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, `rgba(${color},.9)`);
    fade.addColorStop(0.5, `rgba(${color},.32)`);
    fade.addColorStop(1, `rgba(${color},0)`);
    soft.clearRect(0, 0, 64, 64);
    soft.fillStyle = fade;
    soft.fillRect(0, 0, 64, 64);
    const copy = document.createElement('canvas');
    copy.width = copy.height = 64;
    copy.getContext('2d')!.drawImage(patch, 0, 0);
    return new T.CanvasTexture(copy);
  }
  // Light or shade lying on the road.
  const decal = (root: T.Object3D, color: string, w: number, d: number, z: number, blending: T.Blending) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({
      map: glowMap(color), transparent: true, depthWrite: false, blending, polygonOffset: true, polygonOffsetFactor: -3,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0.03, z);
    root.add(mesh);
    return mesh;
  };
  return {
    physical, assemble, group, decal,
    chrome: physical('#c9ced2', 1, 0.2),
    alloy: physical('#8d9296', 0.95, 0.36),
    black: physical('#17191b', 0.15, 0.5),
    rubber: physical('#1a1a19', 0, 0.92),
    lens: new T.MeshBasicMaterial({ color: '#fff3d4' }),
    tail: new T.MeshBasicMaterial({ color: '#d8261c' }),
    // Night dims what the paint reflects, unless it reflects the night itself.
    dusk(phase: number) { for (const m of materials) m.envMapIntensity = envMap !== drawn ? 1 : 0.9 - 0.38 * phase; },
    // Without a map, go back to the drawn sky.
    reflect(map: T.Texture = drawn) {
      if (map === envMap) return;
      envMap = map;
      for (const m of materials) { m.envMap = map; m.needsUpdate = true; }
    },
  };
}
export type Kit = ReturnType<typeof createKit>;
