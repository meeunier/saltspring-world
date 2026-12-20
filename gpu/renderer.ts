import { nearFulford } from '../island/navigation';
import { illumination, islandLight } from '../lighting/sky';
import type { loadIsland } from '../island/land';
import type { Frame } from '../scene';
import { PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { WebGPURenderer, DirectRenderPipeline } from 'three/webgpu';
import { portIsland } from '../studio/port';

// A canvas cannot switch context types. Keep the tour canvas for input and
// fallback. The island and harbour share a single WebGPU device and canvas.
export async function worldRenderer(
  island: Awaited<ReturnType<typeof loadIsland>>,
  canvas: HTMLCanvasElement,
  invalidate: () => void,
  scene: Scene,
  renderer: WebGLRenderer,
) {
  const gpu = new WebGPURenderer({ antialias: true, alpha: false });
  await gpu.init();
  if (!('isWebGPUBackend' in gpu.backend && gpu.backend.isWebGPUBackend)) {
    gpu.dispose();
    return;
  }
  // Write display colour in the main material pass. Keep linear half-float
  // render targets for reflections and simulations.
  const display = new DirectRenderPipeline(gpu);
  const layer = gpu.domElement;
  layer.dataset.webgpu = '';
  layer.hidden = true;
  layer.style.pointerEvents = 'none';
  layer.setAttribute('aria-hidden', 'true');
  const original = island.relief;
  const relief = original.clone();
  relief.geometry = original.geometry.clone();
  portIsland({ grain: island.grain, relief });
  const wide = island.wide.clone(false);
  const camera = new PerspectiveCamera();
  // Share the tour's tide, palette and route opacity. Keep camera projection
  // and vertex buffers independent of each backend's conventions.
  const sun = island.sun.clone(),
    sky = island.sky.clone(),
    sea = island.sea.clone();
  const light = illumination(invalidate);
  islandLight(relief, sea, island.grain, light);
  const route = island.wideRoute.clone();
  wide.add(relief, route, sea, sun, sky);
  let water: Awaited<ReturnType<typeof import('../water/webgpu').waterRenderer>>;
  let available = true;
  function fail(error: unknown) {
    if (!available) return;
    available = false;
    layer.remove();
    console.warn('Using WebGL for the map', error);
    invalidate();
    light.dispose();
    display.dispose();
    water?.dispose();
    gpu.dispose();
  }
  gpu.onDeviceLost = fail;
  gpu.onError = fail;
  try {
    const { waterRenderer } = await import('../water/webgpu');
    water = await waterRenderer(scene, renderer, gpu, relief.material, light, display);
  } catch (error) {
    fail(error);
  }
  if (!available) return;
  canvas.after(layer);
  let firstDraw = true;
  function render(draw: () => void) {
    if (!available) return false;
    try {
      if (layer.width !== canvas.width || layer.height !== canvas.height)
        gpu.setSize(canvas.width, canvas.height, false);
      draw();
      if (available && layer.hidden) {
        layer.hidden = false;
        if (firstDraw) performance.mark('world-webgpu');
        firstDraw = false;
      }
      return available;
    } catch (error) {
      fail(error);
      return false;
    }
  }
  // Compile one pass at a time. Three uses different pipelines for the
  // multisampled display and single-sample reflection. Keep both independent
  // of the camera flight and leave WebGL available throughout compilation.
  let preparing = false;
  const passes = ['view', 'mirror', 'shadow'] as const;
  const progress = { fulford: 0, ganges: 0 };
  function pending(southern: boolean) {
    return available && !!water && (preparing || progress[southern ? 'fulford' : 'ganges'] < passes.length);
  }
  function drawWater(source: PerspectiveCamera, frame: Frame) {
    const southern = nearFulford(source.position);
    if (!available || !water) return false;
    if (pending(southern)) {
      layer.hidden = true;
      if (!preparing && !frame.moving) {
        preparing = true;
        try {
          const harbour = southern ? 'fulford' : 'ganges';
          const pass = passes[progress[harbour]];
          Promise.resolve(water.draw(source, frame, pass)).then(() => {
            progress[harbour]++;
            preparing = false;
            invalidate();
          }, fail);
        } catch (error) {
          fail(error);
        }
      }
      return false;
    }
    return render(() => water!.draw(source, frame));
  }
  function drawIsland(source: PerspectiveCamera, phase: number) {
    if (preparing) {
      layer.hidden = true;
      return false;
    }
    return render(() => {
      water?.reset?.();
      light.update(0, phase, island.sea.position.y);
      sun.color.copy(island.sun.color);
      sun.position.copy(island.sun.position);
      sun.intensity = island.sun.intensity;
      sky.color.copy(island.sky.color);
      sky.intensity = island.sky.intensity;
      sea.position.copy(island.sea.position);
      // Pin projection and picking still use the original tour camera.
      source.updateMatrixWorld();
      camera.copy(source);
      display.render(wide, camera);
    });
  }
  return {
    layer,
    offscreen(draw: (gpu: WebGPURenderer) => void) {
      if (preparing || !available || !water) return false;
      try {
        draw(gpu);
        return available;
      } catch (error) {
        fail(error);
        return false;
      }
    },
    drawIsland,
    pending,
    get preparing() {
      return preparing && available;
    },
    drawWater: water ? drawWater : undefined,
    detail() {
      if (!water && !layer.hidden) layer.hidden = true;
    },
  };
}
