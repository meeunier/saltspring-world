import * as T from 'three';
import type { Kit } from './parts.ts';

export function findSea(scene: T.Object3D) {
  let sea: T.Mesh | undefined;
  scene.traverse((o) => { if (o.userData.pickSurface === 'water') sea = o as T.Mesh; });
  return sea;
}

// Photograph the harbour or street around the rider, one side a frame, for the
// paint, glass and chrome to reflect. Until the first is ready, and in WebGPU,
// they keep the drawn sky from parts.ts.
export function createSurroundings(root: T.Group, kit: Kit, eye: T.Camera) {
  let target: T.WebGLCubeRenderTarget | undefined, cube: T.CubeCamera;
  const slow = matchMedia('(pointer: coarse)').matches;
  const water = new T.MeshBasicMaterial({ color: '#17414b' }), dark = new T.Color('#050b12'), light = new T.Color('#17414b');
  const probe = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)),
    new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  probe.frustumCulled = false;
  // Before anything that uses the reflections.
  probe.renderOrder = -1000;
  let sea: T.Mesh | undefined;
  let native = false, side = 6, taken = -Infinity, lit = -1, phase = 0, busy = false;
  const now = new T.Vector3(), from = new T.Vector3(Infinity, 0, 0), at = new T.Vector3();
  probe.onBeforeRender = (renderer, scene, camera) => {
    if (busy || native) return;
    // WebGPU cannot read a texture that WebGL drew. It also has cameras of its own.
    if (!('isWebGLRenderer' in renderer)) { native = true; kit.reflect(); return; }
    if (camera !== eye || side > 5) return;
    if (!target) {
      const fine = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
      target = new T.WebGLCubeRenderTarget(160, { type: fine ? T.HalfFloatType : T.UnsignedByteType });
      cube = new T.CubeCamera(0.4, 9000, target);
    }
    if (!side) {
      cube.coordinateSystem = renderer.coordinateSystem;
      cube.updateCoordinateSystem();
      cube.position.copy(at);
      cube.updateMatrixWorld(true);
    }
    sea ??= findSea(scene);
    const held = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const shadows = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled, before = sea?.onBeforeRender, paint = sea?.material;
    busy = true;
    renderer.xr.enabled = renderer.shadowMap.autoUpdate = root.visible = false;
    if (sea) { water.color.copy(light).lerp(dark, Math.min(1, phase / 2)); sea.material = water; sea.onBeforeRender = () => {}; }
    try {
      renderer.setRenderTarget(target, side);
      renderer.state.buffers.depth.setMask(true);
      renderer.state.buffers.color.setMask(true);
      renderer.clear();
      renderer.render(scene, cube.children[side] as T.PerspectiveCamera);
    } finally {
      if (sea) { sea.material = paint!; sea.onBeforeRender = before!; }
      renderer.setRenderTarget(held, face, level);
      renderer.shadowMap.autoUpdate = shadows;
      renderer.xr.enabled = xr;
      root.visible = true;
      busy = false;
    }
    if (++side === 6) { target.texture.needsPMREMUpdate = true; kit.reflect(target.texture); }
  };
  return {
    probe,
    // A new ride starts elsewhere, and its clock starts again.
    reset() { taken = -Infinity; from.set(Infinity, 0, 0); side = 6; },
    update(x: number, y: number, z: number, speed: number, light: number, seconds: number) {
      now.set(x, y, z);
      phase = light;
      if (side < 6) return;
      const moved = now.distanceTo(from), turned = Math.abs(light - lit) > 0.12;
      // A phone takes a new one only at an easy pace.
      if (!turned && (moved < 14 || seconds - taken < 2.5 || (slow && moved < 200 && Math.abs(speed) > 4))) return;
      side = 0;
      taken = seconds;
      lit = light;
      from.copy(now);
      at.copy(now);
    },
  };
}
