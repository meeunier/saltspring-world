import { maxRadius } from './island/navigation.ts';
import * as T from 'three';

// Scenery that a merged copy draws for waits here. Cameras skip it, the pointer does not.
export const standInLayer = 30;

export const SKY_NAMES = ['day', 'sunset', 'night'] as const;
export type SkyName = (typeof SKY_NAMES)[number];
export const DEFAULT_SKY: SkyName = 'day';
export const DEFAULT_TIDE = 55;

export const MOVING_BOAT_IDS = ['grand-banks-42'] as const;
export type MovingBoatId = (typeof MOVING_BOAT_IDS)[number];

export const MOVING_BOAT_META: Record<MovingBoatId, { label: string; detail: string }> = {
  'grand-banks-42': {
    label: 'Grand Banks 42',
    detail: 'Illustrative passage',
  },
};

export type CameraPose = {
  x: number;
  y: number;
  z: number;
  r: number;
  angle: number;
  tilt: number;
  zoom: number;
};

export type CameraSnapshot = CameraPose & {
  aspect?: number;
  sky: SkyName;
  tide: number;
};

export type SpotAnchor =
  | { frame: 'world'; x: number; y: number; z: number; label?: string; detail?: string }
  | { frame: 'tide'; x: number; y: number; z: number; label?: string; detail?: string }
  | { frame: 'boat'; boatId: MovingBoatId; x: number; y: number; z: number; label?: string; detail?: string };

export type SharePayload =
  | { kind: 'view'; camera: CameraSnapshot }
  | { kind: 'spot'; camera: CameraSnapshot; pin: SpotAnchor };

export type ParsedShare =
  | { ok: true; payload: SharePayload }
  | { ok: false; matched: boolean; reason?: string };

export type PickedSpot = {
  worldPoint: T.Vector3;
  anchor: SpotAnchor;
};

export type ShareActionResult = {
  outcome: 'shared' | 'copied' | 'cancelled' | 'fallback';
};

const MAX_HASH_LENGTH = 1024;
const WORLD_XY_LIMIT = 18000;
const WORLD_Y_MIN = -50;
const WORLD_Y_MAX = 1500;
const BOAT_LOCAL_XY_LIMIT = 40;
const BOAT_LOCAL_Y_MIN = -15;
const BOAT_LOCAL_Y_MAX = 30;
const MIN_RADIUS = 1.2;
const MAX_RADIUS = maxRadius;
const MIN_TILT = -0.35;
const MAX_TILT = 1.56;
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 4;
const MIN_ASPECT = 0.25;
const MAX_ASPECT = 4;

export function wrapAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function formatNumber(value: number, decimals: number) {
  const fixed = value.toFixed(decimals);
  if (!fixed.includes('.')) return fixed === '-0' ? '0' : fixed;
  const trimmed = fixed.replace(/\.?0+$/, '');
  return trimmed === '-0' ? '0' : trimmed;
}

function isMovingBoatId(value: string): value is MovingBoatId {
  return (MOVING_BOAT_IDS as readonly string[]).includes(value);
}

function isSkyName(value: string): value is SkyName {
  return (SKY_NAMES as readonly string[]).includes(value);
}

export function isShareHash(hash: string) {
  return /^#(?:spot|view)(?:\?|$)/i.test(hash.trim());
}

