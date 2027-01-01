// Start and stay on WebGL. Switching to WebGPU mid-visit compiles a second
// set of shaders as new scenery enters view. Keep it available for comparisons.
// Phones keep the plain water until the waves have been timed on them.
// Compare the two anywhere with ?water=spectral and ?water=plain.
export function mapRenderer(device: Pick<Navigator, 'gpu'>, params: URLSearchParams, phone = false) {
  const forceGPU = params.has('webgpu') || params.get('water') === 'webgpu';
  const forceGL = params.has('webgl') || params.get('water') === 'webgl';
  const preferGPU = forceGPU && !forceGL && !!device.gpu;
  const water = params.get('water');
  return { preferGPU, spectralWater: preferGPU || water === 'spectral' || (!phone && water !== 'plain') };
}
