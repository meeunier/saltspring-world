import * as T from 'three';
import { outerFloats, pierWidth, rubRailWidth, type Float } from '../boats/salt-spring.ts';
import type { Point } from '../model.ts';

// Texture & UV contract for Salt Spring Marina's relightable PBR surfaces.
export const MARINA_SURFACE_CONTRACT = {
  dockPlanks: {
    colorMap: 'dock-planks-color',
    surfaceMap: 'dock-planks-surface',
    boardsPerTileU: 5,
    boardPitchMetres: 0.165,
    tileAlongMetres: 0.825, // 5 boards along float length -> planks run across the float
    tileAcrossMetres: 1.5, // wood grain runs along V -> across the float width
  },
  gangwayTread: {
    colorMap: 'gangway-tread-color',
    surfaceMap: 'gangway-tread-surface',
    tileAcrossMetres: 1.13,
    tileAlongMetres: 1.22,
  },
  aluminumRail: {
    surfaceMap: 'aluminum-rail-surface',
    tileMetres: 0.65,
  },
  pilingRust: {
    colorMap: 'piling-rust-color',
    surfaceMap: 'piling-rust-surface',
    tileMetres: 1.7,
  },
} as const;

export const MARINA_GANGWAY_HINGE = [-94, 3.78, -129] as const;
export const MARINA_GANGWAY_SPAN = [33, 38] as const;

type UVMode = 'plank-deck' | 'plank-rail' | 'gangway-tread' | 'aluminum-rail' | 'pontoon';

// Pure deterministic hash isolated from model.ts's global random() sequence.
function hash01(n: number) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

// Coastal sky + harbour reflection map attached ONLY to marina PBR materials (never mutates scene.environment).
export function createCoastalEnvMap() {
  const w = 128,
    h = 64;
  const data = new Uint8Array(w * h * 4);
  const sunDir = new T.Vector3(-0.82, 0.84, 0.59).normalize();
  const dir = new T.Vector3();
  const skyZenith = new T.Color('#4d92c9');
  const skyHorizon = new T.Color('#d7eaf5');
  const shoreBand = new T.Color('#425b51');
  const waterHorizon = new T.Color('#306473');
  const waterDeep = new T.Color('#132c36');
  const sunColor = new T.Color('#fff2d6');
  const col = new T.Color();

  for (let y = 0; y < h; y++) {
    // Three.js samples upward reflections at v=1. DataTexture has flipY disabled.
    const theta = (1 - (y + 0.5) / h) * Math.PI;
    const sinT = Math.sin(theta),
      cosT = Math.cos(theta);
    for (let x = 0; x < w; x++) {
      const phi = ((x + 0.5) / w - 0.5) * Math.PI * 2;
      dir.set(sinT * Math.cos(phi), cosT, sinT * Math.sin(phi));
      if (dir.y >= 0) {
        col.copy(skyHorizon).lerp(skyZenith, Math.pow(dir.y, 0.58));
        const sunDot = Math.max(0, dir.dot(sunDir));
        const glow = Math.pow(sunDot, 12) * 0.45 + Math.pow(sunDot, 96) * 0.9;
        col.r = Math.min(1, col.r + sunColor.r * glow);
        col.g = Math.min(1, col.g + sunColor.g * glow);
        col.b = Math.min(1, col.b + sunColor.b * glow);
      } else {
        const down = Math.min(1, -dir.y);
        if (down < 0.08) col.copy(skyHorizon).lerp(shoreBand, down / 0.08);
        else col.copy(waterHorizon).lerp(waterDeep, Math.pow((down - 0.08) / 0.92, 0.65));
      }
      const i = (y * w + x) * 4;
      data[i] = Math.round(col.r * 255);
      data[i + 1] = Math.round(col.g * 255);
      data[i + 2] = Math.round(col.b * 255);
      data[i + 3] = 255;
    }
  }
  const env = new T.DataTexture(data, w, h, T.RGBAFormat);
  env.mapping = T.EquirectangularReflectionMapping;
  env.colorSpace = T.LinearSRGBColorSpace;
  env.magFilter = env.minFilter = T.LinearFilter;
  env.generateMipmaps = env.flipY = false;
  env.needsUpdate = true;
  return env;
}

// Standard PBR material decoding packed linear RGB surface maps:
// R = OpenGL tangent-space normal X, G = normal Y (+Y up), B = linear roughness.
export function createPackedSurfaceMaterial(options: {
  color: string;
  roughness: number;
  metalness: number;
  normalScale: number;
  envMap: T.Texture;
  envMapIntensity: number;
  vertexColors?: boolean;
  maskMetalByRoughness?: boolean;
}) {
  const mat = new T.MeshStandardMaterial({
    color: options.color,
    roughness: options.roughness,
    metalness: options.metalness,
    normalScale: new T.Vector2(options.normalScale, options.normalScale),
    envMap: options.envMap,
    envMapIntensity: options.envMapIntensity,
    vertexColors: options.vertexColors ?? false,
  });

  const cacheKey = options.maskMetalByRoughness ? 'marina-packed-nxyr-perforated' : 'marina-packed-nxyr';
  mat.customProgramCacheKey = () => cacheKey;
  mat.userData.packedSurfaceContract = options.maskMetalByRoughness ? 'nxyr-perforated' : 'nxyr';
  mat.userData.baseEnvMapIntensity = options.envMapIntensity;

  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
        float roughnessFactor = roughness;
        float marinaPackedRough = 0.0;
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 marinaPackedSample = texture2D( normalMap, vNormalMapUv ).rgb;
          marinaPackedRough = marinaPackedSample.b;
          roughnessFactor = clamp( roughness * marinaPackedRough, 0.04, 1.0 );
        #endif
        `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        options.maskMetalByRoughness
          ? `
          float metalnessFactor = metalness;
          #ifdef USE_NORMALMAP_TANGENTSPACE
            metalnessFactor = mix( metalness, 0.06, smoothstep( 0.58, 0.84, marinaPackedRough ) );
          #endif
          `
          : '#include <metalnessmap_fragment>',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec2 marinaNormalXY = marinaPackedSample.rg * 2.0 - 1.0;
          vec3 mapN = vec3( marinaNormalXY, sqrt( saturate( 1.0 - dot( marinaNormalXY, marinaNormalXY ) ) ) );
          mapN.xy *= normalScale;
          normal = normalize( tbn * mapN );
        #endif
        `,
      );

    if (options.maskMetalByRoughness) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        `
        #include <aomap_fragment>
        #ifdef USE_NORMALMAP_TANGENTSPACE
          float cavityAO = mix( 1.0, 0.34, smoothstep( 0.62, 0.88, marinaPackedRough ) );
          reflectedLight.indirectDiffuse *= cavityAO;
          reflectedLight.indirectSpecular *= cavityAO;
        #endif
        `,
      );
    }
  };
  return mat;
}

