import { shops, type Frontage } from '../downtown/layout.ts';
import { SKY_NAMES, type SkyName } from '../spot-share.ts';


export const BUILD_LIMITS = {
  maxHashLength: 4096,
  maxParts: 80,
  maxExpandedInstances: 180,
  maxSigns: 8,
  maxSignTextLength: 48,
  maxTitleLength: 72,
  maxNoteLength: 160,
  minSize: 0.02,
  maxSize: 24,
  minY: -1,
  maxYAboveRoof: 10,
  maxYAbsolute: 22,
  maxZForward: 10,
  maxXPad: 4,
  maxXAbsolute: 26,
  minRep: 1,
  maxRep: 16,
  minSpeed: 0.2,
  maxSpeed: 3,
  minAmp: 0.1,
  maxAmp: 2,
} as const;

export const PALETTE: Readonly<Record<string, string>> = {
  cedar: '#805439',
  timber: '#a4754d',
  pine: '#244a40',
  spruce: '#1b493f',
  navy: '#263f52',
  cream: '#fff1d1',
  ivory: '#f4e7cc',
  white: '#fcf6e2',
  black: '#1f2529',
  charcoal: '#314049',
  iron: '#283337',
  silver: '#c4cdca',
  slate: '#625d56',
  red: '#aa4736',
  crimson: '#a12f26',
  terracotta: '#c46444',
  brick: '#984637',
  rust: '#9c4b30',
  gold: '#e0b34c',
  brass: '#be965a',
  copper: '#b86b43',
  yellow: '#f0c44d',
  olive: '#687643',
  moss: '#4f6d3a',
  sage: '#7d927c',
  leaf: '#3f7241',
  forest: '#254a36',
  teal: '#2a6c73',
  sky: '#6fa3bf',
  blue: '#2d5c88',
  sand: '#d8c39e',
  stone: '#9c9689',
  warm: '#ffe3a5',
  amber: '#ffba52',
  glass: '#6f96a6',
  pink: '#de7f8c',
  lavender: '#8c7ea6',
};

export const MATERIAL_KINDS = ['matte', 'wood', 'metal', 'glass', 'glow'] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export const ANIMATION_KINDS = ['sway', 'spin', 'bob', 'pulse'] as const;
export type AnimationKind = (typeof ANIMATION_KINDS)[number];

export const SIGN_SHAPES = ['rect', 'oval', 'round'] as const;
export type SignShape = (typeof SIGN_SHAPES)[number];

export const SIGN_SIDES = ['front', 'both'] as const;
export type SignSide = (typeof SIGN_SIDES)[number];

export const PART_KINDS = ['box', 'cyl', 'cone', 'sph', 'prism', 'ramp', 'arch', 'ring', 'sign', 'light'] as const;
export type PartKind = (typeof PART_KINDS)[number];

export type LocalPoint = { x: number; y: number; z: number };

export type StorefrontContext = {
  key: string;
  name: string;
  address: string;
  kind: string;
  website?: string;
  origin: LocalPoint;
  yaw: number;
  width: number;
  depth: number;
  height: number;
  wall: string;
  trim: string;
  roof: string;
  style: Frontage['style'];
  multiTenant: boolean;
  bayCount: number;
  frontageWidth: number;
  frontageName: string;
};

export type PartModifiers = {
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  material: MaterialKind;
  opacity: number;
  rep: number;
  dx: number;
  dy: number;
  dz: number;
  dry: number;
  anim?: AnimationKind;
  spd: number;
  amp: number;
};

