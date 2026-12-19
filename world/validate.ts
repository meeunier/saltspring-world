import {
  encodeStorefrontBuildHash,
  getStorefrontContext,
  parseStorefrontBuildHash,
  type StorefrontBuild,
  type StorefrontContext,
} from '../storefront-chat/spec.ts';
import {
  WORLD_LIMITS,
  type BuildWorldItem,
  type PlaceWorldItem,
  type SwansWorldItem,
  type World,
  type WorldItem,
} from './types.ts';

// Canada Post provides the largest symmetric local envelope (maxX=26, maxY=16.39,
// minZ=-21.5, maxZ=10) inside storefront-chat/spec.ts so generic place geometry
// within [-10..10] x [-1..15] x [-10..10] reuses the exact validated g= parser.
export const SYNTHETIC_PLACE_SHOP = 'canada-post';

export type ItemStats = {
  swans: number;
  instances: number;
  signs: number;
};

export type ValidatedGenericBuild = {
  ok: true;
  build: StorefrontBuild;
  geometry: string;
  canonicalBuildHash: string;
} | {
  ok: false;
  reason: string;
};

export type ValidatedStorefrontItemBuild = {
  ok: true;
  build: StorefrontBuild;
  storefront: StorefrontContext;
  geometry: string;
  canonicalBuildHash: string;
} | {
  ok: false;
  reason: string;
};

export type ValidatedItemResult =
  | { ok: true; item: WorldItem; stats: ItemStats }
  | { ok: false; reason: string };

export type ValidatedWorldResult =
  | { ok: true; world: World }
  | { ok: false; reason: string };

export function wrapAngle(angle: number): number {
  const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle));
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

export function roundNumber(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatNumber(value: number, decimals: number): string {
  const fixed = value.toFixed(decimals);
  if (!fixed.includes('.')) return fixed === '-0' ? '0' : fixed;
  const trimmed = fixed.replace(/\.?0+$/, '');
  return trimmed === '-0' ? '0' : trimmed;
}

export function parseStrictFinite(raw: string | undefined, min: number, max: number): number | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < min || value > max) return undefined;
  return Object.is(value, -0) ? 0 : value;
}

export function sanitizeLabel(raw: string, maxLength = WORLD_LIMITS.maxLabelLength): string | undefined {
  const decoded = raw.replaceAll('+', ' ').replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
  if (!decoded) return undefined;
  if (/[<>`\\\u0000-\u001f\u007f]/.test(decoded)) return undefined;
  return Array.from(decoded).slice(0, maxLength).join('');
}

export function encodeDisplayText(text: string): string {
  return encodeURIComponent(text).replaceAll('%20', '+').replaceAll('(', '%28').replaceAll(')', '%29');
}

export function encodeGeometryToken(geometry: string): string {
  return encodeDisplayText(geometry)
    .replaceAll('%2C', ',')
    .replaceAll('%3B', ';')
    .replaceAll('%3A', ':');
}

export function createSyntheticPlaceContext(
  x = 0,
  y = 0,
  z = 0,
  yaw = 0,
  label = 'Custom creation',
): StorefrontContext {
  const base = getStorefrontContext(SYNTHETIC_PLACE_SHOP);
  return {
    key: 'place',
    name: label,
    address: 'Salt Spring Island',
    kind: 'place',
    origin: { x, y, z },
    yaw,
    width: WORLD_LIMITS.placeMaxXZ * 2,
    depth: WORLD_LIMITS.placeMaxXZ * 2,
    height: WORLD_LIMITS.placeMaxY,
    wall: base?.wall ?? '#debe8e',
    trim: base?.trim ?? '#554635',
    roof: base?.roof ?? '#625d56',
    style: 'shop',
    multiTenant: false,
    bayCount: 1,
    frontageWidth: WORLD_LIMITS.placeMaxXZ * 2,
    frontageName: label,
  };
}

function checkPlaceBounds(build: StorefrontBuild): string | undefined {
  for (let index = 0; index < build.parts.length; index++) {
    const part = build.parts[index];
    for (let i = 0; i < part.rep; i++) {
      const px = part.x + part.dx * i;
      const py = part.y + part.dy * i;
      const pz = part.z + part.dz * i;
      if (Math.abs(px) > WORLD_LIMITS.placeMaxXZ) {
        return `Part ${index + 1}: x=${formatNumber(px, 2)} exceeds ±${WORLD_LIMITS.placeMaxXZ} m`;
      }
      if (py < WORLD_LIMITS.placeMinY || py > WORLD_LIMITS.placeMaxY) {
        return `Part ${index + 1}: y=${formatNumber(py, 2)} is outside ${WORLD_LIMITS.placeMinY}..${WORLD_LIMITS.placeMaxY} m`;
      }
      if (Math.abs(pz) > WORLD_LIMITS.placeMaxXZ) {
        return `Part ${index + 1}: z=${formatNumber(pz, 2)} exceeds ±${WORLD_LIMITS.placeMaxXZ} m`;
      }
    }
  }
  return undefined;
}

export function extractPlaceGeometryParam(buildHash: string): string | undefined {
  const trimmed = buildHash.trim();
  if (!trimmed) return undefined;
  if (!trimmed.startsWith('#')) {
    return trimmed;
  }
  if (!/^#build\?/i.test(trimmed)) return undefined;
  const query = trimmed.slice(trimmed.indexOf('?') + 1);
  if (!query) return undefined;
  try {
    decodeURIComponent(query.replaceAll('+', ' '));
  } catch {
    return undefined;
  }
  const params = new URLSearchParams(query);
  const seen = new Set<string>();
  for (const [key] of params.entries()) {
    if (seen.has(key)) return undefined;
    seen.add(key);
    if (key !== 'g') return undefined;
  }
  const g = params.get('g');
  return g && g.trim() ? g.trim() : undefined;
}

export function parseGenericPlaceBuild(buildHash: string): ValidatedGenericBuild {
  const rawGeometry = extractPlaceGeometryParam(buildHash);
  if (!rawGeometry) {
    return { ok: false, reason: 'Place buildHash must be a valid #build?g=... geometry string' };
  }
  const encodedGeometry = encodeGeometryToken(rawGeometry);
  const syntheticHash = `#build?s=${SYNTHETIC_PLACE_SHOP}&g=${encodedGeometry}`;
  const parsed = parseStorefrontBuildHash(syntheticHash);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason };
  }
  const boundsErr = checkPlaceBounds(parsed.build);
  if (boundsErr) {
    return { ok: false, reason: boundsErr };
  }
  return {
    ok: true,
    build: parsed.build,
    geometry: parsed.build.geometry,
    canonicalBuildHash: `#build?g=${encodeGeometryToken(parsed.build.geometry)}`,
  };
}

