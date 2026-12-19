import {
  encodeStorefrontBuildHash,
  getStorefrontContext,
  parseStorefrontBuildHash,
} from '../storefront-chat/spec.ts';
import {
  WORLD_LIMITS,
  type BuildWorldItem,
  type PlaceWorldItem,
  type SwansWorldItem,
} from './types.ts';
import { roundNumber, sanitizeLabel, validateWorldItem, wrapAngle } from './validate.ts';

export type SwansOptions = {
  label?: string;
  y?: number;
  water?: boolean;
  yaw?: number;
  scale?: number;
  count?: number;
};

export function swans(x: number, z: number, options?: SwansOptions): SwansWorldItem {
  const candidate: SwansWorldItem = {
    kind: 'swans',
    label: options?.label ?? 'Swans',
    x,
    y: options?.y ?? 0,
    z,
    water: options?.water ?? true,
    yaw: options?.yaw ?? 0,
    scale: options?.scale ?? 1,
    count: options?.count ?? 2,
  };
  const checked = validateWorldItem(candidate);
  if (!checked.ok || checked.item.kind !== 'swans') {
    throw new Error(checked.ok ? 'Invalid swans item' : checked.reason);
  }
  return checked.item;
}

export function fromBuild(
  hash: string,
  ground: (x: number, z: number) => number,
): BuildWorldItem | null {
  if (typeof hash !== 'string' || typeof ground !== 'function') return null;
  const parsed = parseStorefrontBuildHash(hash);
  if (!parsed.ok) return null;
  const storefront = getStorefrontContext(parsed.build.shopKey, ground);
  if (!storefront) return null;

  // Strip private notes, camera overrides, and sky overrides before embedding in a world.
  const canonicalBuildHash = encodeStorefrontBuildHash({
    ...parsed.build,
    note: undefined,
    camera: undefined,
    sky: undefined,
  });

  const candidate: BuildWorldItem = {
    kind: 'build',
    label: parsed.build.title,
    x: storefront.origin.x,
    y: storefront.origin.y,
    z: storefront.origin.z,
    water: false,
    yaw: storefront.yaw,
    scale: 1,
    buildHash: canonicalBuildHash,
  };
  const checked = validateWorldItem(candidate);
  if (!checked.ok || checked.item.kind !== 'build') return null;
  return checked.item;
}

export function blankPlace(
  x: number,
  y: number,
  z: number,
  water: boolean,
  label?: string,
): PlaceWorldItem {
  if (
    !Number.isFinite(x) || Math.abs(x) > WORLD_LIMITS.maxCoord ||
    !Number.isFinite(y) || y < WORLD_LIMITS.minY || y > WORLD_LIMITS.maxY ||
    !Number.isFinite(z) || Math.abs(z) > WORLD_LIMITS.maxCoord
  ) {
    throw new Error('Place coordinates are out of range or non-finite');
  }
  const cleanLabel = label !== undefined ? sanitizeLabel(label) : undefined;
  if (label !== undefined && !cleanLabel) {
    throw new Error('Place label is empty or contains invalid characters');
  }
  return {
    kind: 'place',
    label: cleanLabel ?? (water ? 'Water spot' : 'Island spot'),
    x: roundNumber(x, 2),
    y: roundNumber(y, 2),
    z: roundNumber(z, 2),
    water: Boolean(water),
    yaw: wrapAngle(0),
    scale: 1,
  };
}
