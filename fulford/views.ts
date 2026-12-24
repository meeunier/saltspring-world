export const WORLD_ORIGIN = {
  crs: 'NAD83(CSRS) / UTM zone 10N',
  easting: 466900,
  northing: 5402000,
  seaLevel: 0,
  axes: {
    east: '+X',
    south: '+Z',
    up: '+Y',
  },
} as const;

export type Vec3Tuple = readonly [number, number, number];

export type CameraView = {
  position: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
};

export type FulfordStopId = 'aerial' | 'ferry-approach' | 'docks' | 'street' | 'pedestrian' | 'lineup' | 'mercantile' | 'rock-salt' | 'pottery' | 'wardrobe' | 'morningside';

export type FulfordStop = CameraView & {
  id: FulfordStopId;
  label: string;
  caption: string;
  estimated: true;
};

export const DEFAULT_FOV = 44;
export const DEFAULT_STOP_ID: FulfordStopId = 'aerial';
export const MODEL_URL = '/fulford.glb';

// Metres relative to the local origin. Each stop is composed against the exported geometry.
export const FULFORD_STOPS: readonly FulfordStop[] = [
  {
    id: 'aerial',
    label: 'Aerial',
    caption: 'Fulford Harbour and the village at the head of the bay',
    position: [-99, 115, 215],
    target: [36, 4, 90],
    fov: 43,
    estimated: true,
  },
  {
    id: 'ferry-approach',
    label: 'Ferry approach',
    caption: 'Looking along the ramp from the water',
    position: [-92, 12, 71],
    target: [2, 4, 94],
    fov: 39,
    estimated: true,
  },
  {
    id: 'docks',
    label: 'Docks',
    caption: 'The public wharf and the south float',
    position: [4, 13, 173],
    target: [34, 3, 126],
    fov: 52,
    estimated: true,
  },
  {
    id: 'lineup',
    label: 'Ferry lineup',
    caption: 'Eleven boarding lanes with an illustrative queue',
    position: [59, 13, 98],
    target: [12, 3, 90],
    fov: 54,
    estimated: true,
  },
  {
    id: 'street',
    label: 'Street',
    caption: 'Down Fulford-Ganges Road toward the ferry',
    position: [110, 10.7, 43],
    target: [75, 6.25, 98],
    fov: 27,
    estimated: true,
  },
  {
    id: 'rock-salt',
    label: 'Rock Salt',
    caption: 'Rock Salt at Morningside Road',
    position: [66, 4.85, 97],
    target: [60, 5.45, 111],
    fov: 53,
    estimated: true,
  },
  {
    id: 'mercantile',
    label: 'Mercantile',
    caption: 'Salt Spring Mercantile from the forecourt',
    position: [90.44, 4.61, 89.93],
    target: [103.65, 6.5, 104.3],
    fov: 50,
    estimated: true,
  },
  {
    id: 'pedestrian',
    label: 'Pedestrian',
    caption: 'On foot by The Wardrobe and The Pottery',
    position: [88, 5.1, 98],
    target: [94, 5, 83],
    fov: 57,
    estimated: true,
  },
  {
    id: 'pottery',
    label: 'The Pottery',
    caption: 'The Pottery from the road',
    position: [92, 4.65, 64],
    target: [100, 5.15, 69],
    fov: 49,
    estimated: true,
  },
  {
    id: 'wardrobe',
    label: 'The Wardrobe',
    caption: 'The Wardrobe from the road',
    position: [83, 4.7, 78],
    target: [91, 4.55, 82],
    fov: 49,
    estimated: true,
  },
  {
    id: 'morningside',
    label: 'Morningside Road',
    caption: 'Rock Salt and the post office from Morningside Road',
    position: [90, 4.75, 118.5],
    target: [73, 5.1, 115.5],
    fov: 49,
    estimated: true,
  },
] as const;

