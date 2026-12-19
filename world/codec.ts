import { cleanBaseUrl, getStorefrontContext } from '../storefront-chat/spec.ts';
import {
  WORLD_LIMITS,
  WORLD_VERSION,
  type BuildWorldItem,
  type PlaceWorldItem,
  type SwansWorldItem,
  type World,
  type WorldItem,
} from './types.ts';
import {
  encodeDisplayText,
  encodeGeometryToken,
  formatNumber,
  parseGenericPlaceBuild,
  parseStorefrontItemBuild,
  parseStrictFinite,
  sanitizeLabel,
  validateWorld,
  wrapAngle,
} from './validate.ts';

const ALLOWED_FIELDS = new Set(['k', 'l', 'x', 'y', 'z', 'w', 'yaw', 'sc', 'c', 's', 'g']);
const INDEXED_KEY_RE = /^(k|l|x|y|z|w|yaw|sc|c|s|g)(0|[1-9]\d*)$/;

export function isWorldHash(hash: string): boolean {
  return /^#world(?:\?|$)/i.test(hash.trim());
}

function parseBoolFlag(raw: string | undefined, fallback: boolean): boolean | undefined {
  if (raw === undefined) return fallback;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === '1' || cleaned === 'true') return true;
  if (cleaned === '0' || cleaned === 'false') return false;
  return undefined;
}

function decodeItemFields(fields: ReadonlyMap<string, string>): WorldItem | null {
  const kindRaw = (fields.get('k') ?? '').trim().toLowerCase();
  if (kindRaw !== 'swans' && kindRaw !== 'build' && kindRaw !== 'place') return null;

  const x = parseStrictFinite(fields.get('x'), -WORLD_LIMITS.maxCoord, WORLD_LIMITS.maxCoord);
  const z = parseStrictFinite(fields.get('z'), -WORLD_LIMITS.maxCoord, WORLD_LIMITS.maxCoord);
  if (x === undefined || z === undefined) return null;

  const yRaw = fields.get('y');
  const y = yRaw === undefined ? 0 : parseStrictFinite(yRaw, WORLD_LIMITS.minY, WORLD_LIMITS.maxY);
  if (y === undefined) return null;

  const water = parseBoolFlag(fields.get('w'), kindRaw === 'swans');
  if (water === undefined) return null;

  const yawRaw = fields.get('yaw');
  const yaw = yawRaw === undefined ? 0 : parseStrictFinite(yawRaw, -Math.PI * 4, Math.PI * 4);
  if (yaw === undefined) return null;

  const scRaw = fields.get('sc');
  const scale = scRaw === undefined ? 1 : parseStrictFinite(scRaw, WORLD_LIMITS.minScale, WORLD_LIMITS.maxScale);
  if (scale === undefined) return null;

  const labelRaw = fields.get('l');
  let label: string | undefined;
  if (labelRaw !== undefined) {
    label = sanitizeLabel(labelRaw);
    if (!label) return null;
  }

  if (kindRaw === 'swans') {
    if (fields.has('s') || fields.has('g')) return null;
    const countRaw = fields.get('c');
    const count =
      countRaw === undefined
        ? 2
        : parseStrictFinite(countRaw, WORLD_LIMITS.minSwans, WORLD_LIMITS.maxSwans);
    if (count === undefined || !Number.isInteger(count)) return null;

    const item: SwansWorldItem = {
      kind: 'swans',
      label: label ?? 'Swans',
      x,
      y,
      z,
      water,
      yaw: wrapAngle(yaw),
      scale,
      count,
    };
    return item;
  }

  if (fields.has('c')) return null;

  if (kindRaw === 'build') {
    const shopKey = (fields.get('s') ?? '').trim().toLowerCase();
    const geom = (fields.get('g') ?? '').trim();
    if (!shopKey || !geom) return null;
    const storefront = getStorefrontContext(shopKey);
    if (!storefront) return null;

    const resolvedLabel = label ?? `${storefront.name} idea`;
    const buildHash = `#build?s=${shopKey}&t=${encodeDisplayText(resolvedLabel)}&g=${encodeGeometryToken(geom)}`;
    const item: BuildWorldItem = {
      kind: 'build',
      label: resolvedLabel,
      x,
      y,
      z,
      water,
      yaw: wrapAngle(yaw),
      scale,
      buildHash,
    };
    return item;
  }

  // kindRaw === 'place'
  if (fields.has('s')) return null;
  const geom = (fields.get('g') ?? '').trim();
  if (!geom) return null;
  const item: PlaceWorldItem = {
    kind: 'place',
    label: label ?? 'Custom creation',
    x,
    y,
    z,
    water,
    yaw: wrapAngle(yaw),
    scale,
    buildHash: `#build?g=${encodeGeometryToken(geom)}`,
  };
  return item;
}