export function encodeShareHash(payload: SharePayload): string {
  const { camera } = payload;
  const params = new URLSearchParams();
  params.set('x', formatNumber(camera.x, 2));
  params.set('y', formatNumber(camera.y, 2));
  params.set('z', formatNumber(camera.z, 2));
  params.set('r', formatNumber(T.MathUtils.clamp(camera.r, MIN_RADIUS, MAX_RADIUS), 2));
  params.set('a', formatNumber(wrapAngle(camera.angle), 4));
  params.set('t', formatNumber(T.MathUtils.clamp(camera.tilt, MIN_TILT, MAX_TILT), 4));
  if (Math.abs(camera.zoom - 1) > 1e-4) {
    params.set('zm', formatNumber(T.MathUtils.clamp(camera.zoom, MIN_ZOOM, MAX_ZOOM), 4));
  }
  if (camera.aspect !== undefined && Number.isFinite(camera.aspect)) {
    params.set('ar', formatNumber(T.MathUtils.clamp(camera.aspect, MIN_ASPECT, MAX_ASPECT), 3));
  }
  if (camera.sky !== DEFAULT_SKY) params.set('sky', camera.sky);
  const tide = Math.round(T.MathUtils.clamp(camera.tide, 0, 100));
  if (tide !== DEFAULT_TIDE) params.set('td', String(tide));

  if (payload.kind === 'spot') {
    const { pin } = payload;
    params.set('px', formatNumber(pin.x, 2));
    params.set('py', formatNumber(pin.y, 2));
    params.set('pz', formatNumber(pin.z, 2));
    if (pin.frame === 'tide') {
      params.set('f', 't');
    } else if (pin.frame === 'boat') {
      params.set('f', 'b');
      params.set('b', pin.boatId);
    }
  }

  return `#${payload.kind}?${params.toString()}`;
}

export function buildShareUrl(baseHref: string, payload: SharePayload): string {
  const url = new URL(baseHref);
  url.search = '';
  url.hash = encodeShareHash(payload);
  return url.toString();
}

function parseFinite(raw: string | null, min: number, max: number): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < min || value > max) return undefined;
  return value;
}

