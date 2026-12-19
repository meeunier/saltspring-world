// Run from a local Vite page. Only this diagnostic reads the GPU back.
import { DataUtils, WebGLRenderer } from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { computeWind } from '../water/compute.ts';
import { size, supportsHalfFloatRenderTarget, windWaves } from '../water/spectrum.ts';

export async function checkWind() {
  const gpu = new WebGPURenderer();
  const gl = new WebGLRenderer();
  let native;
  try {
    await gpu.init();
    if (!gpu.backend.isWebGPUBackend || !supportsHalfFloatRenderTarget(gl))
      throw Error('This comparison requires WebGPU and half-float WebGL render targets.');
    native = await computeWind(gpu);
    const reference = windWaves(gl);
    const expected = new Uint16Array(size * size * 4);
    const samples = [];
    for (const seconds of [0, 6, 35, 91]) {
      native.update(seconds);
      reference.update(seconds);
      gl.readRenderTargetPixels(reference.texture.renderTarget, 0, 0, size, size, expected);
      const actual = await gpu.backend.copyTextureToBuffer(native.texture, 0, 0, size, size, 0);
      let squaredError = 0, energy = 0;
      for (let i = 0; i < expected.length; i++) {
        const value = DataUtils.fromHalfFloat(expected[i]);
        energy += value ** 2;
        squaredError += (DataUtils.fromHalfFloat(actual[i]) - value) ** 2;
      }
      const relativeRMS = Math.sqrt(squaredError / energy);
      if (!Number.isFinite(relativeRMS)) throw Error('Invalid wave readback');
      samples.push({ seconds, relativeRMS });
    }
    return samples;
  } finally {
    native?.dispose();
    gpu.dispose();
    gl.dispose();
    gl.forceContextLoss();
  }
}
