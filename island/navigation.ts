import { MathUtils } from 'three';
import {
  adaptFovForAspect,
  FULFORD_STOPS,
  parseFulfordHash,
  WORLD_ORIGIN,
  type CameraView,
} from '../fulford/views.ts';
import type { ShoreStop } from '../waterfront/stops.ts';

export const east = WORLD_ORIGIN.easting - 463350;
export const south = 5411750 - WORLD_ORIGIN.northing;
export const maxRadius = 40000;

export function worldPose(view: CameraView) {
  const [x, y, z] = view.target;
  const [u, v, w] = view.position;
  return {
    x: east + x,
    y,
    z: south + z,
    angle: Math.atan2(u - x, w - z),
    tilt: Math.atan2(v - y, Math.hypot(u - x, w - z)),
    r: Math.hypot(u - x, v - y, w - z),
  };
}

export function lens(fov: number, aspect: number) {
  return Math.tan(MathUtils.degToRad(22)) / Math.tan(MathUtils.degToRad(adaptFovForAspect(fov, aspect) / 2));
}

export const fulford: ShoreStop[] = FULFORD_STOPS.map((view, i) => {
  const { r, x, y, z, angle, tilt } = worldPose(view);
  const name = i ? view.label : 'Fulford Harbour';
  const key = i ? 'fulford-' + view.id : 'fulford';
  return {
    name,
    label: name,
    key,
    hash: key,
    x,
    y,
    z,
    angle,
    tilt,
    min: r,
    width: r * 0.804,
    hit: i ? [x, y, z, 10, 6, 10] : undefined,
  };
});

// Convert old standalone links once. All subsequent links use the main map's coordinates.
export function legacyView(path: string, hash: string) {
  if (/^\/drive(?:\.html|\/)?$/.test(path)) return '#fulford';
  if (!/^\/fulford(?:\.html|\/)?$/.test(path)) return;
  const parsed = parseFulfordHash(hash);
  if (parsed.kind === 'custom') return parsed.camera;
  return '#' + fulford[FULFORD_STOPS.indexOf(parsed.stop)].hash;
}

export function islandView(aspect: number) {
  // Both harbours fit a tall screen, with the road running up the long axis.
  return { x: 1820, y: 0, z: 5140, r: Math.max(21800, Math.min(28500, 9250 / aspect)), angle: 0.345, tilt: 1.49 };
}

// The island view already clears the ridges. A low harbour-to-harbour
// crossing still needs the full climb and enough time to see the route.
export function travelDuration(span: number, startRadius: number, endRadius: number) {
  if (span > 1800) {
    if (Math.max(startRadius, endRadius) >= 4200) return 1450;
    return Math.min(3400, 1250 + span * 0.21);
  }
  return Math.hypot(span, endRadius - startRadius) < 100 ? 475 : 780;
}

export function nearFulford(eye: { x: number; z: number }, reach = 3200) {
  return Math.hypot(eye.x - east, eye.z - south) < reach;
}

export function crossingLift(distance: number, t: number) {
  if (distance < 1800 || t <= 0 || t >= 1) return 0;
  return Math.min(7800, distance * 0.76) * Math.sin(Math.PI * t);
}
