import { Vector3, type DirectionalLight } from 'three';

// Use one cached depth map at each scale. A second cascade would also need
// another static depth copy and a second pass for moving objects.
export function fitSun(sun: DirectionalLight, direction: Vector3, extent: number, cloud: number) {
  const { shadow, target } = sun;
  const camera = shadow.camera;
  const texel = 2 * extent / shadow.mapSize.x;
  // Align the two axes of the light's image, including after a change in
  // ground elevation. Snapping world X/Z alone still shifts shadow edges.
  const right = new Vector3().crossVectors(camera.up, direction).normalize();
  const up = new Vector3().crossVectors(direction, right);
  for (const axis of [right, up]) {
    const distance = target.position.dot(axis);
    target.position.addScaledVector(axis, Math.round(distance / texel) * texel - distance);
  }
  Object.assign(camera, { left: -extent, right: extent, top: extent, bottom: -extent });
  camera.updateProjectionMatrix();
  // The blur grows in metres with the size of the view. Under a clear sky keep
  // it below a texel, or a bicycle wheel and the twigs of a tree wash out.
  shadow.radius = 0.7 + 0.8 * cloud;
  // Offset each surface by the reach of the filter. Otherwise the outer taps
  // of double-sided walls and hulls find the surface itself.
  const reach = shadow.radius * texel;
  shadow.normalBias = reach * 0.6;
  shadow.bias = -1.1 * reach / (camera.far - camera.near);
}