export function parseShareHash(hash: string): ParsedShare {
  const trimmed = hash.trim();
  if (!isShareHash(trimmed)) return { ok: false, matched: false };
  if (trimmed.length > MAX_HASH_LENGTH) {
    return { ok: false, matched: true, reason: 'Hash exceeds maximum length' };
  }
  const qIndex = trimmed.indexOf('?');
  if (qIndex < 0) {
    return { ok: false, matched: true, reason: 'Missing share parameters' };
  }
  const kindRaw = trimmed.slice(1, qIndex).toLowerCase();
  if (kindRaw !== 'view' && kindRaw !== 'spot') {
    return { ok: false, matched: true, reason: 'Unknown share route' };
  }
  const query = trimmed.slice(qIndex + 1);
  if (!query) return { ok: false, matched: true, reason: 'Empty share parameters' };

  // Guard malformed percent-encoding before URLSearchParams normalizes it silently.
  try {
    decodeURIComponent(query.replaceAll('+', ' '));
  } catch {
    return { ok: false, matched: true, reason: 'Malformed URL encoding' };
  }

  const params = new URLSearchParams(query);
  const x = parseFinite(params.get('x'), -WORLD_XY_LIMIT, WORLD_XY_LIMIT);
  const y = parseFinite(params.get('y'), WORLD_Y_MIN, WORLD_Y_MAX);
  const z = parseFinite(params.get('z'), -WORLD_XY_LIMIT, WORLD_XY_LIMIT);
  const r = parseFinite(params.get('r'), MIN_RADIUS, MAX_RADIUS);
  const a = parseFinite(params.get('a'), -Math.PI * 4, Math.PI * 4);
  const t = parseFinite(params.get('t'), MIN_TILT, MAX_TILT);
  if (x === undefined || y === undefined || z === undefined || r === undefined || a === undefined || t === undefined) {
    return { ok: false, matched: true, reason: 'Invalid camera parameters' };
  }

  const zmRaw = params.get('zm');
  const zoom = zmRaw === null ? 1 : parseFinite(zmRaw, MIN_ZOOM, MAX_ZOOM);
  if (zoom === undefined) return { ok: false, matched: true, reason: 'Invalid zoom parameter' };

  const arRaw = params.get('ar');
  const aspect = arRaw === null ? undefined : parseFinite(arRaw, MIN_ASPECT, MAX_ASPECT);
  if (arRaw !== null && aspect === undefined) {
    return { ok: false, matched: true, reason: 'Invalid aspect parameter' };
  }

  const skyRaw = params.get('sky');
  let sky: SkyName = DEFAULT_SKY;
  if (skyRaw !== null) {
    const normalized = skyRaw.trim().toLowerCase();
    if (!isSkyName(normalized)) return { ok: false, matched: true, reason: 'Invalid sky parameter' };
    sky = normalized;
  }

  const tdRaw = params.get('td');
  const tide = tdRaw === null ? DEFAULT_TIDE : parseFinite(tdRaw, 0, 100);
  if (tide === undefined) return { ok: false, matched: true, reason: 'Invalid tide parameter' };

  const camera: CameraSnapshot = {
    x,
    y,
    z,
    r,
    angle: wrapAngle(a),
    tilt: t,
    zoom,
    aspect,
    sky,
    tide,
  };

  if (kindRaw === 'view') {
    return { ok: true, payload: { kind: 'view', camera } };
  }

  const frameRaw = (params.get('f') ?? 'w').trim().toLowerCase();
  if (frameRaw !== 'w' && frameRaw !== 't' && frameRaw !== 'b') {
    return { ok: false, matched: true, reason: 'Invalid pin frame' };
  }

  const xyLimit = frameRaw === 'b' ? BOAT_LOCAL_XY_LIMIT : WORLD_XY_LIMIT;
  const yMin = frameRaw === 'b' ? BOAT_LOCAL_Y_MIN : WORLD_Y_MIN;
  const yMax = frameRaw === 'b' ? BOAT_LOCAL_Y_MAX : WORLD_Y_MAX;
  const px = parseFinite(params.get('px'), -xyLimit, xyLimit);
  const py = parseFinite(params.get('py'), yMin, yMax);
  const pz = parseFinite(params.get('pz'), -xyLimit, xyLimit);
  if (px === undefined || py === undefined || pz === undefined) {
    return { ok: false, matched: true, reason: 'Invalid pin coordinates' };
  }

  if (frameRaw === 'b') {
    const boatRaw = (params.get('b') ?? '').trim().toLowerCase();
    if (!isMovingBoatId(boatRaw)) {
      return { ok: false, matched: true, reason: 'Unknown moving boat identity' };
    }
    const meta = MOVING_BOAT_META[boatRaw];
    return {
      ok: true,
      payload: {
        kind: 'spot',
        camera,
        pin: { frame: 'boat', boatId: boatRaw, x: px, y: py, z: pz, label: meta.label, detail: meta.detail },
      },
    };
  }

  return {
    ok: true,
    payload: {
      kind: 'spot',
      camera,
      pin: { frame: frameRaw === 't' ? 'tide' : 'world', x: px, y: py, z: pz },
    },
  };
}

export function captureCameraSnapshot(
  camera: Pick<T.PerspectiveCamera, 'position' | 'zoom'>,
  target: T.Vector3,
  options: {
    aspect: number;
    sky: SkyName;
    tide: number;
    movingBoat?: { position: T.Vector3; yaw: number };
  },
): CameraSnapshot {
  const offset = camera.position.clone().sub(target);
  const r = Math.max(MIN_RADIUS, offset.length());
  const tilt = T.MathUtils.clamp(Math.asin(T.MathUtils.clamp(offset.y / r, -1, 1)), MIN_TILT, MAX_TILT);
  const angle = Math.atan2(offset.x, offset.z);

  if (options.movingBoat) {
    const { position: boatPos, yaw: boatYaw } = options.movingBoat;
    const dx = target.x - boatPos.x;
    const dy = target.y - boatPos.y;
    const dz = target.z - boatPos.z;
    const cos = Math.cos(boatYaw);
    const sin = Math.sin(boatYaw);
    return {
      x: dx * cos - dz * sin,
      y: dy,
      z: dx * sin + dz * cos,
      r,
      angle: wrapAngle(angle - boatYaw),
      tilt,
      zoom: T.MathUtils.clamp(camera.zoom, MIN_ZOOM, MAX_ZOOM),
      aspect: T.MathUtils.clamp(options.aspect, MIN_ASPECT, MAX_ASPECT),
      sky: options.sky,
      tide: T.MathUtils.clamp(options.tide, 0, 100),
    };
  }

  return {
    x: target.x,
    y: target.y,
    z: target.z,
    r,
    angle: wrapAngle(angle),
    tilt,
    zoom: T.MathUtils.clamp(camera.zoom, MIN_ZOOM, MAX_ZOOM),
    aspect: T.MathUtils.clamp(options.aspect, MIN_ASPECT, MAX_ASPECT),
    sky: options.sky,
    tide: T.MathUtils.clamp(options.tide, 0, 100),
  };
}