export type MarinaMaterialSet = {
  dockPlanks: T.MeshStandardMaterial;
  gangwayTread: T.MeshStandardMaterial;
  aluminumRail: T.MeshStandardMaterial;
  galvanizedHardware: T.MeshStandardMaterial;
  pontoon: T.MeshStandardMaterial;
  pilingRust: T.MeshStandardMaterial;
  pilingCap: T.MeshStandardMaterial;
  pedestalBody: T.MeshStandardMaterial;
  pedestalTrim: T.MeshStandardMaterial;
  envMap: T.DataTexture;
  setLightPhase: (phase: number) => void;
};

export function createMarinaMaterials(): MarinaMaterialSet {
  const envMap = createCoastalEnvMap();
  const dockPlanks = createPackedSurfaceMaterial({
    color: '#c4b192',
    roughness: 1.0,
    metalness: 0.0,
    normalScale: 1.15,
    envMap,
    envMapIntensity: 0.28,
    vertexColors: true,
  });
  const gangwayTread = createPackedSurfaceMaterial({
    color: '#bfc5c9',
    roughness: 1.0,
    metalness: 0.78,
    normalScale: 1.25,
    envMap,
    envMapIntensity: 0.92,
    vertexColors: true,
    maskMetalByRoughness: true,
  });
  const aluminumRail = createPackedSurfaceMaterial({
    color: '#eef1f0',
    roughness: 0.92,
    metalness: 0.34,
    normalScale: 0.42,
    envMap,
    envMapIntensity: 0.82,
    vertexColors: true,
  });
  const galvanizedHardware = createPackedSurfaceMaterial({
    color: '#c7cfd4',
    roughness: 0.82,
    metalness: 0.76,
    normalScale: 0.45,
    envMap,
    envMapIntensity: 1.05,
  });
  const pontoon = new T.MeshStandardMaterial({
    color: '#4f585a',
    roughness: 0.76,
    metalness: 0.04,
    envMap,
    envMapIntensity: 0.25,
    vertexColors: true,
  });
  pontoon.userData.baseEnvMapIntensity = 0.25;

  const pilingRust = createPackedSurfaceMaterial({
    color: '#6b4736',
    roughness: 1.0,
    metalness: 0.16,
    normalScale: 1.1,
    envMap,
    envMapIntensity: 0.36,
    vertexColors: true,
  });
  const pilingCap = new T.MeshStandardMaterial({
    color: '#eae3d3',
    roughness: 0.56,
    metalness: 0.12,
    envMap,
    envMapIntensity: 0.45,
  });
  pilingCap.userData.baseEnvMapIntensity = 0.45;

  const pedestalBody = createPackedSurfaceMaterial({
    color: '#ecece4',
    roughness: 0.88,
    metalness: 0.18,
    normalScale: 0.28,
    envMap,
    envMapIntensity: 0.55,
  });
  const pedestalTrim = new T.MeshStandardMaterial({
    color: '#343c41',
    roughness: 0.54,
    metalness: 0.3,
    envMap,
    envMapIntensity: 0.5,
  });
  pedestalTrim.userData.baseEnvMapIntensity = 0.5;

  const envMats = [
    dockPlanks,
    gangwayTread,
    aluminumRail,
    galvanizedHardware,
    pontoon,
    pilingRust,
    pilingCap,
    pedestalBody,
    pedestalTrim,
  ];
  let lastPhase = NaN;
  const setLightPhase = (phase: number) => {
    if (Math.abs(phase - lastPhase) < 0.005) return;
    lastPhase = phase;
    const scale =
      phase <= 1 ? T.MathUtils.lerp(1.0, 0.56, phase) : T.MathUtils.lerp(0.56, 0.14, Math.min(1, phase - 1));
    for (const mat of envMats) mat.envMapIntensity = (mat.userData.baseEnvMapIntensity as number) * scale;
  };

  return {
    dockPlanks,
    gangwayTread,
    aluminumRail,
    galvanizedHardware,
    pontoon,
    pilingRust,
    pilingCap,
    pedestalBody,
    pedestalTrim,
    envMap,
    setLightPhase,
  };
}

