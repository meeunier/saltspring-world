import type { Obstacles } from './obstacles';
import * as T from 'three';

export const views = ['marina', 'harbour', 'fulford', 'island'] as const;

// A close-up must remain reachable after the visitor zooms out.
export function shoreZoomFloor(min: number, storefront: boolean) {
  return storefront ? min * 0.82 : Math.min(3.5, min);
}

export function overviewScale(aspect: number) {
  return Math.max(1, Math.min(1.86, 0.88 / aspect));
}

// From high altitude, a first tap on a place pill glides to a moderate aerial
// framing instead of opening a modal or snapping straight into tight detail.
export function pillApproach(
  eye: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  pose: { angle: number; tilt: number },
  aspect: number,
  minDistance = 0,
) {
  const scale = overviewScale(aspect);
  const threshold = Math.max(500 * Math.min(1.38, scale), minDistance);
  if (Math.hypot(eye.x - target.x, eye.y - target.y, eye.z - target.z) <= threshold) return;
  return {
    x: target.x,
    y: target.y,
    z: target.z,
    r: 210 * Math.min(1.35, scale),
    angle: pose.angle,
    tilt: T.MathUtils.clamp(pose.tilt, 0.52, 0.85),
  };
}

// Motor yacht's orbit targets a point 4 m above the tide. Use the same
// 2 m eye height for the opening view and the lower limit at any zoom.
export function motorYachtTilt(radius: number, tilt = -Math.PI / 2) {
  return T.MathUtils.clamp(tilt, -Math.asin(2 / radius), 1.49);
}

export function initialView(hash: string) {
  const name = hash.slice(1).toLowerCase();
  return views.find((view) => view === name) ?? 'harbour';
}

// Rise over the opposite frontage when backing away from a shop. Keep
// the original orbit available close up and when looking down from above.
export function streetTilt(tilt: number, distance: number, streetDistance: number) {
  // Compress the range towards overhead so dragging still responds at
  // every zoom level. Zooming back in restores the original street angle.
  const fraction = 1 - streetDistance / Math.max(streetDistance, distance);
  return tilt + fraction * (Math.PI / 2 - tilt) * 0.54;
}

// The caller sets the orbit centre first, including tide and boat movement.
export function placeCamera(
  camera: T.PerspectiveCamera,
  { angle, tilt, r }: { angle: number; tilt: number; r: number },
  meshHeight: (x: number, z: number) => number,
  tide: number,
  obstacles?: Obstacles,
  previous?: T.Vector3,
  street?: { min: number; angle: number; tilt: number },
  openWater = false,
  minHeight = 1.5,
) {
  const target = camera.position.clone();
  const axis = new T.Vector3(
    Math.sin(angle) * Math.cos(tilt),
    Math.sin(tilt),
    Math.cos(angle) * Math.cos(tilt),
  );
  const eye = camera.position.addScaledVector(axis, r);
  // Close to a shop, pull back towards its street view instead of
  // zooming into the underside of an awning. Release the constraint
  // gradually once the orbit is high enough to look down on the roof.
  if (street && obstacles && r * Math.cos(tilt) < street.min) {
    const roof = obstacles.height(eye.x, eye.z, tide, eye.y - 3);
    if (roof > eye.y - 3) {
      const distance = street.min * Math.cos(street.tilt);
      const dx = target.x + distance * Math.sin(street.angle) - eye.x;
      const dz = target.z + distance * Math.cos(street.angle) - eye.z;
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.3);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        if (obstacles.height(eye.x + t * dx, eye.z + t * dz, tide, eye.y) > eye.y) continue;
        const pull = t * (1 - T.MathUtils.smoothstep(eye.y, roof, roof + 3));
        eye.x += pull * dx;
        eye.z += pull * dz;
        break;
      }
    }
  }
  let settling = false;
  if (openWater && obstacles) {
    const requested = eye.y;
    obstacles.sightline(eye, target, tide);
    // Ease only the extra lift over intervening trees. Hard collision
    // limits below still apply immediately at the eye and along the sweep.
    if (previous && eye.y > requested && Math.abs(eye.y - previous.y) > 0.15) {
      eye.y = Math.max(requested, T.MathUtils.lerp(previous.y, eye.y, 0.3));
      settling = true;
    }
  }
  // Sample here, not at the selected shop. The camera can be on the
  // other side of a road or hillside, even during a transition.
  const floor = Math.max(meshHeight(eye.x, eye.z), tide);
  eye.y = Math.max(eye.y, floor + minHeight);
  const detour = obstacles?.clear(eye, previous, tide) ?? false;
  if (detour) eye.y = Math.max(eye.y, tide + 1.5, meshHeight(eye.x, eye.z) + 1.5);
  camera.lookAt(target);
  return detour || settling;
}

// Keep the eye on the street side of neighbouring walls. Fit the width
// of the shop and enough height for its sign, doorway and pavement.
export function storefrontZoom(distance: number, width: number, aspect: number, fov: number) {
  const height = 2 * distance * Math.tan(T.MathUtils.degToRad(fov / 2));
  return Math.min(1, height / 11.5, (height * aspect) / (width * 1.22));
}