export function parseWorld(hash: string): World | null {
  if (typeof hash !== 'string') return null;
  const trimmed = hash.trim();
  if (!isWorldHash(trimmed)) return null;
  if (trimmed.length > WORLD_LIMITS.maxHashLength) return null;

  const qIndex = trimmed.indexOf('?');
  if (qIndex < 0) return null;
  const query = trimmed.slice(qIndex + 1);
  if (!query) return null;

  // Guard malformed percent-encoding before URLSearchParams normalizes it silently.
  try {
    decodeURIComponent(query.replaceAll('+', ' '));
  } catch {
    return null;
  }

  const params = new URLSearchParams(query);
  const seenKeys = new Set<string>();
  const bareFields = new Map<string, string>();
  const indexedFields = new Map<number, Map<string, string>>();

  for (const [rawKey, value] of params.entries()) {
    const key = rawKey.trim().toLowerCase();
    if (!key || seenKeys.has(key)) return null;
    seenKeys.add(key);

    if (key === 'v') {
      if (value.trim() !== String(WORLD_VERSION)) return null;
      continue;
    }

    if (ALLOWED_FIELDS.has(key)) {
      bareFields.set(key, value);
      continue;
    }

    const match = INDEXED_KEY_RE.exec(key);
    if (!match) return null;
    const field = match[1];
    const index = Number(match[2]);
    if (!Number.isInteger(index) || index < 0 || index >= WORLD_LIMITS.maxItems) return null;
    let bucket = indexedFields.get(index);
    if (!bucket) {
      bucket = new Map<string, string>();
      indexedFields.set(index, bucket);
    }
    bucket.set(field, value);
  }

  const hasBare = bareFields.size > 0;
  const hasIndexed = indexedFields.size > 0;
  if (hasBare && hasIndexed) return null;
  if (!hasBare && !hasIndexed) return null;

  const rawItems: WorldItem[] = [];
  if (hasBare) {
    const item = decodeItemFields(bareFields);
    if (!item) return null;
    rawItems.push(item);
  } else {
    const count = indexedFields.size;
    if (count > WORLD_LIMITS.maxItems) return null;
    for (let i = 0; i < count; i++) {
      const bucket = indexedFields.get(i);
      if (!bucket) return null;
      const item = decodeItemFields(bucket);
      if (!item) return null;
      rawItems.push(item);
    }
  }

  const validated = validateWorld({ items: rawItems }, { allowEmpty: false });
  return validated.ok ? validated.world : null;
}

function encodeItemParams(item: WorldItem, suffix: string): string[] {
  const out: string[] = [];
  out.push(`k${suffix}=${item.kind}`);
  out.push(`l${suffix}=${encodeDisplayText(item.label)}`);
  out.push(`x${suffix}=${formatNumber(item.x, 2)}`);
  if (Math.abs(item.y) > 1e-4) {
    out.push(`y${suffix}=${formatNumber(item.y, 2)}`);
  }
  out.push(`z${suffix}=${formatNumber(item.z, 2)}`);

  if (item.kind === 'swans') {
    out.push(`w${suffix}=${item.water ? '1' : '0'}`);
  } else if (item.water) {
    out.push(`w${suffix}=1`);
  }

  const yaw = wrapAngle(item.yaw);
  if (Math.abs(yaw) > 1e-4) {
    out.push(`yaw${suffix}=${formatNumber(yaw, 4)}`);
  }
  if (Math.abs(item.scale - 1) > 1e-4) {
    out.push(`sc${suffix}=${formatNumber(item.scale, 3)}`);
  }

  if (item.kind === 'swans') {
    const count = item.count ?? 2;
    if (count !== 2) {
      out.push(`c${suffix}=${count}`);
    }
  } else if (item.kind === 'build') {
    const parsed = parseStorefrontItemBuild(item.buildHash);
    if (!parsed.ok) throw new Error(parsed.reason);
    out.push(`s${suffix}=${parsed.build.shopKey}`);
    out.push(`g${suffix}=${encodeGeometryToken(parsed.geometry)}`);
  } else {
    if (!item.buildHash) throw new Error('Place item is missing 3D geometry');
    const parsed = parseGenericPlaceBuild(item.buildHash);
    if (!parsed.ok) throw new Error(parsed.reason);
    out.push(`g${suffix}=${encodeGeometryToken(parsed.geometry)}`);
  }

  return out;
}

export function worldHash(world: World): string {
  const validated = validateWorld(world, { allowEmpty: false });
  if (!validated.ok) {
    throw new Error(`Invalid world: ${validated.reason}`);
  }
  const { items } = validated.world;
  const parts: string[] = [`v=${WORLD_VERSION}`];
  if (items.length === 1) {
    parts.push(...encodeItemParams(items[0], ''));
  } else {
    for (let i = 0; i < items.length; i++) {
      parts.push(...encodeItemParams(items[i], String(i)));
    }
  }

  const hash = `#world?${parts.join('&')}`;
  if (hash.length > WORLD_LIMITS.maxHashLength) {
    throw new Error(
      `World link exceeds maximum length (${hash.length} > ${WORLD_LIMITS.maxHashLength} chars)`,
    );
  }
  return hash;
}

export function buildWorldUrl(baseHref: string, world: World): string {
  return `${cleanBaseUrl(baseHref)}${worldHash(world)}`;
}