export type StorefrontPart =
  | ({ kind: 'box' | 'prism' | 'ramp' | 'light'; x: number; y: number; z: number; w: number; h: number; d: number; color: string } & PartModifiers)
  | ({ kind: 'cyl'; x: number; y: number; z: number; r: number; rt: number; h: number; seg: number; color: string } & PartModifiers)
  | ({ kind: 'cone'; x: number; y: number; z: number; r: number; h: number; seg: number; color: string } & PartModifiers)
  | ({ kind: 'sph'; x: number; y: number; z: number; r: number; color: string } & PartModifiers)
  | ({ kind: 'arch' | 'ring'; x: number; y: number; z: number; r: number; t: number; color: string } & PartModifiers)
  | ({
      kind: 'sign';
      x: number;
      y: number;
      z: number;
      w: number;
      h: number;
      bg: string;
      ink: string;
      text: string;
      shape: SignShape;
      side: SignSide;
    } & PartModifiers);

export type BuildCameraHint = {
  r: number;
  angleDeg: number;
  tiltDeg: number;
};

export type BuildSummary = {
  partCount: number;
  instanceCount: number;
  signCount: number;
  animatedCount: number;
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
};

export type StorefrontBuild = {
  shopKey: string;
  title: string;
  note?: string;
  sky?: SkyName;
  camera?: BuildCameraHint;
  geometry: string;
  parts: StorefrontPart[];
  summary: BuildSummary;
};

export type ParsedStorefrontBuild =
  | { ok: true; build: StorefrontBuild }
  | { ok: false; matched: boolean; reason: string };

type ShopRecord = (typeof shops)[number];

const SHOP_BY_KEY = new Map<string, ShopRecord>(shops.map((shop) => [shop.key, shop]));

function shopYaw(shop: ShopRecord): number {
  if (shop.key === 'dragonfly-art-supplies' || shop.key === 'mouats-home-hardware') {
    return shop.f.angle - Math.PI / 2;
  }
  return shop.f.angle;
}

function shopEffectiveDepth(shop: ShopRecord): number {
  if (shop.key === 'dragonfly-art-supplies') return 6;
  if (shop.key === 'mouats-home-hardware') return 16;
  return shop.f.depth > 0 ? shop.f.depth : 4;
}

export function getStorefrontContext(
  key: string,
  ground: (x: number, z: number) => number = () => 5,
): StorefrontContext | undefined {
  const shop = SHOP_BY_KEY.get(key.trim().toLowerCase());
  if (!shop) return undefined;
  const level = Math.max(4.17, ground(shop.f.x, shop.f.z) + 0.07);
  return {
    key: shop.key,
    name: shop.entry.name,
    address: shop.entry.address,
    kind: shop.entry.kind,
    website: shop.entry.website,
    origin: { x: shop.x, y: level, z: shop.z },
    yaw: shopYaw(shop),
    width: shop.width,
    depth: shopEffectiveDepth(shop),
    height: shop.f.height,
    wall: shop.f.wall,
    trim: shop.f.trim,
    roof: shop.f.roof,
    style: shop.f.style,
    multiTenant: shop.f.keys.length > 1,
    bayCount: shop.f.keys.length,
    frontageWidth: shop.f.width,
    frontageName: shop.f.name,
  };
}

export function worldToStorefrontLocal(storefront: StorefrontContext, point: LocalPoint): LocalPoint {
  const dx = point.x - storefront.origin.x;
  const dy = point.y - storefront.origin.y;
  const dz = point.z - storefront.origin.z;
  const c = Math.cos(storefront.yaw);
  const s = Math.sin(storefront.yaw);
  return {
    x: dx * c - dz * s,
    y: dy,
    z: dx * s + dz * c,
  };
}

export function storefrontLocalToWorld(storefront: StorefrontContext, local: LocalPoint): LocalPoint {
  const c = Math.cos(storefront.yaw);
  const s = Math.sin(storefront.yaw);
  return {
    x: storefront.origin.x + local.x * c + local.z * s,
    y: storefront.origin.y + local.y,
    z: storefront.origin.z - local.x * s + local.z * c,
  };
}

