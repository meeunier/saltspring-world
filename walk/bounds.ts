import { deck, onWharfApproach } from '../waterfront/wharf-layout.ts';
import type { Obstacles } from '../obstacles.ts';

export type WalkBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minGroundY: number;
};

// Spawn on the paved Purvis Lane roadway looking east toward Mouat's Home Hardware
// with the Harbour Building directly on the left and Ganges Centre on the right.
export const WALK_SPAWN = {
  x: 48,
  z: 453.6,
  heading: 1.42,
} as const;

// Recognizable downtown Ganges village core: Purvis Lane, Harbour Building,
// Mouat's, Thrifty Foods, Lower Ganges Road, Ganges Centre and Grace Point Square.
export const WALK_BOUNDS: WalkBounds = {
  minX: -64,
  maxX: 166,
  minZ: 406,
  maxZ: 568,
  minGroundY: 3.25,
};

export const PEDESTRIAN_RADIUS = 0.42;

const landmarks: { name: string; x: number; z: number; radius: number }[] = [
  { name: 'Harbour Building', x: 57.5, z: 444.5, radius: 10.5 },
  { name: 'Tree House Café', x: 81, z: 432, radius: 13 },
  { name: 'Mouat’s', x: 86, z: 462, radius: 18 },
  { name: 'Thrifty Foods', x: 18, z: 432, radius: 20 },
  { name: 'Ganges Centre', x: 41, z: 484, radius: 16 },
  { name: 'Grace Point Square', x: 134, z: 525, radius: 34 },
  { name: 'Purvis Lane', x: 48, z: 456, radius: 34 },
  { name: 'Lower Ganges Rd', x: -16, z: 495, radius: 52 },
];

export function walkLandmark(x: number, z: number) {
  for (const area of landmarks) {
    if (Math.hypot(x - area.x, z - area.z) <= area.radius) return area.name;
  }
  return 'Downtown Ganges';
}

export function clampToWalkZone(x: number, z: number, bounds: WalkBounds = WALK_BOUNDS) {
  const cx = Math.max(bounds.minX, Math.min(bounds.maxX, x));
  const cz = Math.max(bounds.minZ, Math.min(bounds.maxZ, z));
  return { x: cx, z: cz, clamped: cx !== x || cz !== z };
}

export function walkGroundHeight(
  x: number,
  z: number,
  meshHeight: (x: number, z: number) => number,
  obstacles?: Obstacles,
) {
  const terrainY = meshHeight(x, z);
  // Keep the existing shoreline limit, but stand on the pavement above the sloping bank.
  const ground = onWharfApproach(x, z) ? Math.max(terrainY, deck) : terrainY;
  return obstacles ? obstacles.supportHeight(x, z, ground) : ground;
}

export function isDryWalkGround(
  x: number,
  z: number,
  meshHeight: (x: number, z: number) => number,
  tide: number,
  bounds: WalkBounds = WALK_BOUNDS,
) {
  return meshHeight(x, z) >= Math.max(bounds.minGroundY, tide + 0.65);
}

export function resolveWalkStep(
  fromX: number,
  fromZ: number,
  targetX: number,
  targetZ: number,
  meshHeight: (x: number, z: number) => number,
  tide: number,
  obstacles?: Obstacles,
  radius = PEDESTRIAN_RADIUS,
  bounds: WalkBounds = WALK_BOUNDS,
) {
  const resolvePoint = (tx: number, tz: number) => {
    const first = clampToWalkZone(tx, tz, bounds);
    let x = first.x,
      z = first.z,
      blocked = first.clamped;
    if (obstacles) {
      const footY = walkGroundHeight(x, z, meshHeight, obstacles);
      const hit = obstacles.resolvePedestrian(x, z, footY, radius);
      x = hit.x;
      z = hit.z;
      if (hit.collided) blocked = true;
      const again = clampToWalkZone(x, z, bounds);
      x = again.x;
      z = again.z;
      if (again.clamped) blocked = true;
    }
    return { x, z, blocked };
  };

  // Sub-step larger displacements so fast frames never tunnel through thin walls or posts.
  const totalDist = Math.hypot(targetX - fromX, targetZ - fromZ);
  const steps = Math.max(1, Math.ceil(totalDist / 0.35));
  let curX = fromX,
    curZ = fromZ,
    blocked = false;

  for (let i = 1; i <= steps; i++) {
    const nextX = curX + (targetX - fromX) / steps;
    const nextZ = curZ + (targetZ - fromZ) / steps;
    const candidate = resolvePoint(nextX, nextZ);
    if (candidate.blocked) blocked = true;
    if (isDryWalkGround(candidate.x, candidate.z, meshHeight, tide, bounds)) {
      curX = candidate.x;
      curZ = candidate.z;
      continue;
    }
    // Slide along the shoreline embankment instead of stopping dead.
    blocked = true;
    const slideX = resolvePoint(nextX, curZ);
    const slideZ = resolvePoint(curX, nextZ);
    const okX = isDryWalkGround(slideX.x, slideX.z, meshHeight, tide, bounds);
    const okZ = isDryWalkGround(slideZ.x, slideZ.z, meshHeight, tide, bounds);
    if (okX && (!okZ || Math.abs(slideX.x - curX) >= Math.abs(slideZ.z - curZ))) {
      curX = slideX.x;
      curZ = slideX.z;
    } else if (okZ) {
      curX = slideZ.x;
      curZ = slideZ.z;
    }
  }

  const y = walkGroundHeight(curX, curZ, meshHeight, obstacles);
  return { x: curX, y, z: curZ, blocked };
}