const STOP_ALIASES: Record<string, FulfordStopId> = {
  lineup: 'lineup',
  mercantile: 'mercantile',
  'rock-salt': 'rock-salt',
  aerial: 'aerial',
  overview: 'aerial',
  harbour: 'aerial',
  'ferry-approach': 'ferry-approach',
  ferry: 'ferry-approach',
  approach: 'ferry-approach',
  terminal: 'ferry-approach',
  docks: 'docks',
  dock: 'docks',
  wharf: 'docks',
  street: 'street',
  'village-street': 'street',
  village: 'street',
  road: 'street',
  pedestrian: 'pedestrian',
  pottery: 'pottery',
  wardrobe: 'wardrobe',
  morningside: 'morningside',
  walk: 'pedestrian',
  waterfront: 'pedestrian',
};

const WORLD_HORIZ_LIMIT = 2400;
const MIN_EYE_Y = 1.1;
const MAX_EYE_Y = 1200;
const MIN_TARGET_Y = 0;
const MAX_TARGET_Y = 400;
const MIN_FOV = 24;
const MAX_FOV = 70;
const MIN_CAM_DISTANCE = 2;
const MAX_HASH_LENGTH = 512;

export type ParsedFulfordView =
  | { kind: 'stop'; stop: FulfordStop; matched: boolean }
  | { kind: 'custom'; camera: CameraView; matched: true };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function formatNumber(value: number, decimals = 1) {
  const rounded = value.toFixed(decimals);
  const trimmed = rounded.includes('.') ? rounded.replace(/\.?0+$/, '') : rounded;
  return trimmed === '-0' ? '0' : trimmed;
}