export function resolveStorefrontAtWorldPoint(
  worldPoint: LocalPoint,
  ground: (x: number, z: number) => number,
): { storefront: StorefrontContext; localHit: LocalPoint } | undefined {
  let best:
    | { storefront: StorefrontContext; localHit: LocalPoint; score: number }
    | undefined;

  for (const shop of shops) {
    const storefront = getStorefrontContext(shop.key, ground);
    if (!storefront) continue;
    const localHit = worldToStorefrontLocal(storefront, worldPoint);
    const halfW = storefront.width / 2;
    const sidePad = storefront.multiTenant ? 0.15 : 1.0;
    const maxY = storefront.height + 5.5;
    const minZ = -(storefront.depth + 0.8);
    const maxZ = 4.6;

    if (
      Math.abs(localHit.x) > halfW + sidePad ||
      localHit.y < -0.6 ||
      localHit.y > maxY ||
      localHit.z < minZ ||
      localHit.z > maxZ
    ) {
      continue;
    }

    // Prefer the storefront whose street-facing wall/bay is closest to the tapped spot.
    const clampedX = Math.max(-halfW, Math.min(halfW, localHit.x));
    const xOverflow = Math.abs(localHit.x - clampedX);
    const zFrontDist = Math.abs(localHit.z);
    const frontBias = localHit.z >= -3.5 ? 0 : 8;
    const score = frontBias + xOverflow * 4 + zFrontDist + Math.abs(localHit.x) * 0.08;

    if (!best || score < best.score) {
      best = { storefront, localHit, score };
    }
  }

  return best ? { storefront: best.storefront, localHit: best.localHit } : undefined;
}

export function isStorefrontBuildHash(hash: string): boolean {
  return /^#build(?:\?|$)/i.test(hash.trim());
}

function fmt(n: number, decimals = 2): string {
  const fixed = n.toFixed(decimals);
  if (!fixed.includes('.')) return fixed === '-0' ? '0' : fixed;
  const trimmed = fixed.replace(/\.?0+$/, '');
  return trimmed === '-0' ? '0' : trimmed;
}

function parseFinite(raw: string | undefined, min: number, max: number): number | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < min || value > max) return undefined;
  return value;
}

