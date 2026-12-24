import * as T from 'three';
import { outerFloats, pierWidth, rubRailWidth, type Float } from '../boats/salt-spring.ts';
import { approach, dockFittings, hingeAt, levelSpan, rampFoot, rampSpan, shedFloat, walkway } from './sites.ts';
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
    tileAcrossMetres: 1.14,
    tileAlongMetres: 1.216,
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

type UVMode = 'plank-deck' | 'plank-rail' | 'gangway-tread' | 'aluminum-rail';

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
  const skyZenith = new T.Color('#7f9fb8');
  const skyHorizon = new T.Color('#d3dde2');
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
  openCells?: boolean;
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

  const cacheKey = options.openCells ? 'marina-packed-nxyr-perforated' : 'marina-packed-nxyr';
  mat.customProgramCacheKey = () => cacheKey;
  mat.userData.packedSurfaceContract = options.openCells ? 'nxyr-perforated' : 'nxyr';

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

    if (options.openCells) {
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
    color: '#8c8478',
    roughness: 1.0,
    metalness: 0,
    normalScale: 1.1,
    envMap,
    envMapIntensity: 0.3,
    vertexColors: true,
    openCells: true,
  });
  const aluminumRail = createPackedSurfaceMaterial({
    color: '#d3d5d2',
    roughness: 0.86,
    metalness: 0.42,
    normalScale: 0.42,
    envMap,
    envMapIntensity: 0.74,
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
    color: '#23282a',
    roughness: 0.7,
    metalness: 0.04,
    envMap,
    envMapIntensity: 0.25,
    vertexColors: true,
  });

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

  const pedestalBody = createPackedSurfaceMaterial({
    color: '#b3b6b5',
    roughness: 0.62,
    metalness: 0.55,
    normalScale: 0.34,
    envMap,
    envMapIntensity: 0.85,
  });

  const materials = {
    dockPlanks,
    gangwayTread,
    aluminumRail,
    galvanizedHardware,
    pontoon,
    pilingRust,
    pilingCap,
    pedestalBody,
  };
  const reflections = Object.values(materials).map((mat) => [mat, mat.envMapIntensity] as const);
  let lastPhase = NaN;
  const setLightPhase = (phase: number) => {
    if (Math.abs(phase - lastPhase) < 0.005) return;
    lastPhase = phase;
    const scale =
      phase <= 1 ? T.MathUtils.lerp(1.0, 0.56, phase) : T.MathUtils.lerp(0.56, 0.14, Math.min(1, phase - 1));
    for (const [mat, intensity] of reflections) mat.envMapIntensity = intensity * scale;
  };

  return { ...materials, envMap, setLightPhase };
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
    tex.anisotropy = 8;
    tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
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
    materials.pilingRust.color.setRGB(1.75, 1.45, 1.35);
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
const tmpObj = new T.Object3D();
const tmpVec = new T.Vector3();
const tmpNor = new T.Vector3();
const tmpMat3 = new T.Matrix3();