export function normalizeStopSlug(raw: string): string {
  return raw
    .trim()
    .replace(/^#/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getFulfordStop(id: string): FulfordStop | undefined {
  const normalized = normalizeStopSlug(id);
  const canonical = STOP_ALIASES[normalized];
  if (!canonical) return undefined;
  return FULFORD_STOPS.find((stop) => stop.id === canonical);
}

export function defaultFulfordStop(): FulfordStop {
  return FULFORD_STOPS[0];
}

export function clampCameraView(view: CameraView): CameraView {
  const px = clamp(view.position[0], -WORLD_HORIZ_LIMIT, WORLD_HORIZ_LIMIT);
  const py = clamp(view.position[1], MIN_EYE_Y, MAX_EYE_Y);
  const pz = clamp(view.position[2], -WORLD_HORIZ_LIMIT, WORLD_HORIZ_LIMIT);

  const tx = clamp(view.target[0], -WORLD_HORIZ_LIMIT, WORLD_HORIZ_LIMIT);
  const ty = clamp(view.target[1], MIN_TARGET_Y, MAX_TARGET_Y);
  const tz = clamp(view.target[2], -WORLD_HORIZ_LIMIT, WORLD_HORIZ_LIMIT);

  let dx = px - tx;
  let dy = py - ty;
  let dz = pz - tz;
  const dist = Math.hypot(dx, dy, dz);

  let finalPx = px;
  let finalPy = py;
  let finalPz = pz;
  if (dist < MIN_CAM_DISTANCE) {
    if (dist < 1e-4) {
      dx = 0;
      dy = 1.5;
      dz = MIN_CAM_DISTANCE;
    } else {
      const scale = MIN_CAM_DISTANCE / dist;
      dx *= scale;
      dy *= scale;
      dz *= scale;
    }
    finalPx = clamp(tx + dx, -WORLD_HORIZ_LIMIT, WORLD_HORIZ_LIMIT);
    finalPy = clamp(ty + dy, MIN_EYE_Y, MAX_EYE_Y);
    finalPz = clamp(tz + dz, -WORLD_HORIZ_LIMIT, WORLD_HORIZ_LIMIT);
  }

  const fov = clamp(Number.isFinite(view.fov) ? view.fov : DEFAULT_FOV, MIN_FOV, MAX_FOV);

  return {
    position: [finalPx, finalPy, finalPz],
    target: [tx, ty, tz],
    fov,
  };
}

function parseTuple(raw: string | null): Vec3Tuple | undefined {
  if (!raw) return undefined;
  const parts = raw.split(',');
  if (parts.length !== 3 || parts.some(part => !part.trim())) return undefined;
  const nums = parts.map((part) => Number(part.trim()));
  if (nums.some((n) => !Number.isFinite(n))) return undefined;
  return [nums[0], nums[1], nums[2]];
}

export function formatStopHash(id: FulfordStopId): string {
  return `#${id}`;
}

export function formatCustomViewHash(view: CameraView): string {
  const safe = clampCameraView(view);
  const params = new URLSearchParams();
  params.set('p', safe.position.map((v) => formatNumber(v, 3)).join(','));
  params.set('t', safe.target.map((v) => formatNumber(v, 3)).join(','));
  const roundedFov = Number(safe.fov.toFixed(2));
  if (roundedFov !== DEFAULT_FOV) {
    params.set('fov', String(roundedFov));
  }
  return `#view?${params.toString()}`;
}

export function parseFulfordHash(hash: string): ParsedFulfordView {
  const trimmed = hash.trim();
  if (!trimmed || trimmed === '#') {
    return { kind: 'stop', stop: defaultFulfordStop(), matched: false };
  }
  if (trimmed.length > MAX_HASH_LENGTH) {
    return { kind: 'stop', stop: defaultFulfordStop(), matched: false };
  }

  const customMatch = /^#view\?(.+)$/i.exec(trimmed);
  if (customMatch) {
    const params = new URLSearchParams(customMatch[1]);
    const position = parseTuple(params.get('p'));
    const target = parseTuple(params.get('t'));
    if (position && target) {
      const fovRaw = params.get('fov');
      const parsedFov = fovRaw !== null ? Number(fovRaw) : DEFAULT_FOV;
      const fov = Number.isFinite(parsedFov) ? parsedFov : DEFAULT_FOV;
      return {
        kind: 'custom',
        camera: clampCameraView({ position, target, fov }),
        matched: true,
      };
    }
    return { kind: 'stop', stop: defaultFulfordStop(), matched: false };
  }

  const stop = getFulfordStop(trimmed);
  if (stop) {
    return { kind: 'stop', stop, matched: true };
  }

  return { kind: 'stop', stop: defaultFulfordStop(), matched: false };
}

export function cameraMatchesStop(
  view: CameraView,
  stop: FulfordStop,
  positionTolerance = 0.05,
  targetTolerance = 0.05,
): boolean {
  const posDelta = Math.hypot(
    view.position[0] - stop.position[0],
    view.position[1] - stop.position[1],
    view.position[2] - stop.position[2],
  );
  const targetDelta = Math.hypot(
    view.target[0] - stop.target[0],
    view.target[1] - stop.target[1],
    view.target[2] - stop.target[2],
  );
  return Math.abs(view.fov - stop.fov) < 0.1 && posDelta <= positionTolerance && targetDelta <= targetTolerance;
}

export function buildShareHash(view: CameraView, activeStopId?: FulfordStopId): string {
  if (activeStopId) {
    const active = getFulfordStop(activeStopId);
    if (active && cameraMatchesStop(view, active)) {
      return formatStopHash(active.id);
    }
  }
  for (const stop of FULFORD_STOPS) {
    if (cameraMatchesStop(view, stop)) {
      return formatStopHash(stop.id);
    }
  }
  return formatCustomViewHash(view);
}

export function adaptFovForAspect(baseFov: number, aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= 0.9) return baseFov;
  // Keep about the width of a square crop as the viewport narrows.
  const vertical = 360 / Math.PI * Math.atan(Math.tan(baseFov * Math.PI / 360) * 0.9 / aspect);
  return clamp(vertical, MIN_FOV, 89);
}
