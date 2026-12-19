// Start and stay on WebGL. Switching to WebGPU mid-visit compiles a second
// set of shaders as new scenery enters view. Keep it available for comparisons.
export function mapRenderer(device: Pick<Navigator, 'gpu'>, params: URLSearchParams) {
  const forceGPU = params.has('webgpu') || params.get('water') === 'webgpu';
  const forceGL = params.has('webgl') || params.get('water') === 'webgl';
  const preferGPU = forceGPU && !forceGL && !!device.gpu;
  return { preferGPU, spectralWater: preferGPU };
}