// Stream packed PBR WebP maps asynchronously without blocking first paint; failures leave fallback PBR active.
export function marinaTextureLoader(materials: MarinaMaterialSet, refresh: () => void) {
  // Include the shore approach and outer floats. Retain flat colours for distant views.
  const bounds = new T.Box3(new T.Vector3(-100, -3, -151), new T.Vector3(90, 6, 60));
  let requested = false;
  return (eye: T.Vector3) => {
    if (requested || bounds.distanceToPoint(eye) > 110) return;
    requested = true;
    void loadMarinaTextures(materials, refresh);
  };
}

export async function loadMarinaTextures(materials: MarinaMaterialSet, refresh: () => void) {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return false;
  const loader = new T.TextureLoader();
  const loadTex = async (filename: string, srgb: boolean) => {
    const tex = await loader.loadAsync(new URL(`./${filename}.webp`, import.meta.url).href);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  try {
    const [dockColor, dockSurface, treadColor, treadSurface, railSurface, pilingColor, pilingSurface] =
      await Promise.all([
        loadTex(MARINA_SURFACE_CONTRACT.dockPlanks.colorMap, true),
        loadTex(MARINA_SURFACE_CONTRACT.dockPlanks.surfaceMap, false),
        loadTex(MARINA_SURFACE_CONTRACT.gangwayTread.colorMap, true),
        loadTex(MARINA_SURFACE_CONTRACT.gangwayTread.surfaceMap, false),
        loadTex(MARINA_SURFACE_CONTRACT.aluminumRail.surfaceMap, false),
        loadTex(MARINA_SURFACE_CONTRACT.pilingRust.colorMap, true),
        loadTex(MARINA_SURFACE_CONTRACT.pilingRust.surfaceMap, false),
      ]);
    materials.dockPlanks.map = dockColor;
    materials.dockPlanks.normalMap = dockSurface;
    materials.dockPlanks.color.set('#ffffff');
    materials.dockPlanks.needsUpdate = true;

    materials.gangwayTread.map = treadColor;
    materials.gangwayTread.normalMap = treadSurface;
    materials.gangwayTread.color.set('#ffffff');
    materials.gangwayTread.needsUpdate = true;

    for (const m of [materials.aluminumRail, materials.galvanizedHardware, materials.pedestalBody]) {
      m.normalMap = railSurface;
      m.needsUpdate = true;
    }
    materials.pilingRust.map = pilingColor;
    materials.pilingRust.normalMap = pilingSurface;
    materials.pilingRust.color.set('#ffffff');
    materials.pilingRust.needsUpdate = true;
    refresh();
    return true;
  } catch (error) {
    console.warn('Using fallback marina surface materials', error);
    return false;
  }
}

// Shared built-in Three.js primitives used to build merged UV-projected marina geometry cleanly.
const unitBox = new T.BoxGeometry();
const unitTube = new T.CylinderGeometry(1, 1, 1, 10, 1, true);
const tmpObj = new T.Object3D();
const tmpVec = new T.Vector3();
const tmpNor = new T.Vector3();
const tmpMat3 = new T.Matrix3();
const upAxis = new T.Vector3(0, 1, 0);

function projectBoxUV(
  mode: UVMode,
  sx: number,
  sy: number,
  sz: number,
  nx: number,
  ny: number,
  nz: number,
  w: number,
  h: number,
  d: number,
  uOff: number,
  vOff: number,
  rawU: number,
  rawV: number,
): [number, number] {
  if (mode === 'plank-deck') {
    const { tileAlongMetres, tileAcrossMetres } = MARINA_SURFACE_CONTRACT.dockPlanks;
    if (Math.abs(ny) > 0.5) return [uOff + (sz + d / 2) / tileAlongMetres, vOff + (sx + w / 2) / tileAcrossMetres];
    if (Math.abs(nx) > 0.5) return [uOff + (sz + d / 2) / tileAlongMetres, vOff + (sy + h / 2) / tileAcrossMetres];
    return [0.09 + ((sy + h / 2) / tileAlongMetres) * 0.6, vOff + (sx + w / 2) / tileAcrossMetres];
  }
  if (mode === 'plank-rail') {
    const { tileAcrossMetres } = MARINA_SURFACE_CONTRACT.dockPlanks;
    const across = Math.abs(nx) > 0.5 ? sy : sx;
    const along = Math.abs(nz) > 0.5 ? sy : sz + d / 2;
    return [0.65 + (uOff % 0.06) + (across + 0.06) * 0.55, vOff + along / tileAcrossMetres];
  }
  if (mode === 'gangway-tread') {
    const { tileAcrossMetres, tileAlongMetres } = MARINA_SURFACE_CONTRACT.gangwayTread;
    if (Math.abs(ny) > 0.5) return [(sx + w / 2) / tileAcrossMetres, (d / 2 - sz) / tileAlongMetres];
    return [0.05 + rawU * 0.9, 0.01 + rawV * 0.012];
  }
  const tile = mode === 'aluminum-rail' ? MARINA_SURFACE_CONTRACT.aluminumRail.tileMetres : 1.0;
  return [(Math.abs(nz) > 0.5 ? sx : sz) / tile, (Math.abs(ny) > 0.5 ? sx : sy) / tile];
}

class MeshBatch {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private readonly useColor: boolean;

  constructor(useColor = true) {
    this.useColor = useColor;
  }

  get empty() {
    return this.idx.length === 0;
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    opts: {
      yaw?: number;
      pitch?: number;
      uvMode?: UVMode;
      uOff?: number;
      vOff?: number;
      tint?: [number, number, number];
      bottomShade?: number;
    } = {},
  ) {
    const { yaw = 0, pitch = 0, uvMode = 'aluminum-rail', uOff = 0, vOff = 0, tint = [1, 1, 1], bottomShade = 1 } = opts;
    tmpObj.position.set(x, y, z);
    tmpObj.rotation.set(pitch, yaw, 0, 'YXZ');
    tmpObj.scale.set(1, 1, 1);
    tmpObj.updateMatrix();
    tmpMat3.getNormalMatrix(tmpObj.matrix);

    const base = this.pos.length / 3;
    const pAttr = unitBox.attributes.position;
    const nAttr = unitBox.attributes.normal;
    const uAttr = unitBox.attributes.uv;
    for (let i = 0; i < pAttr.count; i++) {
      const px = pAttr.getX(i),
        py = pAttr.getY(i),
        pz = pAttr.getZ(i);
      const sx = px * w,
        sy = py * h,
        sz = pz * d;
      const nx = nAttr.getX(i),
        ny = nAttr.getY(i),
        nz = nAttr.getZ(i);
      tmpVec.set(sx, sy, sz).applyMatrix4(tmpObj.matrix);
      tmpNor.set(nx, ny, nz).applyMatrix3(tmpMat3).normalize();
      const [u, v] = projectBoxUV(uvMode, sx, sy, sz, nx, ny, nz, w, h, d, uOff, vOff, uAttr.getX(i), uAttr.getY(i));
      this.pos.push(tmpVec.x, tmpVec.y, tmpVec.z);
      this.nor.push(tmpNor.x, tmpNor.y, tmpNor.z);
      this.uv.push(u, v);
      if (this.useColor) {
        const shade = (py < 0 ? bottomShade : 1) * (ny < -0.5 ? 0.65 : Math.abs(ny) < 0.5 && uvMode === 'plank-deck' ? 0.9 : 1);
        this.col.push(tint[0] * shade, tint[1] * shade, tint[2] * shade);
      }
    }
    const index = unitBox.index!;
    for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i));
  }

  tube(a: [number, number, number], b: [number, number, number], radius: number) {
    const start = new T.Vector3(...a);
    const delta = new T.Vector3(...b).sub(start);
    const len = delta.length();
    if (len < 1e-5) return;
    tmpObj.position.copy(start).addScaledVector(delta, 0.5);
    tmpObj.quaternion.setFromUnitVectors(upAxis, delta.divideScalar(len));
    tmpObj.scale.set(radius, len, radius);
    tmpObj.updateMatrix();
    tmpMat3.getNormalMatrix(tmpObj.matrix);

    const base = this.pos.length / 3;
    const pAttr = unitTube.attributes.position;
    const nAttr = unitTube.attributes.normal;
    const uAttr = unitTube.attributes.uv;
    const tile = MARINA_SURFACE_CONTRACT.aluminumRail.tileMetres;
    const circ = (2 * Math.PI * radius) / tile;
    for (let i = 0; i < pAttr.count; i++) {
      tmpVec.fromBufferAttribute(pAttr, i).applyMatrix4(tmpObj.matrix);
      tmpNor.fromBufferAttribute(nAttr, i).applyMatrix3(tmpMat3).normalize();
      this.pos.push(tmpVec.x, tmpVec.y, tmpVec.z);
      this.nor.push(tmpNor.x, tmpNor.y, tmpNor.z);
      this.uv.push((uAttr.getY(i) * len) / tile, uAttr.getX(i) * circ);
      if (this.useColor) this.col.push(1, 1, 1);
    }
    const index = unitTube.index!;
    for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i));
  }

  build() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    if (this.useColor) geo.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    geo.computeBoundingSphere();
    return geo;
  }
}

