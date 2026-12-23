import * as T from 'three';

// Redraw the still part of the map this often while something moves through it,
// so moored boats and trees that change model keep up.
const refresh = 400;

// A rider, a walker or a passing car used to redraw the shadow of every tree and
// building each frame. Keep a copy of the shadow map without them. Then put it
// back and draw only what moved. Depth test order does not matter, so the map is
// the same. Call the result when only one of the movers has changed.
export function movingShadows(renderer: T.WebGLRenderer, scene: T.Scene, movers: () => T.Object3D[]) {
  const sun = scene.getObjectByProperty('isDirectionalLight', true) as T.DirectionalLight;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const nowhere = new T.Layers();
  nowhere.disableAll();
  let copy: WebGLFramebuffer | undefined, size = 0;
  let kept = false, keptAt = 0, moved = false;

  function transfer(save: boolean) {
    const { state } = renderer, { map } = sun.shadow;
    const live = (renderer.properties.get(map!) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
    if (!copy || size !== map!.width) {
      copy ??= gl.createFramebuffer()!;
      size = map!.width;
      const depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      state.bindFramebuffer(gl.FRAMEBUFFER, copy);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, save ? live : copy);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, save ? copy : live);
    gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    state.bindFramebuffer(gl.FRAMEBUFFER, live);
  }

  function install() {
    const { shadowMap } = renderer, draw = shadowMap.render;
    copy = undefined;
    kept = false;
    shadowMap.render = (lights, view, camera) => {
      if (view !== scene || !lights.length || !shadowMap.enabled) return draw.call(shadowMap, lights, view, camera);
      if (!shadowMap.needsUpdate && !moved) return;
      const now = performance.now();
      const full = shadowMap.needsUpdate || !kept || now - keptAt > refresh;
      const moving = movers().filter((o) => o.visible && o.parent?.visible);
      moved = false;
      if (full) {
        for (const o of moving) o.visible = false;
        shadowMap.needsUpdate = true;
        draw.call(shadowMap, lights, scene, camera);
        for (const o of moving) o.visible = true;
        kept = false;
        if (!moving.length) return;
      }
      // The map is cleared just before it is drawn. Start from the copy instead.
      const { clear } = renderer;
      renderer.clear = () => {
        transfer(full);
        if (full) keptAt = now;
        kept = true;
      };
      try {
        shadowMap.needsUpdate = true;
        const only = { visible: true, layers: nowhere, children: moving };
        draw.call(shadowMap, lights, only as unknown as T.Scene, camera);
      } finally {
        renderer.clear = clear;
      }
    };
  }
  install();
  // Three replaces its shadow map along with the context.
  renderer.domElement.addEventListener('webglcontextrestored', install);
  return () => { moved = true; };
}