export function resolveBoatWorldCamera(
  snapshot: CameraPose,
  boatPosition: T.Vector3,
  boatYaw: number,
): CameraPose {
  const cos = Math.cos(boatYaw);
  const sin = Math.sin(boatYaw);
  return {
    x: boatPosition.x + snapshot.x * cos + snapshot.z * sin,
    y: boatPosition.y + snapshot.y,
    z: boatPosition.z - snapshot.x * sin + snapshot.z * cos,
    r: snapshot.r,
    angle: wrapAngle(snapshot.angle + boatYaw),
    tilt: snapshot.tilt,
    zoom: snapshot.zoom,
  };
}

function projectPin(
  pose: CameraPose,
  aspect: number,
  fov: number,
  pinWorld: T.Vector3,
  place?: (cam: T.PerspectiveCamera, pose: CameraPose) => void,
) {
  const cam = new T.PerspectiveCamera(fov, aspect, 0.24, 11000);
  cam.zoom = pose.zoom;
  cam.updateProjectionMatrix();
  if (place) {
    place(cam, pose);
  } else {
    const axis = new T.Vector3(
      Math.sin(pose.angle) * Math.cos(pose.tilt),
      Math.sin(pose.tilt),
      Math.cos(pose.angle) * Math.cos(pose.tilt),
    );
    cam.position.set(pose.x, pose.y, pose.z).addScaledVector(axis, pose.r);
    cam.lookAt(pose.x, pose.y, pose.z);
  }
  cam.updateMatrixWorld();
  return pinWorld.clone().project(cam);
}

// Reopen the exact saved framing on the same viewport. When opened on a narrower
// viewport, pull back gently to preserve horizontal context, and if a pinned spot
// would still fall near or past the screen edge, shift the orbit target minimally
// toward the pin while keeping camera orientation intact.
export function adaptCameraForViewport(
  pose: CameraPose,
  sourceAspect: number | undefined,
  targetAspect: number,
  fov: number,
  pinWorld?: T.Vector3,
  place?: (cam: T.PerspectiveCamera, pose: CameraPose) => void,
): CameraPose {
  const safeTargetAspect = T.MathUtils.clamp(targetAspect, MIN_ASPECT, MAX_ASPECT);
  const safeSourceAspect = sourceAspect ? T.MathUtils.clamp(sourceAspect, MIN_ASPECT, MAX_ASPECT) : safeTargetAspect;
  const aspectRatio = safeSourceAspect / safeTargetAspect;

  const sameViewport = Math.abs(aspectRatio - 1) < 0.02;
  let r = pose.r;
  if (!sameViewport && aspectRatio > 1) {
    // Narrower destination viewport (e.g. desktop -> portrait phone): pull back gently.
    const factor = Math.min(1.75, Math.pow(aspectRatio, 0.55));
    r = T.MathUtils.clamp(pose.r * factor, MIN_RADIUS, MAX_RADIUS);
  }

  const base: CameraPose = { ...pose, r };
  if (!pinWorld) return base;

  const projected = projectPin(base, safeTargetAspect, fov, pinWorld, place);
  const maxX = sameViewport ? 0.94 : 0.72;
  const maxY = sameViewport ? 0.94 : 0.68;
  const inFrame = (p: T.Vector3) =>
    p.z >= -1 && p.z <= 1 && Math.abs(p.x) <= maxX && Math.abs(p.y) <= maxY;

  if (inFrame(projected)) return base;

  // Binary search the minimal target blend toward the pin so it sits cleanly inside the safe area.
  const blendPose = (alpha: number): CameraPose => ({
    ...base,
    x: T.MathUtils.lerp(base.x, pinWorld.x, alpha),
    y: T.MathUtils.lerp(base.y, pinWorld.y, alpha),
    z: T.MathUtils.lerp(base.z, pinWorld.z, alpha),
  });

  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    if (inFrame(projectPin(blendPose(mid), safeTargetAspect, fov, pinWorld, place))) hi = mid;
    else lo = mid;
  }
  return blendPose(hi);
}