// Clip a 2D segment against an oriented float rectangle so bull rails never cross T/X junctions.
function segmentBoxOverlap(p0: Point, p1: Point, floatDef: Float, margin: number): [number, number] | undefined {
  const [[ax, az], [bx, bz], width] = floatDef;
  const dx = bx - ax,
    dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return undefined;
  const ux = dx / len,
    uz = dz / len;
  const q0x = (p0[0] - ax) * ux + (p0[1] - az) * uz;
  const q0y = (p0[0] - ax) * uz - (p0[1] - az) * ux;
  const q1x = (p1[0] - ax) * ux + (p1[1] - az) * uz;
  const q1y = (p1[0] - ax) * uz - (p1[1] - az) * ux;
  let t0 = 0,
    t1 = 1;
  const vx = q1x - q0x,
    vy = q1y - q0y;
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  const halfW = width / 2 + margin;
  return clip(-vx, q0x + margin) &&
    clip(vx, len + margin - q0x) &&
    clip(-vy, q0y + halfW) &&
    clip(vy, halfW - q0y) &&
    t1 > t0
    ? [t0, t1]
    : undefined;
}

export function clipBullRailIntervals(
  p0: Point,
  p1: Point,
  floatIndex: number,
  floats: readonly Float[],
  extraExclusions: readonly Float[] = [],
  margin = 0.08,
): [number, number][] {
  let intervals: [number, number][] = [[0, 1]];
  const subtract = (cut: [number, number]) => {
    const next: [number, number][] = [];
    for (const [a, b] of intervals) {
      if (cut[1] <= a || cut[0] >= b) next.push([a, b]);
      else {
        if (cut[0] > a + 1e-4) next.push([a, cut[0]]);
        if (cut[1] < b - 1e-4) next.push([cut[1], b]);
      }
    }
    intervals = next;
  };
  for (let j = 0; j < floats.length; j++) {
    if (j === floatIndex) continue;
    const hit = segmentBoxOverlap(p0, p1, floats[j], margin);
    if (hit) subtract(hit);
  }
  for (const box of extraExclusions) {
    const hit = segmentBoxOverlap(p0, p1, box, margin);
    if (hit) subtract(hit);
  }
  return intervals;
}

