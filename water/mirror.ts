import { Matrix4, PerspectiveCamera, Plane, Vector3, Vector4, WebGPUCoordinateSystem } from 'three';

// Reflect both the eye and its viewing direction about the current tide plane.
// The reflected camera's near clip plane rejects underwater terrain and hulls.
export function reflectedCamera(
  source: PerspectiveCamera,
  level: number,
  camera: PerspectiveCamera,
  projection: Matrix4,
) {
  camera.copy(source);
  camera.coordinateSystem = WebGPUCoordinateSystem;
  camera.updateProjectionMatrix();
  camera.position.y = 2 * level - source.position.y;
  const target = source.getWorldDirection(new Vector3());
  target.y *= -1;
  camera.up.set(0, 1, 0).applyQuaternion(source.quaternion);
  camera.up.y *= -1;
  camera.lookAt(target.add(camera.position));
  camera.updateMatrixWorld();
  const plane = new Plane(new Vector3(0, 1, 0), -level).applyMatrix4(camera.matrixWorldInverse);
  const { x, y, z } = plane.normal;
  const clip = new Vector4(x, y, z, plane.constant);
  // Oblique projection in WebGPU's [0,1] depth range. Keep the opposite
  // far corner on the far plane when replacing the depth row.
  const far = new Vector4(Math.sign(x), Math.sign(y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
  clip.multiplyScalar(1 / clip.dot(far));
  const e = camera.projectionMatrix.elements;
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z;
  e[14] = clip.w;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}

export function reflectionCache() {
  const pose = new Matrix4(),
    lens = new Matrix4();
  let at = -Infinity,
    previous = NaN,
    tide = NaN;
  return (camera: PerspectiveCamera, seconds: number, level: number, force: boolean) => {
    const moved = !pose.equals(camera.matrixWorld) || !lens.equals(camera.projectionMatrix);
    const paused = seconds === previous;
    previous = seconds;
    if (
      !force &&
      level === tide &&
      seconds >= at &&
      seconds - at < (moved ? 0.075 : 0.22) &&
      !(paused && moved)
    )
      return false;
    at = seconds;
    tide = level;
    pose.copy(camera.matrixWorld);
    lens.copy(camera.projectionMatrix);
    return true;
  };
}