export function parseStorefrontItemBuild(buildHash: string): ValidatedStorefrontItemBuild {
  const parsed = parseStorefrontBuildHash(buildHash);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason };
  }
  const storefront = getStorefrontContext(parsed.build.shopKey);
  if (!storefront) {
    return { ok: false, reason: `Unknown storefront "${parsed.build.shopKey}"` };
  }
  // Never keep private notes, camera overrides, or sky overrides inside world items.
  const sanitizedBuild: StorefrontBuild = {
    ...parsed.build,
    note: undefined,
    camera: undefined,
    sky: undefined,
  };
  return {
    ok: true,
    build: sanitizedBuild,
    storefront,
    geometry: sanitizedBuild.geometry,
    canonicalBuildHash: encodeStorefrontBuildHash(sanitizedBuild),
  };
}

export function validateWorldItem(
  raw: unknown,
  options?: { allowBlankPlace?: boolean },
): ValidatedItemResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'World item must be an object' };
  }
  const item = raw as Record<string, unknown>;
  const kind = item.kind;
  if (kind !== 'swans' && kind !== 'build' && kind !== 'place') {
    return { ok: false, reason: `Unknown world item kind "${String(kind)}"` };
  }

  if (typeof item.label !== 'string') {
    return { ok: false, reason: 'Item label must be a string' };
  }
  const label = sanitizeLabel(item.label);
  if (!label) {
    return { ok: false, reason: 'Item label is empty or contains invalid characters' };
  }

  const x = item.x;
  const y = item.y;
  const z = item.z;
  if (
    typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > WORLD_LIMITS.maxCoord ||
    typeof y !== 'number' || !Number.isFinite(y) || y < WORLD_LIMITS.minY || y > WORLD_LIMITS.maxY ||
    typeof z !== 'number' || !Number.isFinite(z) || Math.abs(z) > WORLD_LIMITS.maxCoord
  ) {
    return { ok: false, reason: 'Item coordinates are out of range or non-finite' };
  }

  if (typeof item.water !== 'boolean') {
    return { ok: false, reason: 'Item water flag must be a boolean' };
  }

  if (typeof item.yaw !== 'number' || !Number.isFinite(item.yaw)) {
    return { ok: false, reason: 'Item yaw must be a finite number in radians' };
  }

  if (
    typeof item.scale !== 'number' ||
    !Number.isFinite(item.scale) ||
    item.scale < WORLD_LIMITS.minScale ||
    item.scale > WORLD_LIMITS.maxScale
  ) {
    return {
      ok: false,
      reason: `Item scale must be between ${WORLD_LIMITS.minScale} and ${WORLD_LIMITS.maxScale}`,
    };
  }

  const base = {
    label,
    x: roundNumber(x, 2),
    y: roundNumber(y, 2),
    z: roundNumber(z, 2),
    water: item.water,
    yaw: roundNumber(wrapAngle(item.yaw), 4),
    scale: roundNumber(item.scale, 3),
  };

  if (kind === 'swans') {
    if (item.buildHash !== undefined) {
      return { ok: false, reason: 'Swans item cannot have a buildHash' };
    }
    const rawCount = item.count === undefined ? 2 : item.count;
    if (
      typeof rawCount !== 'number' ||
      !Number.isInteger(rawCount) ||
      rawCount < WORLD_LIMITS.minSwans ||
      rawCount > WORLD_LIMITS.maxSwans
    ) {
      return {
        ok: false,
        reason: `Swans count must be an integer ${WORLD_LIMITS.minSwans}..${WORLD_LIMITS.maxSwans}`,
      };
    }
    const normalized: SwansWorldItem = {
      kind: 'swans',
      ...base,
      count: rawCount,
    };
    return { ok: true, item: normalized, stats: { swans: rawCount, instances: 0, signs: 0 } };
  }

  if (item.count !== undefined) {
    return { ok: false, reason: `${kind} item cannot have a swans count` };
  }

  if (kind === 'build') {
    if (typeof item.buildHash !== 'string' || !item.buildHash.trim()) {
      return { ok: false, reason: 'Build item requires a valid storefront buildHash' };
    }
    const parsed = parseStorefrontItemBuild(item.buildHash);
    if (!parsed.ok) {
      return { ok: false, reason: `Invalid build item: ${parsed.reason}` };
    }
    const normalized: BuildWorldItem = {
      kind: 'build',
      ...base,
      buildHash: parsed.canonicalBuildHash,
    };
    return {
      ok: true,
      item: normalized,
      stats: {
        swans: 0,
        instances: parsed.build.summary.instanceCount,
        signs: parsed.build.summary.signCount,
      },
    };
  }

  // kind === 'place'
  if (item.buildHash === undefined) {
    if (options?.allowBlankPlace) {
      const normalized: PlaceWorldItem = {
        kind: 'place',
        ...base,
      };
      return { ok: true, item: normalized, stats: { swans: 0, instances: 0, signs: 0 } };
    }
    return { ok: false, reason: 'Place item is missing 3D geometry (buildHash)' };
  }

  if (typeof item.buildHash !== 'string' || !item.buildHash.trim()) {
    return { ok: false, reason: 'Place buildHash must be a non-empty string' };
  }
  const parsed = parseGenericPlaceBuild(item.buildHash);
  if (!parsed.ok) {
    return { ok: false, reason: `Invalid place geometry: ${parsed.reason}` };
  }
  const normalized: PlaceWorldItem = {
    kind: 'place',
    ...base,
    buildHash: parsed.canonicalBuildHash,
  };
  return {
    ok: true,
    item: normalized,
    stats: {
      swans: 0,
      instances: parsed.build.summary.instanceCount,
      signs: parsed.build.summary.signCount,
    },
  };
}