function createPilingGeometry(radius: number, height: number, centerY: number) {
  const geo = new T.CylinderGeometry(radius, radius, height, 16, 4, true);
  const pos = geo.attributes.position,
    uv = geo.attributes.uv;
  const colors = new Float32Array(pos.count * 3);
  const circ = 2 * Math.PI * radius;
  const tile = MARINA_SURFACE_CONTRACT.pilingRust.tileMetres;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    uv.setXY(i, (uv.getX(i) * circ) / tile, (y + height / 2) / tile);
    const stain = T.MathUtils.smoothstep(y + centerY, -0.5, 1.35);
    colors[i * 3] = T.MathUtils.lerp(0.46, 1, stain);
    colors[i * 3 + 1] = T.MathUtils.lerp(0.54, 1, stain);
    colors[i * 3 + 2] = T.MathUtils.lerp(0.42, 1, stain);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

function createCleatGeometry() {
  const b = new MeshBatch(false);
  b.box(0, 0.008, 0, 0.048, 0.016, 0.13);
  for (const s of [-1, 1]) b.box(0, 0.028, s * 0.032, 0.024, 0.028, 0.024);
  b.box(0, 0.048, 0, 0.03, 0.02, 0.24);
  return b.build();
}

function createBoltGeometry() {
  const geo = new T.CylinderGeometry(0.021, 0.024, 0.014, 8);
  geo.translate(0, 0.007, 0);
  geo.computeBoundingSphere();
  return geo;
}

function createPileHoopGeometry() {
  const b = new MeshBatch(false);
  const r = 0.335,
    sides = 8;
  const sideLen = 2 * r * Math.tan(Math.PI / sides) + 0.03;
  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2;
    b.box(Math.sin(ang) * r, 0, Math.cos(ang) * r, sideLen, 0.11, 0.042, { yaw: ang });
  }
  return b.build();
}