function collectVisibleMeshes(object: T.Object3D, camera: T.Camera, out: T.Mesh[]) {
  if (!object.visible || object.userData.ignorePick) return;
  if (object instanceof T.LOD) {
    const level = object.getCurrentLevel();
    const active = object.levels[level]?.object;
    if (active) collectVisibleMeshes(active, camera, out);
    return;
  }
  if (object instanceof T.Mesh) {
    if (object instanceof T.InstancedMesh && object.count === 0) return;
    out.push(object);
  }
  for (const child of object.children) {
    collectVisibleMeshes(child, camera, out);
  }
}

type MovingBoatMeta = { id: MovingBoatId; name: string; detail: string };

function classifyHit(
  object: T.Object3D,
  worldPoint: T.Vector3,
  tideLevel: number,
): SpotAnchor {
  let tideAnchored = false;
  let boatLabel: string | undefined;
  let boatDetail: string | undefined;
  let isWater = false;

  let cur: T.Object3D | null = object;
  while (cur) {
    const moving = cur.userData.movingBoat as MovingBoatMeta | undefined;
    if (moving && isMovingBoatId(moving.id)) {
      cur.updateWorldMatrix(true, false);
      const local = cur.worldToLocal(worldPoint.clone());
      return {
        frame: 'boat',
        boatId: moving.id,
        x: local.x,
        y: local.y,
        z: local.z,
        label: moving.name,
        detail: moving.detail,
      };
    }
    if (!boatLabel && typeof cur.userData.boatLabel === 'string') {
      boatLabel = cur.userData.boatLabel;
      boatDetail = typeof cur.userData.boatDetail === 'string' ? cur.userData.boatDetail : 'Illustrative boat';
    }
    if (cur.userData.pickSurface === 'water') isWater = true;
    if (cur.userData.tideAnchored) tideAnchored = true;
    cur = cur.parent;
  }

  if (tideAnchored) {
    return {
      frame: 'tide',
      x: worldPoint.x,
      y: worldPoint.y - tideLevel,
      z: worldPoint.z,
      label: boatLabel ?? (isWater ? 'Water' : undefined),
      detail: boatLabel ? boatDetail : undefined,
    };
  }

  return {
    frame: 'world',
    x: worldPoint.x,
    y: worldPoint.y,
    z: worldPoint.z,
  };
}

// Raycaster intersects the entire leaf quad, including gaps discarded by the shader.
const leafPixels = new WeakMap<T.Texture, ImageData[]>();

// A distant tree can occupy just a few pixels. Sample the two nearest mip
// levels so isolated full-resolution leaves do not obscure the hillside.
function alphaAt(image: ImageData, uv: T.Vector2) {
  const { width, height, data } = image;
  const x = T.MathUtils.clamp(uv.x * width - 0.5, 0, width - 1);
  const y = T.MathUtils.clamp(uv.y * height - 0.5, 0, height - 1);
  const row = (j: number) => T.MathUtils.lerp(
    data[4 * (j * width + Math.floor(x)) + 3],
    data[4 * (j * width + Math.ceil(x)) + 3], x % 1,
  );
  return T.MathUtils.lerp(row(Math.floor(y)), row(Math.ceil(y)), y % 1);
}