export function validateWorld(
  raw: unknown,
  options?: { allowEmpty?: boolean; allowBlankPlace?: boolean },
): ValidatedWorldResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'World must be an object with an items array' };
  }
  const candidate = raw as Record<string, unknown>;
  if (!Array.isArray(candidate.items)) {
    return { ok: false, reason: 'World.items must be an array' };
  }
  if (!options?.allowEmpty && candidate.items.length === 0) {
    return { ok: false, reason: 'World has no items' };
  }
  if (candidate.items.length > WORLD_LIMITS.maxItems) {
    return {
      ok: false,
      reason: `Too many world items (${candidate.items.length}; maximum is ${WORLD_LIMITS.maxItems})`,
    };
  }

  const normalizedItems: WorldItem[] = [];
  let totalSwans = 0;
  let totalInstances = 0;
  let totalSigns = 0;

  for (let i = 0; i < candidate.items.length; i++) {
    const res = validateWorldItem(candidate.items[i], { allowBlankPlace: options?.allowBlankPlace });
    if (!res.ok) {
      return { ok: false, reason: `Item ${i + 1}: ${res.reason}` };
    }
    totalSwans += res.stats.swans;
    totalInstances += res.stats.instances;
    totalSigns += res.stats.signs;
    if (totalSwans > WORLD_LIMITS.maxTotalSwans) {
      return {
        ok: false,
        reason: `Too many swans across world (maximum is ${WORLD_LIMITS.maxTotalSwans})`,
      };
    }
    if (totalInstances > WORLD_LIMITS.maxTotalInstances) {
      return {
        ok: false,
        reason: `Too many 3D objects across world (maximum is ${WORLD_LIMITS.maxTotalInstances})`,
      };
    }
    if (totalSigns > WORLD_LIMITS.maxTotalSigns) {
      return {
        ok: false,
        reason: `Too many signs across world (maximum is ${WORLD_LIMITS.maxTotalSigns})`,
      };
    }
    normalizedItems.push(res.item);
  }

  return { ok: true, world: { items: normalizedItems } };
}
