import * as T from 'three';
import type { Point } from './model';

// Local metres from the dispensers. +x runs towards A dock, +z faces the water.
export const yaw = Math.PI / 2 + 0.125;
export function fuelPoint(x: number, z: number): Point {
  return [-6.05 + Math.cos(yaw) * x + Math.sin(yaw) * z, 259 - Math.sin(yaw) * x + Math.cos(yaw) * z];
}
export const fuelViews = ['Fuel Dock', 'Fuel pumps', 'Pay station'] as const;
export type FuelView = (typeof fuelViews)[number];

export const dockName = 'Ganges Marina fuel dock';
// Test in the floating dock's frame so the tappable areas move with the tide.
const targets = [
  {
    view: fuelViews[1],
    bounds: new T.Box3(new T.Vector3(-1.63, 0.7, -0.51), new T.Vector3(1.63, 2.47, 0.51)),
  },
  { view: fuelViews[2], bounds: new T.Box3(new T.Vector3(-0.5, 0.7, -9.1), new T.Vector3(10, 3.82, -3.03)) },
];
export function fuelTarget(scene: T.Scene, camera: T.Camera, event: PointerEvent) {
  const group = scene.getObjectByName(dockName);
  if (!group) return;
  const raycaster = new T.Raycaster();
  raycaster.setFromCamera(
    new T.Vector2((2 * event.clientX) / innerWidth - 1, 1 - (2 * event.clientY) / innerHeight),
    camera,
  );
  const ray = raycaster.ray.applyMatrix4(group.matrixWorld.clone().invert());
  let closest = Infinity,
    hit: FuelView | undefined;
  for (const { bounds, view } of targets) {
    const point = ray.intersectBox(bounds, new T.Vector3());
    if (!point) continue;
    const distance = point.distanceToSquared(ray.origin);
    if (distance < closest) {
      closest = distance;
      hit = view;
    }
  }
  return hit;
}

export function fuelPose(view: FuelView, aspect: number) {
  const narrow = aspect < 1;
  const clearance = T.MathUtils.clamp(495 / innerHeight, 1, 1.63);
  function frame(u: number, v: number, y: number, width: number, min: number, angle: number, tilt: number) {
    const [x, z] = fuelPoint(u, v);
    return { x, z, y, r: Math.max(min * clearance, width / (0.808 * aspect)), angle: yaw + angle, tilt };
  }
  if (view === 'Fuel pumps') return frame(0, 0.15, 1.78, 4.6, 5.12, -0.2, 0.178);
  if (view === 'Pay station') return frame(4.08, -3.85, 2.32, 5.93, 5.84, 0.134, 0.117);
  return frame(1.45, -1.9, 1.81, narrow ? 15.6 : 22.5, 18.2, narrow ? -0.48 : -0.29, narrow ? 0.36 : 0.26);
}