function sanitizeDisplayText(raw: string, maxLength: number): string | undefined {
  const decoded = raw.replaceAll('+', ' ').replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
  if (!decoded) return undefined;
  // Strip control characters and angle brackets so text stays inert plain text.
  if (/[<>`\\\u0000-\u001f\u007f]/.test(decoded)) return undefined;
  return Array.from(decoded).slice(0, maxLength).join('');
}

function encodeDisplayText(text: string): string {
  return encodeURIComponent(text).replaceAll('%20', '+').replaceAll('(', '%28').replaceAll(')', '%29');
}

export function resolveBuildColor(token: string | undefined, storefront: StorefrontContext): string | undefined {
  if (!token) return undefined;
  const cleaned = token.trim().toLowerCase().replace(/^#/, '');
  if (!cleaned) return undefined;
  if (cleaned === 'wall') return storefront.wall;
  if (cleaned === 'trim') return storefront.trim;
  if (cleaned === 'roof') return storefront.roof;
  if (Object.hasOwn(PALETTE, cleaned)) return PALETTE[cleaned];
  if (/^[0-9a-f]{6}$/.test(cleaned)) return `#${cleaned}`;
  if (/^[0-9a-f]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return undefined;
}

function defaultModifiers(kind: PartKind): PartModifiers {
  return {
    rx: 0,
    ry: 0,
    rz: 0,
    sx: 1,
    sy: 1,
    sz: 1,
    material: kind === 'light' ? 'glow' : 'matte',
    opacity: 1,
    rep: 1,
    dx: 0,
    dy: 0,
    dz: 0,
    dry: 0,
    spd: 1,
    amp: 1,
  };
}

function checkCoordBounds(
  x: number,
  y: number,
  z: number,
  storefront: StorefrontContext,
): string | undefined {
  const maxX = Math.min(BUILD_LIMITS.maxXAbsolute, storefront.width * 0.85 + BUILD_LIMITS.maxXPad);
  const maxY = Math.min(BUILD_LIMITS.maxYAbsolute, storefront.height + BUILD_LIMITS.maxYAboveRoof);
  const minZ = -(Math.max(storefront.depth, 6) + 2.5);
  if (Math.abs(x) > maxX) return `X coordinate ${fmt(x)} is outside storefront width (±${fmt(maxX, 1)} m)`;
  if (y < BUILD_LIMITS.minY || y > maxY) {
    return `Y coordinate ${fmt(y)} is outside allowed height (${BUILD_LIMITS.minY}..${fmt(maxY, 1)} m)`;
  }
  if (z < minZ || z > BUILD_LIMITS.maxZForward) {
    return `Z coordinate ${fmt(z)} is outside storefront depth (${fmt(minZ, 1)}..${BUILD_LIMITS.maxZForward} m)`;
  }
  return undefined;
}

function partHalfExtent(part: StorefrontPart): LocalPoint {
  switch (part.kind) {
    case 'box':
    case 'prism':
    case 'ramp':
    case 'light':
      return {
        x: (part.w * part.sx) / 2,
        y: (part.h * part.sy) / 2,
        z: (part.d * part.sz) / 2,
      };
    case 'cyl': {
      const r = Math.max(part.r, part.rt);
      return { x: r * part.sx, y: (part.h * part.sy) / 2, z: r * part.sz };
    }
    case 'cone':
      return { x: part.r * part.sx, y: (part.h * part.sy) / 2, z: part.r * part.sz };
    case 'sph':
      return { x: part.r * part.sx, y: part.r * part.sy, z: part.r * part.sz };
    case 'arch':
    case 'ring':
      return {
        x: (part.r + part.t) * part.sx,
        y: (part.r + part.t) * part.sy,
        z: Math.max(part.t, 0.08) * part.sz,
      };
    case 'sign':
      return {
        x: (part.w * part.sx) / 2,
        y: (part.h * part.sy) / 2,
        z: 0.08 * part.sz,
      };
  }
}

export function parseStorefrontBuildHash(hash: string): ParsedStorefrontBuild {
  const trimmed = hash.trim();
  if (!isStorefrontBuildHash(trimmed)) return { ok: false, matched: false, reason: 'Not a storefront build hash' };
  if (trimmed.length > BUILD_LIMITS.maxHashLength) {
    return {
      ok: false,
      matched: true,
      reason: `Link exceeds the ${BUILD_LIMITS.maxHashLength}-character limit`,
    };
  }

  const qIndex = trimmed.indexOf('?');
  if (qIndex < 0) return { ok: false, matched: true, reason: 'Missing design parameters after #build?' };
  const query = trimmed.slice(qIndex + 1);
  if (!query) return { ok: false, matched: true, reason: 'Empty design parameters' };

  try {
    decodeURIComponent(query.replaceAll('+', ' '));
  } catch {
    return { ok: false, matched: true, reason: 'Malformed URL encoding' };
  }

  const params = new URLSearchParams(query);
  const shopKey = (params.get('s') ?? '').trim().toLowerCase();
  if (!shopKey) return { ok: false, matched: true, reason: 'Missing storefront key (s=...)' };
  const storefront = getStorefrontContext(shopKey);
  if (!storefront) {
    return { ok: false, matched: true, reason: `Unknown Ganges storefront "${shopKey}"` };
  }

  const titleRaw = params.get('t');
  let title = `${storefront.name} idea`;
  if (titleRaw !== null && titleRaw.trim()) {
    const cleanTitle = sanitizeDisplayText(titleRaw, BUILD_LIMITS.maxTitleLength);
    if (!cleanTitle) return { ok: false, matched: true, reason: 'Invalid characters in design title' };
    title = cleanTitle;
  }

  const noteRaw = params.get('n');
  let note: string | undefined;
  if (noteRaw !== null && noteRaw.trim()) {
    const cleanNote = sanitizeDisplayText(noteRaw, BUILD_LIMITS.maxNoteLength);
    if (!cleanNote) return { ok: false, matched: true, reason: 'Invalid characters in design note' };
    note = cleanNote;
  }

  const skyRaw = params.get('sky');
  let sky: SkyName | undefined;
  if (skyRaw !== null && skyRaw.trim()) {
    const normalized = skyRaw.trim().toLowerCase();
    if (!(SKY_NAMES as readonly string[]).includes(normalized)) {
      return { ok: false, matched: true, reason: `Invalid sky value "${skyRaw}"` };
    }
    sky = normalized as SkyName;
  }

  const camRaw = params.get('c');
  let camera: BuildCameraHint | undefined;
  if (camRaw !== null && camRaw.trim()) {
    const nums = camRaw.split(',').map((item) => item.trim());
    if (nums.length !== 3) return { ok: false, matched: true, reason: 'Camera parameter c must be r,angleDeg,tiltDeg' };
    const r = parseFinite(nums[0], 3, 60);
    const angleDeg = parseFinite(nums[1], -180, 180);
    const tiltDeg = parseFinite(nums[2], -12, 85);
    if (r === undefined || angleDeg === undefined || tiltDeg === undefined) {
      return { ok: false, matched: true, reason: 'Camera parameter c has out-of-range numbers' };
    }
    camera = { r, angleDeg, tiltDeg };
  }

  const geomRaw = params.get('g');
  if (!geomRaw || !geomRaw.trim()) {
    return { ok: false, matched: true, reason: 'Missing 3D geometry list (g=...)' };
  }

  const rawParts = geomRaw
    .split(';')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (rawParts.length === 0) {
    return { ok: false, matched: true, reason: 'No 3D parts found in g=' };
  }
  if (rawParts.length > BUILD_LIMITS.maxParts) {
    return {
      ok: false,
      matched: true,
      reason: `Too many parts (${rawParts.length}; maximum is ${BUILD_LIMITS.maxParts})`,
    };
  }

  const parts: StorefrontPart[] = [];
  let instanceCount = 0;
  let signCount = 0;
  let animatedCount = 0;
  const bounds = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  };

  for (let index = 0; index < rawParts.length; index++) {
    const tokens = rawParts[index].split(',').map((item) => item.trim());
    const kindRaw = (tokens[0] ?? '').toLowerCase();
    if (!(PART_KINDS as readonly string[]).includes(kindRaw)) {
      return {
        ok: false,
        matched: true,
        reason: `Part ${index + 1}: unknown shape "${tokens[0] ?? ''}"`,
      };
    }
    const kind = kindRaw as PartKind;
    const mods = defaultModifiers(kind);

    let positionalCount: number;
    if (kind === 'box' || kind === 'prism' || kind === 'ramp' || kind === 'light') positionalCount = 8;
    else if (kind === 'cyl' || kind === 'cone' || kind === 'arch' || kind === 'ring') positionalCount = 7;
    else if (kind === 'sph') positionalCount = 6;
    else positionalCount = 9; // sign,x,y,z,w,h,bg,ink,TEXT

    if (tokens.length < positionalCount) {
      return {
        ok: false,
        matched: true,
        reason: `Part ${index + 1} (${kind}): expected at least ${positionalCount} comma-separated fields`,
      };
    }

    const x = parseFinite(tokens[1], -BUILD_LIMITS.maxXAbsolute, BUILD_LIMITS.maxXAbsolute);
    const y = parseFinite(tokens[2], BUILD_LIMITS.minY, BUILD_LIMITS.maxYAbsolute);
    const z = parseFinite(tokens[3], -40, BUILD_LIMITS.maxZForward);
    if (x === undefined || y === undefined || z === undefined) {
      return { ok: false, matched: true, reason: `Part ${index + 1} (${kind}): invalid x,y,z position` };
    }
    const coordErr = checkCoordBounds(x, y, z, storefront);
    if (coordErr) return { ok: false, matched: true, reason: `Part ${index + 1} (${kind}): ${coordErr}` };

    let rt: number | undefined;
    let seg: number | undefined;
    let shape: SignShape = 'rect';
    let side: SignSide = 'front';

    for (let m = positionalCount; m < tokens.length; m++) {
      const modToken = tokens[m];
      if (!modToken) continue;
      const colon = modToken.indexOf(':');
      if (colon <= 0) {
        return {
          ok: false,
          matched: true,
          reason: `Part ${index + 1} (${kind}): invalid modifier "${modToken}" (use key:value)`,
        };
      }
      const key = modToken.slice(0, colon).trim().toLowerCase();
      const val = modToken.slice(colon + 1).trim();
      switch (key) {
        case 'rx': {
          const n = parseFinite(val, -360, 360);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid rx` };
          mods.rx = n;
          break;
        }
        case 'ry': {
          const n = parseFinite(val, -360, 360);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid ry` };
          mods.ry = n;
          break;
        }
        case 'rz': {
          const n = parseFinite(val, -360, 360);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid rz` };
          mods.rz = n;
          break;
        }
        case 'sx': {
          const n = parseFinite(val, 0.05, 8);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid sx` };
          mods.sx = n;
          break;
        }
        case 'sy': {
          const n = parseFinite(val, 0.05, 8);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid sy` };
          mods.sy = n;
          break;
        }
        case 'sz': {
          const n = parseFinite(val, 0.05, 8);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid sz` };
          mods.sz = n;
          break;
        }
        case 'm': {
          const mat = val.toLowerCase();
          if (!(MATERIAL_KINDS as readonly string[]).includes(mat)) {
            return { ok: false, matched: true, reason: `Part ${index + 1}: unknown material "${val}"` };
          }
          mods.material = mat as MaterialKind;
          if (mat === 'glass' && mods.opacity === 1) mods.opacity = 0.5;
          break;
        }
        case 'op': {
          const n = parseFinite(val, 0.15, 1);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid opacity` };
          mods.opacity = n;
          break;
        }
        case 'rep': {
          const n = parseFinite(val, BUILD_LIMITS.minRep, BUILD_LIMITS.maxRep);
          if (n === undefined || !Number.isInteger(n)) {
            return { ok: false, matched: true, reason: `Part ${index + 1}: rep must be an integer 1..${BUILD_LIMITS.maxRep}` };
          }
          mods.rep = n;
          break;
        }
        case 'dx': {
          const n = parseFinite(val, -12, 12);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid dx` };
          mods.dx = n;
          break;
        }
        case 'dy': {
          const n = parseFinite(val, -8, 8);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid dy` };
          mods.dy = n;
          break;
        }
        case 'dz': {
          const n = parseFinite(val, -12, 12);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid dz` };
          mods.dz = n;
          break;
        }
        case 'dry': {
          const n = parseFinite(val, -360, 360);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid dry` };
          mods.dry = n;
          break;
        }
        case 'anim': {
          const a = val.toLowerCase();
          if (!(ANIMATION_KINDS as readonly string[]).includes(a)) {
            return { ok: false, matched: true, reason: `Part ${index + 1}: unknown animation "${val}"` };
          }
          mods.anim = a as AnimationKind;
          break;
        }
        case 'spd': {
          const n = parseFinite(val, BUILD_LIMITS.minSpeed, BUILD_LIMITS.maxSpeed);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid spd` };
          mods.spd = n;
          break;
        }
        case 'amp': {
          const n = parseFinite(val, BUILD_LIMITS.minAmp, BUILD_LIMITS.maxAmp);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid amp` };
          mods.amp = n;
          break;
        }
        case 'rt': {
          const n = parseFinite(val, 0, BUILD_LIMITS.maxSize / 2);
          if (n === undefined) return { ok: false, matched: true, reason: `Part ${index + 1}: invalid rt` };
          rt = n;
          break;
        }
        case 'seg': {
          const n = parseFinite(val, 3, 24);
          if (n === undefined || !Number.isInteger(n)) {
            return { ok: false, matched: true, reason: `Part ${index + 1}: seg must be an integer 3..24` };
          }
          seg = n;
          break;
        }
        case 'shape': {
          const s = val.toLowerCase();
          if (!(SIGN_SHAPES as readonly string[]).includes(s)) {
            return { ok: false, matched: true, reason: `Part ${index + 1}: invalid sign shape "${val}"` };
          }
          shape = s as SignShape;
          break;
        }
        case 'side': {
          const s = val.toLowerCase();
          if (!(SIGN_SIDES as readonly string[]).includes(s)) {
            return { ok: false, matched: true, reason: `Part ${index + 1}: invalid sign side "${val}"` };
          }
          side = s as SignSide;
          break;
        }
        default:
          return { ok: false, matched: true, reason: `Part ${index + 1}: unknown modifier "${key}"` };
      }
    }

    let part: StorefrontPart;
    if (kind === 'box' || kind === 'prism' || kind === 'ramp' || kind === 'light') {
      const w = parseFinite(tokens[4], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize);
      const h = parseFinite(tokens[5], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize);
      const d = parseFinite(tokens[6], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize);
      const color = resolveBuildColor(tokens[7], storefront);
      if (w === undefined || h === undefined || d === undefined) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (${kind}): invalid w,h,d dimensions` };
      }
      if (!color) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (${kind}): invalid color "${tokens[7]}"` };
      }
      part = { kind, x, y, z, w, h, d, color, ...mods };
    } else if (kind === 'cyl') {
      const r = parseFinite(tokens[4], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize / 2);
      const h = parseFinite(tokens[5], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize);
      const color = resolveBuildColor(tokens[6], storefront);
      if (r === undefined || h === undefined) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (cyl): invalid r,h dimensions` };
      }
      if (!color) return { ok: false, matched: true, reason: `Part ${index + 1} (cyl): invalid color "${tokens[6]}"` };
      part = { kind, x, y, z, r, rt: rt ?? r, h, seg: seg ?? 12, color, ...mods };
    } else if (kind === 'cone') {
      const r = parseFinite(tokens[4], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize / 2);
      const h = parseFinite(tokens[5], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize);
      const color = resolveBuildColor(tokens[6], storefront);
      if (r === undefined || h === undefined) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (cone): invalid r,h dimensions` };
      }
      if (!color) return { ok: false, matched: true, reason: `Part ${index + 1} (cone): invalid color "${tokens[6]}"` };
      part = { kind, x, y, z, r, h, seg: seg ?? 12, color, ...mods };
    } else if (kind === 'sph') {
      const r = parseFinite(tokens[4], BUILD_LIMITS.minSize, BUILD_LIMITS.maxSize / 2);
      const color = resolveBuildColor(tokens[5], storefront);
      if (r === undefined) return { ok: false, matched: true, reason: `Part ${index + 1} (sph): invalid radius` };
      if (!color) return { ok: false, matched: true, reason: `Part ${index + 1} (sph): invalid color "${tokens[5]}"` };
      part = { kind, x, y, z, r, color, ...mods };
    } else if (kind === 'arch' || kind === 'ring') {
      const r = parseFinite(tokens[4], BUILD_LIMITS.minSize * 2, BUILD_LIMITS.maxSize / 2);
      const t = parseFinite(tokens[5], BUILD_LIMITS.minSize, 2.5);
      const color = resolveBuildColor(tokens[6], storefront);
      if (r === undefined || t === undefined) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (${kind}): invalid r,t dimensions` };
      }
      if (!color) return { ok: false, matched: true, reason: `Part ${index + 1} (${kind}): invalid color "${tokens[6]}"` };
      part = { kind, x, y, z, r, t, color, ...mods };
    } else {
      const w = parseFinite(tokens[4], 0.15, 16);
      const h = parseFinite(tokens[5], 0.12, 6);
      const bg = resolveBuildColor(tokens[6], storefront);
      const ink = resolveBuildColor(tokens[7], storefront);
      const text = sanitizeDisplayText(tokens[8] ?? '', BUILD_LIMITS.maxSignTextLength);
      if (w === undefined || h === undefined) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (sign): invalid w,h dimensions` };
      }
      if (!bg || !ink) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (sign): invalid bg or ink color` };
      }
      if (!text) {
        return { ok: false, matched: true, reason: `Part ${index + 1} (sign): missing or invalid sign text` };
      }
      signCount += mods.rep;
      if (signCount > BUILD_LIMITS.maxSigns) {
        return { ok: false, matched: true, reason: `Too many signs (maximum is ${BUILD_LIMITS.maxSigns})` };
      }
      part = { kind: 'sign', x, y, z, w, h, bg, ink, text, shape, side, ...mods };
    }

    instanceCount += part.rep;
    if (instanceCount > BUILD_LIMITS.maxExpandedInstances) {
      return {
        ok: false,
        matched: true,
        reason: `Too many repeated objects (${instanceCount}; maximum is ${BUILD_LIMITS.maxExpandedInstances})`,
      };
    }
    if (part.anim) animatedCount += part.rep;

    const half = partHalfExtent(part);
    for (let i = 0; i < part.rep; i++) {
      const px = part.x + part.dx * i;
      const py = part.y + part.dy * i;
      const pz = part.z + part.dz * i;
      const repErr = checkCoordBounds(px, py, pz, storefront);
      if (repErr) {
        return { ok: false, matched: true, reason: `Part ${index + 1} repeat #${i + 1}: ${repErr}` };
      }
      bounds.minX = Math.min(bounds.minX, px - half.x);
      bounds.maxX = Math.max(bounds.maxX, px + half.x);
      bounds.minY = Math.min(bounds.minY, py - half.y);
      bounds.maxY = Math.max(bounds.maxY, py + half.y);
      bounds.minZ = Math.min(bounds.minZ, pz - half.z);
      bounds.maxZ = Math.max(bounds.maxZ, pz + half.z);
    }

    parts.push(part);
  }

  return {
    ok: true,
    build: {
      shopKey,
      title,
      note,
      sky,
      camera,
      geometry: geomRaw,
      parts,
      summary: {
        partCount: parts.length,
        instanceCount,
        signCount,
        animatedCount,
        bounds,
      },
    },
  };
}

// Keep the validated geometry as written. Rebuilding it from the render
// objects would round coordinates and expand palette names into hex colours.
export function encodeStorefrontBuildHash(build: StorefrontBuild): string {
  const fields = ['s=' + build.shopKey];
  if (build.title) fields.push('t=' + encodeDisplayText(build.title));
  if (build.note) fields.push('n=' + encodeDisplayText(build.note));
  if (build.sky) fields.push('sky=' + build.sky);
  if (build.camera) {
    const { r, angleDeg, tiltDeg } = build.camera;
    fields.push('c=' + [r, angleDeg, tiltDeg].join(','));
  }
  const geometry = encodeDisplayText(build.geometry)
    .replaceAll('%2C', ',').replaceAll('%3B', ';').replaceAll('%3A', ':');
  fields.push('g=' + geometry);
  return '#build?' + fields.join('&');
}

export function cleanBaseUrl(href: string): string {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  return url.toString();
}

export function buildStorefrontBuildUrl(
  baseHref: string,
  build: StorefrontBuild,
): string {
  return `${cleanBaseUrl(baseHref)}${encodeStorefrontBuildHash(build)}`;
}
