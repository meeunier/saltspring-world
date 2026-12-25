import * as T from 'three';
import type { Frame } from '../scene';

type View = { x: number; y: number; z: number; r: number; angle: number; tilt: number };
type World = {
  scene: T.Scene;
  tide: (level: number, seconds: number, phase: number) => unknown;
  updateCamera: (camera: T.PerspectiveCamera) => void;
  draw: (camera: T.PerspectiveCamera, frame: Frame) => void;
};

// Follow the daylight grade of lighting/film.ts at the strength it has from the air.
function develop(light: Uint16Array) {
  const pixels = new Uint8Array(light.length), c = [0, 0, 0];
  const step = (a: number, b: number, v: number) => T.MathUtils.smoothstep(v, a, b);
  for (let i = 0; i < light.length; i += 4) {
    const plain = [0, 1, 2].map(k => T.DataUtils.fromHalfFloat(light[i + k]));
    for (let k = 0; k < 3; k++) c[k] = plain[k] * 1.17;
    const luma = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    for (let k = 0; k < 3; k++) c[k] = luma + (c[k] - luma) * 0.96;
    const [r, g, b] = c, most = Math.max(0.02, g);
    const lime = T.MathUtils.clamp((Math.min(r, g) - b) / most, 0, 1) * step(-0.02, 0.22, (g - r * 0.86) / most);
    for (let k = 0; k < 3; k++) {
      let v = c[k] + ((luma + (c[k] * (k === 1 ? 0.93 : 1) - luma) * 0.72) - c[k]) * lime;
      v = Math.pow(Math.max(v, 0) / 0.18, 1.07) * 0.18;
      v = Math.min(v, 0.55) + 0.45 * (1 - Math.exp(-Math.max(v - 0.55, 0) / 0.45));
      v = plain[k] + (v - plain[k]) * 0.7;
      pixels[i + k] = Math.round(255 * T.MathUtils.clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1));
    }
    pixels[i + 3] = Math.round(255 * T.MathUtils.clamp(T.DataUtils.fromHalfFloat(light[i + 3]), 0, 1));
  }
  return pixels;
}

// Development only. overview/photograph.mjs photographs the finished scene for the
// opening view and the high map, so both match the village they stand in for.
export function captureTools(renderer: T.WebGLRenderer, world: () => World, level: number) {
  const canvas = renderer.domElement;
  const settle = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  const png = () => canvas.toDataURL('image/png');
  const frame = (radius: number): Frame => ({ moving: false, seconds: 0, level, phase: 0, radius });

  async function photo(view: View, width: number, height: number, fov: number) {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    const camera = new T.PerspectiveCamera(fov, width / height, Math.max(0.24, (view.r - 700) * 0.012), 130000);
    const target = new T.Vector3(view.x, view.y + level, view.z);
    camera.position.set(
      target.x + view.r * Math.sin(view.angle) * Math.cos(view.tilt),
      target.y + view.r * Math.sin(view.tilt),
      target.z + view.r * Math.cos(view.angle) * Math.cos(view.tilt),
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const { tide, updateCamera, draw } = world();
    for (let i = 0; i < 14; i++) {
      tide(level, 0, 0);
      updateCamera(camera);
      draw(camera, frame(view.r));
      await settle(60);
    }
    draw(camera, frame(view.r));
    const matrix = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
    return { image: png(), matrix: matrix.elements, eye: camera.position.toArray() };
  }

  // Look straight down without haze. Leave the water transparent.
  async function plan(x: number, z: number, span: number, size: number) {
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    const eye = new T.PerspectiveCamera(44, 1, 1, 130000);
    eye.position.set(x, 1600, z);
    eye.up.set(0, 0, -1);
    eye.lookAt(x, 0, z);
    eye.updateMatrixWorld();
    const { scene, tide, updateCamera, draw } = world();
    for (let i = 0; i < 14; i++) {
      tide(level, 0, 0);
      updateCamera(eye);
      draw(eye, frame(1600));
      await settle(60);
    }
    const half = span / 2;
    const camera = new T.OrthographicCamera(-half, half, half, -half, 1, 3000);
    camera.position.copy(eye.position);
    camera.quaternion.copy(eye.quaternion);
    camera.updateMatrixWorld();
    const hidden = scene.children.filter(o => o.visible && (o.userData.tideAnchored && o instanceof T.Mesh ||
      o instanceof T.Points || (o as T.Mesh).geometry instanceof T.SphereGeometry));
    for (const o of hidden) o.visible = false;
    const water = new T.Mesh(new T.PlaneGeometry(40000, 40000), new T.ShaderMaterial({
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = level;
    scene.add(water);
    const sun = scene.getObjectByProperty('isDirectionalLight', true) as T.DirectionalLight;
    const lens = sun.shadow.camera, previous = [lens.left, lens.right, lens.top, lens.bottom];
    const reach = Math.min(half * 1.45, 2200), spot = sun.target.position.clone(), from = sun.position.clone();
    Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach, far: 6000 });
    lens.updateProjectionMatrix();
    sun.target.position.set(x, 0, z);
    sun.position.copy(from).sub(spot).multiplyScalar(2.5).add(sun.target.position);
    renderer.shadowMap.needsUpdate = true;
    const { density } = scene.fog as T.FogExp2;
    (scene.fog as T.FogExp2).density = 0;
    const alpha = renderer.getClearAlpha();
    const target = new T.WebGLRenderTarget(size, size, { samples: 4, type: T.HalfFloatType });
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const light = new Uint16Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, light);
    const pixels = develop(light);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha);
    target.dispose();
    (scene.fog as T.FogExp2).density = density;
    Object.assign(lens, { left: previous[0], right: previous[1], top: previous[2], bottom: previous[3], far: 1800 });
    lens.updateProjectionMatrix();
    sun.target.position.copy(spot);
    sun.position.copy(from);
    renderer.shadowMap.needsUpdate = true;
    water.removeFromParent();
    for (const o of hidden) o.visible = true;
    let text = '';
    for (let i = 0; i < pixels.length; i += 32768) text += String.fromCharCode(...pixels.subarray(i, i + 32768));
    return btoa(text);
  }
  async function warm(ms: number) {
    const { draw } = world(), camera = new T.PerspectiveCamera(44, 1.6, 1, 130000);
    camera.position.set(283, 629, 1126);
    camera.lookAt(87, 0, 388);
    for (const end = performance.now() + ms; performance.now() < end;) {
      world().updateCamera(camera);
      draw(camera, frame(990));
      await settle(100);
    }
  }
  return { photo, plan, warm };
}