function visibleTexel(hit: T.Intersection, pixelAngle: number) {
  if (!hit.uv || !(hit.object instanceof T.Mesh)) return true;
  const materials = hit.object.material;
  const material = Array.isArray(materials) ? materials[hit.face?.materialIndex ?? 0] : materials;
  const map: T.Texture<HTMLImageElement | HTMLCanvasElement> | undefined = material?.map;
  if (!map?.image || !material.alphaTest) return true;

  const distant = hit.object.geometry === treePlane && map.generateMipmaps && pixelAngle > 0;
  let pixels = leafPixels.get(map);
  if (!pixels || (distant && pixels.length === 1)) {
    const canvas = document.createElement('canvas');
    canvas.width = map.image.width;
    canvas.height = map.image.height;
    const ctx = canvas.getContext('2d');
    if (!ctx || !canvas.width || !canvas.height) return true;
    ctx.drawImage(map.image, 0, 0);
    pixels = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
    if (distant) {
      ctx.globalCompositeOperation = 'copy';
      let w = canvas.width, h = canvas.height;
      while (w > 1 && h > 1) {
        const nextW = w >> 1, nextH = h >> 1;
        ctx.drawImage(canvas, 0, 0, w, h, 0, 0, nextW, nextH);
        w = nextW;
        h = nextH;
        pixels.push(ctx.getImageData(0, 0, w, h));
      }
    }
    leafPixels.set(map, pixels);
  }
  const uv = map.transformUv(hit.uv.clone());
  const footprint = distant ? hit.distance * pixelAngle * pixels[0].width / hit.object.userData.width : 1;
  const level = Math.min(pixels.length - 1, Math.log2(Math.max(1, footprint)));
  const alpha = T.MathUtils.lerp(alphaAt(pixels[Math.floor(level)], uv), alphaAt(pixels[Math.ceil(level)], uv), level % 1);
  return alpha * material.opacity >= material.alphaTest * 255;
}

// Mirror the distant tree vertex shader in foliage.ts. The instance yaw cancels
// because the trees have equal X and Z scales. A plain plane uses the final UVs
// without the shader's -2 flag. Never change the geometry used for drawing.
const treePlane = new T.PlaneGeometry();
function intersectTrees(batch: T.InstancedMesh, raycaster: T.Raycaster, hits: T.Intersection[]) {
  const matrix = new T.Matrix4();
  const centre = new T.Vector3(), scale = new T.Vector3(), axis = new T.Vector3();
  const right = new T.Vector3(), up = new T.Vector3();

  for (let i = 0; i < batch.count; i++) {
    batch.getMatrixAt(i, matrix);
    matrix.premultiply(batch.matrixWorld);
    centre.setFromMatrixPosition(matrix);
    scale.setFromMatrixScale(matrix);
    if (raycaster.ray.distanceSqToPoint(centre) > scale.lengthSq() / 4) continue;
    axis.subVectors(raycaster.ray.origin, centre).normalize();
    right.set(axis.z + 0.00001, 0, -axis.x).normalize();
    up.crossVectors(axis, right);
    const plane = new T.Mesh(treePlane, batch.material);
    plane.userData.width = scale.x;
    plane.matrixWorld.makeBasis(right.multiply(scale), up.multiply(scale), axis).setPosition(centre);
    plane.raycast(raycaster, hits);
  }
}