// The shared matrix is overwritten by the next call.
function placed(x: number, y: number, z: number, yaw = 0, scale = 1, pitch = 0) {
  tmpObj.position.set(x, y, z);
  tmpObj.rotation.set(pitch, yaw, 0, 'YXZ');
  tmpObj.scale.setScalar(scale);
  tmpObj.updateMatrix();
  return tmpObj.matrix;
}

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
    return [(sx + w / 2) / tileAcrossMetres, (d / 2 - sz) / tileAlongMetres];
  }
  const tile = MARINA_SURFACE_CONTRACT.aluminumRail.tileMetres;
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
      planks?: (index: number) => [number, number, number];
    } = {},
  ) {
    const { yaw = 0, pitch = 0, uvMode = 'aluminum-rail', uOff = 0, vOff = 0, tint = [1, 1, 1], bottomShade = 1, planks } = opts;
    tmpMat3.getNormalMatrix(placed(x, y, z, yaw, 1, pitch));

    const base = this.pos.length / 3;
    const pAttr = unitBox.attributes.position;
    const nAttr = unitBox.attributes.normal;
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
      const [u, v] = projectBoxUV(uvMode, sx, sy, sz, nx, ny, nz, w, h, d, uOff, vOff);
      this.pos.push(tmpVec.x, tmpVec.y, tmpVec.z);
      this.nor.push(tmpNor.x, tmpNor.y, tmpNor.z);
      this.uv.push(u, v);
      if (this.useColor) {
        const shade = (py < 0 ? bottomShade : 1) * (ny < -0.5 ? 0.65 : Math.abs(ny) < 0.5 && uvMode === 'plank-deck' ? 0.9 : 1);
        this.col.push(tint[0] * shade, tint[1] * shade, tint[2] * shade);
      }
    }
    const index = unitBox.index!;
    // Vertices 8 to 11 are the top. Individual boards replace it on a deck.
    for (let i = 0; i < index.count; i++)
      if (!planks || index.getX(i) < 8 || index.getX(i) > 11) this.idx.push(base + index.getX(i));
    if (!planks) return;
    const { tileAlongMetres, tileAcrossMetres, boardPitchMetres } = MARINA_SURFACE_CONTRACT.dockPlanks;
    for (let i = 0; i * boardPitchMetres < d - 0.01; i++) {
      const at = this.pos.length / 3, tone = planks(i), board = Math.floor(hash01(i * 7 + base) * 5) / 5;
      const near = i * boardPitchMetres, far = Math.min(d, near + boardPitchMetres), v = hash01(i * 11 + base);
      for (const [px, pz] of [[-1, near], [1, near], [-1, far], [1, far]]) {
        tmpVec.set((px * w) / 2, h / 2, pz - d / 2).applyMatrix4(tmpObj.matrix);
        this.pos.push(tmpVec.x, tmpVec.y, tmpVec.z);
        this.nor.push(0, 1, 0);
        this.uv.push(board + (pz - near) / tileAlongMetres, v + ((px + 1) * w) / 2 / tileAcrossMetres);
        this.col.push(...tone);
      }
      this.idx.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
    }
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
  for (const box of [...floats, ...extraExclusions]) {
    if (box === floats[floatIndex]) continue;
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

// One bolted aluminium truss with a moulded grating deck. Local +Z runs along
// the span and y = 0 is the deck. Mitres lengthen one chord at each end.
function truss(materials: MarinaMaterialSet, name: string, length: number, startMitre = 0, endMitre = 0) {
  const group = new T.Group(), tread = new MeshBatch(), frame = new MeshBatch();
  const start = -Math.abs(startMitre), end = length + Math.abs(endMitre);
  tread.box(0, -0.025 - Math.abs(startMitre) * 0.012, (start + end) / 2, 2.4, 0.05, end - start, { uvMode: 'gangway-tread' });
  const bays = Math.round(length / 1.08);
  for (const side of [-1, 1]) {
    const from = side * startMitre, to = length - side * endMitre, run = (to - from) / bays;
    const long = (y: number, w: number, h: number, x = 1.25) =>
      frame.box(side * x, y, (from + to) / 2, w, h, to - from + 0.04);
    long(-0.07, 0.1, 0.22);
    long(0.055, 0.012, 0.09, 1.19);
    long(1.085, 0.105, 0.09);
    for (let i = 0; i <= bays; i++) {
      frame.box(side * 1.25, 0.53, from + i * run, 0.075, 1.02, i % bays ? 0.075 : 0.11);
      if (i < bays)
        frame.box(side * 1.25, 0.53, from + (i + 0.5) * run, 0.055, 0.065, Math.hypot(run, 1) - 0.07, {
          pitch: (i < bays / 2 ? -1 : 1) * Math.atan2(1, run),
          tint: [0.95, 0.95, 0.95],
        });
    }
  }
  for (let i = 0; i <= bays; i++) frame.box(0, -0.12, (length * i) / bays, 2.4, 0.12, 0.07, { tint: [0.7, 0.7, 0.7] });
  for (const [batch, mat, part] of [[tread, materials.gangwayTread, 'grating'], [frame, materials.aluminumRail, 'truss']] as const) {
    const mesh = new T.Mesh(batch.build(), mat);
    mesh.name = `${name} ${part}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.name = name;
  return group;
}

// The fixed approach, a level span with the gate, then the ramp that follows the tide.
export function buildSaltSpringGangway(scene: T.Object3D, materials: MarinaMaterialSet): (level: number) => void {
  const { from, to } = approach, [hx, hy, hz] = hingeAt;
  const turn = Math.atan2(to[0] - from[0], to[1] - from[1]), yaw = Math.atan2(rampSpan[0], rampSpan[1]);
  const length = Math.hypot(...rampSpan), mitre = 1.25 * Math.tan((yaw - turn) / 2);
  const fixed = truss(materials, 'gangway approach', Math.hypot(to[0] - from[0], to[1] - from[1]), 0, mitre);
  const level = truss(materials, 'gangway landing', levelSpan, mitre);
  const ramp = truss(materials, 'gangway ramp', length);
  fixed.position.set(from[0], 3.97, from[1]);
  level.position.set(to[0], 3.97, to[1]);
  fixed.rotation.y = turn;
  level.rotation.y = yaw;
  ramp.position.y = 0.19;
  const hinge = new T.Group();
  hinge.name = 'Salt Spring Marina gangway';
  hinge.add(ramp);
  hinge.position.set(hx, hy, hz);
  hinge.rotation.order = 'YXZ';
  hinge.rotation.y = yaw;

  const apron = new MeshBatch(), plates = new MeshBatch(false);
  apron.box(-97.75, 3.82, -147.291, 2.9, 0.39, 5.151, { yaw: 0.204, uvMode: 'gangway-tread', tint: [0.96, 0.96, 0.96] });
  plates.box(hx, 3.978, hz, 2.38, 0.016, 0.5, { yaw });
  const shore = new T.Mesh(apron.build(), materials.gangwayTread), sill = new T.Mesh(plates.build(), materials.galvanizedHardware);
  shore.name = 'gangway shore apron';
  shore.receiveShadow = sill.receiveShadow = true;

  const piles = new T.InstancedMesh(createPilingGeometry(0.165, 7, 0.19), materials.pilingRust, 10);
  piles.name = 'gangway pilings';
  piles.castShadow = piles.receiveShadow = true;
  let i = 0;
  for (const [x, z, heading] of [
    [...from, turn], [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, turn], [...to, (turn + yaw) / 2],
    [(to[0] + hx) / 2, (to[1] + hz) / 2, yaw], [hx, hz, yaw],
  ] as const)
    for (const side of [-1, 1])
      piles.setMatrixAt(i, placed(x + Math.cos(heading) * side * 1.2, 0.19, z - Math.sin(heading) * side * 1.2, hash01(i++ * 17 + 3) * 6));
  scene.add(hinge, fixed, level, shore, sill, piles);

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

  const boltMatrices: T.Matrix4[] = [],
    cleatMatrices: T.Matrix4[] = [];
  const gangwayOpening: Float = [
    [rampFoot[0] - 1.6, rampFoot[1] - 1.8],
    [rampFoot[0] + 1.8, rampFoot[1] + 2.1],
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
    const walk = walkway(marinaFloats[idx]);
    // Brown weathered boards on the walks, greyer and greener on the fingers.
    const deckTint: [number, number, number] = walk
      ? [0.56 + hVal * 0.05, 0.54 + hVal * 0.04, 0.66 + hWarm * 0.05]
      : [0.55 + hVal * 0.05, 0.58 + hVal * 0.05, 0.68 + hWarm * 0.05];
    const railTint: [number, number, number] = [0.5 + hVal * 0.05, 0.49 + hVal * 0.05, 0.56 + hWarm * 0.05];
    const boards = (i: number): [number, number, number] => {
      const tone = 0.8 + hash01(idx * 613 + i * 5) * 0.34, warm = (hash01(idx * 401 + i * 3) - 0.5) * 0.14;
      return [deckTint[0] * (tone + warm), deckTint[1] * tone, deckTint[2] * (tone - warm)];
    };

    cell.pontoon.box(midX, 0.18, midZ, width - 0.2, 0.62, length - 0.14, {
      yaw,
      bottomShade: 0.44,
    });
    cell.deck.box(midX, 0.6 + yBias, midZ, width + 0.08, 0.21, length, {
      yaw,
      uvMode: 'plank-deck',
      uOff: Math.floor(hash01(idx * 31 + 5) * 5) * 0.2,
      vOff: hash01(idx * 41 + 11) * 0.75,
      tint: [0.4, 0.44, 0.48],
      planks: boards,
    });

    for (const side of [-1, 1]) {
      const exposed = clipBullRailIntervals(
        uv(0, (side * width) / 2),
        uv(1, (side * width) / 2),
        idx,
        marinaFloats,
        [gangwayOpening, shedFloat],
        0.1,
      );
      for (const [t0, t1] of exposed) {
        const segLen = (t1 - t0) * length;
        if (segLen < 0.22) continue;
        const [rx, rz] = uv((t0 + t1) / 2, (side * width) / 2);
        const vOff = (t0 * length) / MARINA_SURFACE_CONTRACT.dockPlanks.tileAcrossMetres;
        // A grey-green fascia hides the framing. The black float sits behind it.
        cell.rail.box(rx, 0.53 + yBias, rz, rubRailWidth * 0.92, 0.29, segLen, {
          yaw, uvMode: 'plank-rail', vOff, tint: [0.42, 0.49, 0.52], bottomShade: 0.7,
        });
        // Fingers are flat, so lines and gear cross them freely.
        const [tx, tz] = uv((t0 + t1) / 2, side * (width / 2 - 0.022));
        if (walk) cell.rail.box(tx, 0.845 + yBias, tz, 0.158, 0.14, segLen, {
          yaw, uvMode: 'plank-rail', uOff: hash01(idx * 19 + side + 40) * 0.05, vOff, tint: railTint, bottomShade: 0.7,
        });

        const boltSteps = walk ? Math.max(2, Math.round(segLen / 1.8) + 1) : 0;
        for (let bi = 0; bi < boltSteps; bi++) {
          const bt = T.MathUtils.lerp(t0 + 0.12 / length, t1 - 0.12 / length, bi / Math.max(1, boltSteps - 1));
          if (bt < t0 || bt > t1) continue;
          const [bx, bz] = uv(bt, side * (width / 2 - 0.022));
          cell.rail.box(bx, 0.738 + yBias, bz, 0.14, 0.08, 0.3, {
            yaw,
            uvMode: 'plank-rail',
            tint: [railTint[0] * 0.78, railTint[1] * 0.74, railTint[2] * 0.68],
          });
          boltMatrices.push(placed(bx, 0.914 + yBias, bz, yaw).clone());
        }

        const cleatSpacing = width < 1.3 ? 3.8 : 5.2;
        if (segLen >= 2.2) {
          const count = Math.max(1, Math.floor((segLen - 0.8) / cleatSpacing));
          for (let ci = 0; ci < count; ci++) {
            const ct = T.MathUtils.lerp(t0 + 0.5 / length, t1 - 0.5 / length, (ci + 0.5) / count);
            const [cx, cz] = uv(ct, side * (width / 2 - (walk ? 0.022 : 0.07)));
            cleatMatrices.push(placed(cx, (walk ? 0.914 : 0.703) + yBias, cz, yaw, 1.25).clone());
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
        cell.rail.box(ex, 0.53 + yBias, ez, rubRailWidth * 0.92, 0.29, span, {
          yaw: yaw + Math.PI / 2, uvMode: 'plank-rail', tint: [0.42, 0.49, 0.52],
        });
        if (walk) cell.rail.box(ex, 0.845 + yBias, ez, 0.158, 0.14, span, {
          yaw: yaw + Math.PI / 2, uvMode: 'plank-rail', tint: railTint,
        });
      }
    }

  }
  const { piles } = dockFittings(marinaFloats);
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

  const pilings = new T.InstancedMesh(createPilingGeometry(0.27, 10, -1.5), materials.pilingRust, piles.length);
  const cone = new T.CylinderGeometry(0.03, 0.292, 0.26, 20);
  const caps = new T.InstancedMesh(cone, materials.pilingCap, piles.length);
  pilings.name = 'Salt Spring Marina pilings';
  caps.name = 'Salt Spring Marina piling caps';
  pilings.castShadow = pilings.receiveShadow = caps.castShadow = caps.receiveShadow = true;
  piles.forEach(({ x, z }, i) => {
    // Driven piles never finish at quite the same height.
    const drop = hash01(i * 71 + 9) * 0.55, turn = hash01(i * 29 + 3) * 6;
    pilings.setMatrixAt(i, placed(x, -1.5 - drop, z, turn));
    caps.setMatrixAt(i, placed(x, 3.62 - drop, z, turn));
  });
  pilings.computeBoundingSphere();
  caps.computeBoundingSphere();
  scene.add(pilings, caps);
}
