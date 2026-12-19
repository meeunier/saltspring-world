import * as T from 'three';

const { smoothstep } = T.MathUtils;
export const otterView = { x: 45, z: 51.1, y: 0.91, r: 1.61, angle: 0.62, tilt: 0.21 };
export const groupView = { ...otterView, angle: 0.13, tilt: 0.62, r: 4 };

// Project each otter onto the horizontal and vertical axes of the camera.
// Allow for its nose and tail, and include depth along the viewing axis.
export function groupFrame(positions: T.Vector3[], angle: number, tilt: number, aspect: number, fov: number) {
  const centre = new T.Vector3();
  for (const p of positions) centre.add(p);
  centre.divideScalar(positions.length);
  centre.y = Math.max(0.04, centre.y + 0.17);
  // Look down over the cabin roof alongside the long dock.
  const aboveDock =
    (1 - smoothstep(centre.z, 52, 56)) * (1 - smoothstep(centre.x, 54, 62)) * smoothstep(centre.x, 29, 36);
  const spread = Math.max(...positions.map((p) => Math.abs(p.x - centre.x)));
  const pitch = Math.min(
    1.51,
    tilt + 0.66 * aboveDock * smoothstep(spread / Math.min(1, aspect / 1.52), 1.2, 2.55),
  );
  const s = Math.sin(angle),
    c = Math.cos(angle),
    up = Math.sin(pitch),
    across = Math.cos(pitch);
  const height = Math.tan(T.MathUtils.degToRad(fov * 0.5)) / Math.min(1, aspect * 0.91);
  const width = aspect * height;
  let radius = 0;
  for (const p of positions) {
    const x = p.x - centre.x,
      z = p.z - centre.z,
      y = p.y + 0.17 - centre.y;
    const along = x * s + z * c;
    const horizontal = (Math.abs(x * c - z * s) + 0.8) / (0.86 * width);
    const vertical = (Math.abs(y * across - along * up) + 0.65) / (0.72 * height);
    radius = Math.max(radius, along * across + y * up + Math.max(horizontal, vertical));
  }
  return { centre, radius, pitch };
}
