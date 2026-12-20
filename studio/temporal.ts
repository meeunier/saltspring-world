import * as T from 'three/webgpu';
import code from './temporal.wgsl?raw';

declare const GPUBufferUsage: Readonly<Record<'UNIFORM' | 'COPY_DST', number>>;
declare const GPUTextureUsage: Readonly<Record<'TEXTURE_BINDING' | 'RENDER_ATTACHMENT', number>>;

// The main pass writes display colour through DirectRenderPipeline. Resolve
// in that same colour space and write the next history in the same GPU pass.
type NativeBackend = {
  device: GPUDevice;
  context: GPUCanvasContext;
  get(texture: T.Texture): { texture: GPUTexture };
};

export async function temporal(gpu: T.WebGPURenderer, display: T.DirectRenderPipeline, scale: number) {
  const backend = gpu.backend as unknown as NativeBackend;
  const { device, context } = backend;
  const options = new URLSearchParams(location.search);
  const multisample = options.has('msaa');
  const follow = options.has('hull');
  const module = device.createShaderModule({
    label: 'Temporal reconstruction',
    code: multisample ? code.replace('texture_depth_2d', 'texture_depth_multisampled_2d') : code,
  });
  const pipeline = await device.createRenderPipelineAsync({
    label: 'Temporal reconstruction',
    layout: 'auto',
    vertex: { module, entryPoint: 'triangle' },
    fragment: {
      module,
      entryPoint: 'resolve',
      targets: [{ format: context.getConfiguration()!.format }, { format: 'rgba8unorm' }],
    },
  });
  const params = new Float32Array(56);
  const buffer = device.createBuffer({
    size: params.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  const target = new T.RenderTarget(1, 1, {
    samples: multisample ? 4 : 0,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const previous = new T.Matrix4(),
    current = new T.Matrix4(),
    transform = new T.Matrix4(),
    previousHull = new T.Matrix4(),
    hull = new T.Matrix4();
  let tracking = false;
  let width = 0,
    height = 0,
    frame = 0,
    last = -Infinity;
  let history: GPUTexture[] = [];
  let groups: GPUBindGroup[] = [];
  function resize(w: number, h: number) {
    width = w;
    height = h;
    target.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    for (const texture of history) texture.destroy();
    history = [0, 1].map(() =>
      device.createTexture({
        label: 'Previous harbour frame',
        size: [w, h],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
      }),
    );
    groups = [];
    frame = 0;
    gpu.domElement.dataset.temporal = target.width + 'x' + target.height;
  }
  function draw(scene: T.Scene, camera: T.PerspectiveCamera, launch?: T.Object3D) {
    const canvas = gpu.domElement;
    if (canvas.width !== width || canvas.height !== height) resize(canvas.width, canvas.height);
    const now = performance.now();
    if (now - last > 250) frame = 0;
    last = now;
    // Four different input samples per source texel. Keep the unjittered
    // projection for reprojection, and leave the tour and mirror cameras alone.
    camera.coordinateSystem = T.WebGPUCoordinateSystem;
    camera.updateProjectionMatrix();
    current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    transform.copy(current).invert().premultiply(previous).toArray(params);
    previous.copy(current);
    // Invert the unjittered projection of the moving launch so a visible
    // point on it follows the previous pose, including pitch and roll.
    if (follow && launch) {
      launch.updateWorldMatrix(true, false);
      hull.multiplyMatrices(current, launch.matrixWorld);
      transform.copy(hull).invert().toArray(params, 24);
      previousHull.toArray(params, 40);
      previousHull.copy(hull);
    }
    if (tracking !== (follow && !!launch)) frame = 0;
    tracking = follow && !!launch;
    params[23] = Number(tracking && frame > 0);
    const x = frame & 1 ? 0.25 : -0.25;
    const y = (frame ^ (frame >> 1)) & 1 ? -0.25 : 0.25;
    const e = camera.projectionMatrix.elements;
    params.set([1 / width, 1 / height, x, y, e[10], e[14], Number(frame > 0)], 16);
    e[8] += (2 * x) / target.width;
    e[9] -= (2 * y) / target.height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const output = gpu.getOutputRenderTarget();
    gpu.setOutputRenderTarget(target);
    gpu.setRenderTarget(target);
    try {
      display.render(scene, camera);
    } finally {
      gpu.setRenderTarget(null);
      gpu.setOutputRenderTarget(output);
      camera.updateProjectionMatrix();
    }
    const index = frame++ % 2;
    groups[index] ??= device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: backend.get(target.texture).texture.createView() },
        { binding: 2, resource: backend.get(target.depthTexture!).texture.createView() },
        { binding: 3, resource: history[1 - index].createView() },
        { binding: 4, resource: sampler },
      ],
    });
    device.queue.writeBuffer(buffer, 0, params);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      label: 'Temporal reconstruction',
      colorAttachments: [context.getCurrentTexture(), history[index]].map((texture) => ({
        view: texture.createView(),
        loadOp: 'clear',
        storeOp: 'store',
        clearValue: [0, 0, 0, 1],
      })),
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, groups[index]);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
  }
  return {
    draw,
    reset() {
      frame = 0;
    },
    dispose() {
      for (const texture of history) texture.destroy();
      buffer.destroy();
      target.dispose();
    },
  };
}