// Build Salt Spring Marina's articulated gangway + fixed white-silver truss approach + shore apron.
export function buildSaltSpringGangway(scene: T.Object3D, materials: MarinaMaterialSet): (level: number) => void {
  const [hx, hy, hz] = MARINA_GANGWAY_HINGE;
  const [dx, dz] = MARINA_GANGWAY_SPAN;
  const length = Math.hypot(dx, dz);

  const hinge = new T.Group();
  hinge.name = 'Salt Spring Marina gangway';
  const rampTread = new MeshBatch(true),
    rampRails = new MeshBatch(true),
    rampHardware = new MeshBatch(false);

  rampTread.box(0, 0.145, length / 2, 2.26, 0.08, length - 0.12, { uvMode: 'gangway-tread' });
  const bays = Math.floor(length / 2);
  for (const side of [-1, 1]) {
    rampHardware.box(side * 1.155, 0.015, length / 2, 0.12, 0.34, length);
    rampHardware.box(side * 1.132, 0.255, length / 2, 0.056, 0.14, length - 0.08);
    rampRails.box(side * 1.185, 0.3, length / 2, 0.095, 0.095, length, { tint: [0.97, 0.98, 0.99] });
    rampRails.box(side * 1.18, 0.68, length / 2, 0.052, 0.056, length, { tint: [0.98, 0.99, 1] });
    rampRails.box(side * 1.185, 1.205, length / 2, 0.115, 0.11, length + 0.08);
    for (let i = 0; i <= bays; i++) {
      const zPos = Math.min(length - 0.06, i * 2);
      rampRails.box(side * 1.185, 0.72, zPos, 0.082, 0.94, 0.082, { tint: [0.97, 0.98, 0.99] });
      rampHardware.box(side * 1.16, 0.2, zPos, 0.14, 0.024, 0.15);
      rampHardware.tube([side * 1.145, 0.92, zPos], [side * 1.055, 0.955, zPos], 0.014);
      rampHardware.box(side * 1.145, 0.92, zPos, 0.018, 0.075, 0.055);
      if (i < bays) {
        const zNext = Math.min(length - 0.06, (i + 1) * 2);
        const span = zNext - zPos;
        rampRails.box(side * 1.185, 0.745, (zPos + zNext) / 2, 0.066, 0.072, Math.hypot(span, 0.81), {
          pitch: (i % 2 ? 1 : -1) * Math.atan2(0.81, span),
          tint: [0.96, 0.97, 0.99],
        });
      }
    }
    rampHardware.tube([side * 1.055, 0.955, 0.08], [side * 1.055, 0.955, length - 0.08], 0.023);
    rampHardware.tube([side * 1.055, 0.955, 0.08], [side * 1.155, 0.955, 0.06], 0.022);
    rampHardware.tube([side * 1.055, 0.955, length - 0.08], [side * 1.155, 0.955, length - 0.06], 0.022);
  }
  for (let z = 0.2; z < length; z += 2) rampHardware.box(0, 0.03, z, 2.24, 0.14, 0.08);
  rampHardware.box(0, 0.145, length + 0.26, 2.26, 0.026, 0.62, { pitch: 0.15 });
  rampHardware.box(0, 0.194, 0.04, 2.34, 0.024, 0.42);
  for (const side of [-1, 1]) rampHardware.box(side * 1.16, 0.04, -0.02, 0.18, 0.16, 0.22);

  for (const [batch, mat, name] of [
    [rampTread, materials.gangwayTread, 'gangway perforated tread'],
    [rampRails, materials.aluminumRail, 'gangway truss rails'],
    [rampHardware, materials.galvanizedHardware, 'gangway hardware'],
  ] as const) {
    const mesh = new T.Mesh(batch.build(), mat);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    hinge.add(mesh);
  }
  hinge.position.set(hx, hy, hz);
  hinge.rotation.order = 'YXZ';
  hinge.rotation.y = Math.atan2(dx, dz);
  scene.add(hinge);

  // Fixed approach truss + shore landing apron.
  const approachGroup = new T.Group();
  approachGroup.name = 'Salt Spring Marina fixed approach';
  const aStart: Point = [-97.29, -145],
    aEnd: Point = [-94, -129];
  const adx = aEnd[0] - aStart[0],
    adz = aEnd[1] - aStart[1];
  const aLen = Math.hypot(adx, adz);

  const apronTread = new MeshBatch(true),
    apronTrim = new MeshBatch(false);
  apronTread.box(-97.75, 3.81, -147.291, 3.014, 0.39, 5.151, {
    yaw: 0.204,
    uvMode: 'gangway-tread',
    tint: [0.91, 0.9, 0.87],
  });
  for (const side of [-1, 1]) {
    apronTrim.box(
      -97.75 + Math.cos(0.204) * side * 1.46,
      3.94,
      -147.291 - Math.sin(0.204) * side * 1.46,
      0.11,
      0.22,
      5.16,
      { yaw: 0.204 },
    );
  }
  const apronMesh = new T.Mesh(apronTread.build(), materials.gangwayTread);
  const apronTrimMesh = new T.Mesh(apronTrim.build(), materials.galvanizedHardware);
  apronMesh.name = 'gangway shore apron';
  apronMesh.castShadow = apronMesh.receiveShadow = apronTrimMesh.castShadow = apronTrimMesh.receiveShadow = true;
  approachGroup.add(apronMesh, apronTrimMesh);

  const fixedLocal = new T.Group();
  fixedLocal.position.set((aStart[0] + aEnd[0]) / 2, 3.75, (aStart[1] + aEnd[1]) / 2);
  fixedLocal.rotation.y = Math.atan2(adx, adz);
  const fixedTread = new MeshBatch(true),
    fixedRails = new MeshBatch(true),
    fixedHardware = new MeshBatch(false);
  fixedTread.box(0, 0.171, 0, 2.56, 0.08, aLen, { uvMode: 'gangway-tread', tint: [0.97, 0.97, 0.96] });
  const step = aLen / 10;
  for (const side of [-1, 1]) {
    fixedHardware.box(side * 1.35, -0.02, 0, 0.15, 0.38, aLen + 0.1);
    fixedHardware.box(side * 1.29, 0.28, 0, 0.056, 0.14, aLen);
    fixedRails.box(side * 1.328, 0.322, 0, 0.116, 0.125, aLen + 0.08, { tint: [0.97, 0.98, 0.99] });
    fixedRails.box(side * 1.325, 0.83, 0, 0.056, 0.06, aLen, { tint: [0.98, 0.99, 1] });
    fixedRails.box(side * 1.328, 1.386, 0, 0.122, 0.126, aLen + 0.12);
    for (let j = 0; j <= 10; j++) {
      const zLocal = -aLen / 2 + j * step;
      if (j % 2 === 0) {
        fixedRails.box(side * 1.328, 0.83, zLocal, 0.098, 1.15, 0.098, { tint: [0.97, 0.98, 0.99] });
        fixedHardware.box(side * 1.3, 0.22, zLocal, 0.16, 0.026, 0.16);
        fixedHardware.tube([side * 1.28, 1.09, zLocal], [side * 1.18, 1.12, zLocal], 0.014);
      }
      if (j < 10) {
        fixedRails.box(side * 1.328, 0.845, zLocal + step / 2, 0.088, 0.095, Math.hypot(step, 0.97), {
          pitch: (j % 2 ? 1 : -1) * Math.atan2(0.97, step),
          tint: [0.96, 0.97, 0.99],
        });
      }
    }
    fixedHardware.tube([side * 1.18, 1.12, -aLen / 2 + 0.08], [side * 1.18, 1.12, aLen / 2 - 0.08], 0.023);
  }
  for (let j = 0; j <= 10; j++) {
    const zLocal = -aLen / 2 + j * step;
    fixedHardware.box(0, -0.04, zLocal, 2.66, 0.18, 0.1);
    if (j % 5 === 0) fixedHardware.box(0, -0.22, zLocal, 3.05, 0.22, 0.24);
  }
  for (const [batch, mat, name] of [
    [fixedTread, materials.gangwayTread, 'fixed approach tread'],
    [fixedRails, materials.aluminumRail, 'fixed approach rails'],
    [fixedHardware, materials.galvanizedHardware, 'fixed approach hardware'],
  ] as const) {
    const mesh = new T.Mesh(batch.build(), mat);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    fixedLocal.add(mesh);
  }
  approachGroup.add(fixedLocal);

  const approachPilings = new T.InstancedMesh(createPilingGeometry(0.165, 7, 0.229), materials.pilingRust, 6);
  approachPilings.name = 'fixed approach pilings';
  approachPilings.castShadow = approachPilings.receiveShadow = true;
  let pIdx = 0;
  for (const side of [-1, 1]) {
    for (const j of [0, 5, 10]) {
      tmpObj.position.set(-97.29 + 1.328 * side + j * 0.329, 0.229, -145 + j * 1.6);
      tmpObj.rotation.set(0, hash01(pIdx * 17 + 3) * Math.PI * 2, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      approachPilings.setMatrixAt(pIdx++, tmpObj.matrix);
    }
  }
  approachGroup.add(approachPilings);
  scene.add(approachGroup);

  return (level: number) => {
    hinge.rotation.x = Math.atan2(hy - level - 0.63, length);
    hinge.scale.z = 1 / Math.cos(hinge.rotation.x);
  };
}

// Build Salt Spring Marina's 43 floats in spatially cullable clusters (110 m cells) with
// distance-culled fine hardware (bolts/cleats/pile hoops) via detail.ts's userData.counts.
export function buildSaltSpringFloats(
  floatsGroup: T.Object3D,
  scene: T.Object3D,
  marinaFloats: readonly Float[],
  materials: MarinaMaterialSet,
) {
  type Cell = { deck: MeshBatch; rail: MeshBatch; pontoon: MeshBatch };
  const cells = new Map<string, Cell>();
  const getCell = (x: number, z: number) => {
    const key = `${Math.floor(x / 110)},${Math.floor(z / 110)}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { deck: new MeshBatch(true), rail: new MeshBatch(true), pontoon: new MeshBatch(true) };
      cells.set(key, cell);
    }
    return cell;
  };

  const pedestalBody = new MeshBatch(false),
    pedestalTrim = new MeshBatch(false);
  const boltMatrices: T.Matrix4[] = [],
    cleatMatrices: T.Matrix4[] = [],
    hoopMatrices: T.Matrix4[] = [];
  const pilingsData: { x: number; z: number; seed: number }[] = [];
  const gangwayOpening: Float = [
    [-62.6, -92.8],
    [-59.2, -88.9],
    2.7,
  ];

  for (let idx = 0; idx < marinaFloats.length; idx++) {
    const [a, b, width] = marinaFloats[idx];
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    const length = Math.hypot(dx, dz),
      yaw = Math.atan2(dx, dz);
    const midX = (a[0] + b[0]) / 2,
      midZ = (a[1] + b[1]) / 2;
    const uv = (t: number, side: number): Point => [
      a[0] + dx * t + (dz * side) / length,
      a[1] + dz * t - (dx * side) / length,
    ];
    const cell = getCell(midX, midZ);
    // At each outer junction one plank run must cover the other. The east-west
    // walkway crosses floats 0, 2, 3 and 4. The eastern finger crosses float 2.
    const upperRun = idx === 1 || idx === 5;
    const yBias = idx < outerFloats.length
      ? (upperRun ? 0.006 : 0.003)
      : (Math.abs(width - pierWidth) < 0.05 ? 0.0015 : 0);
    const hVal = hash01(idx * 97 + 13),
      hWarm = hash01(idx * 53 + 7);
    const deckTint: [number, number, number] = [
      0.96 + hVal * 0.07 + (hWarm - 0.5) * 0.04,
      0.96 + hVal * 0.06,
      0.95 + hVal * 0.06 - (hWarm - 0.5) * 0.04,
    ];
    const railTint: [number, number, number] = [deckTint[0] * 0.96, deckTint[1] * 0.91, deckTint[2] * 0.84];

    cell.pontoon.box(midX, 0.22, midZ, width, 0.65, length, {
      yaw,
      uvMode: 'pontoon',
      tint: [0.95, 0.98, 1],
      bottomShade: 0.44,
    });
    cell.deck.box(midX, 0.6 + yBias, midZ, width + 0.08, 0.21, length, {
      yaw,
      uvMode: 'plank-deck',
      uOff: Math.floor(hash01(idx * 31 + 5) * 5) * 0.2,
      vOff: hash01(idx * 41 + 11) * 0.75,
      tint: deckTint,
    });

    for (const side of [-1, 1]) {
      const exposed = clipBullRailIntervals(
        uv(0, (side * width) / 2),
        uv(1, (side * width) / 2),
        idx,
        marinaFloats,
        [gangwayOpening],
        0.1,
      );
      for (const [t0, t1] of exposed) {
        const segLen = (t1 - t0) * length;
        if (segLen < 0.22) continue;
        const [rx, rz] = uv((t0 + t1) / 2, (side * width) / 2);
        cell.rail.box(rx, 0.774 + yBias, rz, rubRailWidth, 0.088, segLen, {
          yaw,
          uvMode: 'plank-rail',
          uOff: hash01(idx * 19 + side + 40) * 0.05,
          vOff: (t0 * length) / MARINA_SURFACE_CONTRACT.dockPlanks.tileAcrossMetres,
          tint: railTint,
        });
        cell.pontoon.box(rx, 0.56 + yBias, rz, rubRailWidth * 0.92, 0.24, segLen, {
          yaw,
          uvMode: 'pontoon',
          tint: [0.68, 0.66, 0.64],
          bottomShade: 0.75,
        });

        const boltSteps = Math.max(2, Math.round(segLen / 1.25) + 1);
        for (let bi = 0; bi < boltSteps; bi++) {
          const bt = T.MathUtils.lerp(t0 + 0.12 / length, t1 - 0.12 / length, bi / Math.max(1, boltSteps - 1));
          if (bt < t0 || bt > t1) continue;
          const [bx, bz] = uv(bt, (side * width) / 2);
          cell.rail.box(bx, 0.718 + yBias, bz, rubRailWidth * 0.94, 0.026, 0.16, {
            yaw,
            uvMode: 'plank-rail',
            tint: [railTint[0] * 0.78, railTint[1] * 0.74, railTint[2] * 0.68],
          });
          tmpObj.position.set(bx, 0.818 + yBias, bz);
          tmpObj.rotation.set(0, yaw, 0);
          tmpObj.scale.set(1, 1, 1);
          tmpObj.updateMatrix();
          boltMatrices.push(tmpObj.matrix.clone());
        }

        const cleatSpacing = width < 1.3 ? 3.8 : 5.2;
        if (segLen >= 2.2) {
          const count = Math.max(1, Math.floor((segLen - 0.8) / cleatSpacing));
          for (let ci = 0; ci < count; ci++) {
            const ct = T.MathUtils.lerp(t0 + 0.5 / length, t1 - 0.5 / length, (ci + 0.5) / count);
            const [cx, cz] = uv(ct, (side * width) / 2);
            tmpObj.position.set(cx, 0.818 + yBias, cz);
            tmpObj.rotation.set(0, yaw, 0);
            tmpObj.scale.set(1, 1, 1);
            tmpObj.updateMatrix();
            cleatMatrices.push(tmpObj.matrix.clone());
          }
        }
      }
    }

    for (const endT of [0, 1]) {
      const endExposed = clipBullRailIntervals(
        uv(endT, -width / 2),
        uv(endT, width / 2),
        idx,
        marinaFloats,
        [gangwayOpening],
        0.12,
      );
      for (const [t0, t1] of endExposed) {
        const span = (t1 - t0) * width;
        if (span < 0.45) continue;
        const [ex, ez] = uv(endT, ((t0 + t1) / 2 - 0.5) * width);
        cell.rail.box(ex, 0.774 + yBias, ez, rubRailWidth, 0.088, span, {
          yaw: yaw + Math.PI / 2,
          uvMode: 'plank-rail',
          tint: railTint,
        });
      }
    }

    for (let i = 0; i < length; i += 15) {
      const [px, pz] = uv(i / length, width / 2 + 0.25);
      pilingsData.push({ x: px, z: pz, seed: idx * 37 + i });
      tmpObj.position.set(px, 0.62, pz);
      tmpObj.rotation.set(0, yaw, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      hoopMatrices.push(tmpObj.matrix.clone());

      const [u, v] = uv(i / length, -width / 2 + 0.24);
      pedestalBody.box(u, 1.13, v, 0.39, 0.93, 0.39, { yaw });
      pedestalTrim.box(u, 0.72, v, 0.43, 0.07, 0.43, { yaw });
      pedestalTrim.box(u, 1.16, v, 0.405, 0.36, 0.24, { yaw });
      pedestalTrim.box(u, 1.56, v, 0.42, 0.05, 0.42, { yaw });
    }
  }

  for (const [key, cell] of cells) {
    for (const [batch, mat, label] of [
      [cell.deck, materials.dockPlanks, `Salt Spring Marina timber decks ${key}`],
      [cell.rail, materials.dockPlanks, `Salt Spring Marina bull rails ${key}`],
      [cell.pontoon, materials.pontoon, `Salt Spring Marina pontoons ${key}`],
    ] as const) {
      if (batch.empty) continue;
      const mesh = new T.Mesh(batch.build(), mat);
      mesh.name = label;
      mesh.castShadow = mesh.receiveShadow = true;
      floatsGroup.add(mesh);
    }
  }
  for (const [batch, mat, label] of [
    [pedestalBody, materials.pedestalBody, 'Salt Spring Marina power pedestals'],
    [pedestalTrim, materials.pedestalTrim, 'Salt Spring Marina pedestal trim'],
  ] as const) {
    if (batch.empty) continue;
    const mesh = new T.Mesh(batch.build(), mat);
    mesh.name = label;
    mesh.castShadow = mesh.receiveShadow = true;
    floatsGroup.add(mesh);
  }

  // Distance-culled instanced hardware hooks into detail.ts's detailLevel() via userData.counts.
  const addHardware = (
    geo: T.BufferGeometry,
    matrices: T.Matrix4[],
    name: string,
    castShadow: boolean,
    counts: [number, number, number],
  ) => {
    if (!matrices.length) return;
    const mesh = new T.InstancedMesh(geo, materials.galvanizedHardware, matrices.length);
    mesh.name = name;
    for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
    mesh.computeBoundingSphere();
    mesh.userData.counts = counts;
    mesh.receiveShadow = true;
    mesh.castShadow = castShadow;
    floatsGroup.add(mesh);
  };
  addHardware(createBoltGeometry(), boltMatrices, 'dock carriage bolts', false, [boltMatrices.length, 0, 0]);
  addHardware(createCleatGeometry(), cleatMatrices, 'dock cleats', true, [cleatMatrices.length, cleatMatrices.length, 0]);
  addHardware(createPileHoopGeometry(), hoopMatrices, 'dock pile hoops', true, [hoopMatrices.length, hoopMatrices.length, 0]);

  if (pilingsData.length) {
    const pilings = new T.InstancedMesh(createPilingGeometry(0.27, 10, -1.5), materials.pilingRust, pilingsData.length);
    const caps = new T.InstancedMesh(new T.CylinderGeometry(0.285, 0.285, 0.19, 16), materials.pilingCap, pilingsData.length);
    pilings.name = 'Salt Spring Marina pilings';
    caps.name = 'Salt Spring Marina piling caps';
    pilings.castShadow = pilings.receiveShadow = caps.castShadow = caps.receiveShadow = true;
    for (let i = 0; i < pilingsData.length; i++) {
      const { x, z, seed } = pilingsData[i];
      tmpObj.position.set(x, -1.5, z);
      tmpObj.rotation.set(0, hash01(seed * 29 + 3) * Math.PI * 2, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      pilings.setMatrixAt(i, tmpObj.matrix);
      tmpObj.position.set(x, 3.52, z);
      tmpObj.updateMatrix();
      caps.setMatrixAt(i, tmpObj.matrix);
    }
    pilings.computeBoundingSphere();
    caps.computeBoundingSphere();
    scene.add(pilings, caps);
  }
}