export function pickVisibleSpot(
  scene: T.Object3D,
  camera: T.PerspectiveCamera,
  ndcX: number,
  ndcY: number,
  tideLevel: number,
  viewportHeight = Infinity,
): PickedSpot | undefined {
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const raycaster = new T.Raycaster();
  raycaster.setFromCamera(new T.Vector2(ndcX, ndcY), camera);
  raycaster.layers.enable(standInLayer);

  const candidates: T.Mesh[] = [];
  collectVisibleMeshes(scene, camera, candidates);
  if (!candidates.length) return undefined;

  const hits: T.Intersection[] = [];
  const ordinary: T.Mesh[] = [];
  for (const mesh of candidates) {
    if (mesh instanceof T.InstancedMesh && mesh.geometry.userData.treeBillboard) intersectTrees(mesh, raycaster, hits);
    else ordinary.push(mesh);
  }
  raycaster.intersectObjects(ordinary, false, hits);
  const pixelAngle = 2 / (camera.projectionMatrix.elements[5] * viewportHeight);
  const hit = hits.find((h) => Number.isFinite(h.distance) && h.distance > 0 && visibleTexel(h, pixelAngle));
  if (!hit) return undefined;

  const worldPoint = hit.point.clone();
  const anchor = classifyHit(hit.object, worldPoint, tideLevel);
  return { worldPoint, anchor };
}

export function resolvePinWorldPoint(
  anchor: SpotAnchor,
  tideLevel: number,
  movingBoats?: ReadonlyMap<string, T.Object3D>,
): T.Vector3 | undefined {
  if (anchor.frame === 'world') {
    return new T.Vector3(anchor.x, anchor.y, anchor.z);
  }
  if (anchor.frame === 'tide') {
    return new T.Vector3(anchor.x, anchor.y + tideLevel, anchor.z);
  }
  const boat = movingBoats?.get(anchor.boatId);
  if (!boat) return undefined;
  boat.updateWorldMatrix(true, false);
  return boat.localToWorld(new T.Vector3(anchor.x, anchor.y, anchor.z));
}

export function spotHeading(anchor: SpotAnchor): { title: string; subtitle?: string } {
  if (anchor.frame === 'boat') {
    const meta = MOVING_BOAT_META[anchor.boatId];
    return { title: anchor.label ?? meta.label, subtitle: anchor.detail ?? meta.detail };
  }
  if (anchor.label === 'Water') {
    return { title: 'Pinned spot', subtitle: 'Water' };
  }
  if (anchor.label) {
    return { title: anchor.label, subtitle: anchor.detail ?? 'Illustrative boat' };
  }
  return { title: 'Pinned spot' };
}

export async function nativeShareUrl(
  url: string,
  title: string,
  shareFn?: (data: { title: string; url: string }) => Promise<void>,
): Promise<ShareActionResult> {
  const fn =
    shareFn ??
    (typeof navigator !== 'undefined' && typeof navigator.share === 'function'
      ? (data: { title: string; url: string }) => navigator.share(data)
      : undefined);
  if (!fn) return { outcome: 'fallback' };
  try {
    await fn({ title, url });
    return { outcome: 'shared' };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { outcome: 'cancelled' };
    }
    return { outcome: 'fallback' };
  }
}

export async function copyShareUrl(
  url: string,
  env?: {
    writeText?: (text: string) => Promise<void>;
    execCopy?: (text: string) => boolean;
  },
): Promise<ShareActionResult> {
  const writeText =
    env?.writeText ??
    (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function'
      ? (text: string) => navigator.clipboard.writeText(text)
      : undefined);

  if (writeText) {
    try {
      await writeText(url);
      return { outcome: 'copied' };
    } catch {
      // Fall through to execCommand / manual input fallback.
    }
  }

  const execCopy =
    env?.execCopy ??
    ((text: string) => {
      if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false;
      const input = document.createElement('textarea');
      input.value = text;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      input.style.pointerEvents = 'none';
      document.body.append(input);
      input.focus();
      input.select();
      try {
        return document.execCommand('copy');
      } catch {
        return false;
      } finally {
        input.remove();
      }
    });

  if (execCopy(url)) return { outcome: 'copied' };
  return { outcome: 'fallback' };
}
