import {
  HalfFloatType,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  StorageTexture,
  type WebGPURenderer,
} from 'three/webgpu';
import { size, spans, spectrum } from './spectrum.ts';
declare const GPUBufferUsage: Readonly<Record<'STORAGE' | 'COPY_DST' | 'UNIFORM', number>>;

// Both wave bands fit in one vec4. Each group owns one entire row or column.
// Keep the seven butterfly stages in shared memory, with no intermediate textures.
export const fftShader = /* wgsl */ `
const N = ${size}u;
const tau = 6.28318530718;
const span = vec2f(${spans.join(', ')});
@group(0) @binding(0) var<storage, read> src: array<vec4f>;
@group(0) @binding(1) var<storage, read_write> dst: array<vec4f>;
@group(0) @binding(2) var<uniform> seconds: f32;
@group(0) @binding(3) var slopes: texture_storage_2d<rgba16float, write>;
var<workgroup> line: array<vec4f, N>;

fn rotatePair(x: vec4f, a: vec2f) -> vec4f {
  return x*cos(a).xxyy + x.yxwz*vec4f(-1,1,-1,1)*sin(a).xxyy;
}
fn transform(i: u32, x: vec4f) -> vec4f {
  line[reverseBits(i) >> ${32 - Math.log2(size)}u] = x;
  workgroupBarrier();
  for (var step = 1u; step < N; step *= 2u) {
    let a = i & ~step;
    let angle = tau*f32(i % (2u*step))/f32(2u*step);
    let sum = line[a] + rotatePair(line[a+step], vec2f(angle));
    workgroupBarrier();
    line[i] = sum;
    workgroupBarrier();
  }
  return line[i];
}
@compute @workgroup_size(${size})
fn rows(@builtin(global_invocation_id) id: vec3u) {
  let i = id.y*N+id.x;
  let f = vec2f((id.xy + N/2u) % N) - f32(N/2u);
  let omega = sqrt(9.81*tau*length(f)/span);
  dst[i] = transform(id.x, rotatePair(src[i], -seconds*omega));
}
@compute @workgroup_size(${size})
fn columns(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x*N+id.y;
  dst[i] = transform(id.x, src[i]);
}
fn height(x: u32, z: u32) -> vec2f {
  return src[(z%N)*N + x%N].xz;
}
@compute @workgroup_size(${size})
fn gradients(@builtin(global_invocation_id) id: vec3u) {
  let dx = height(id.x+1u,id.y)-height(id.x-1u,id.y);
  let dz = height(id.x,id.y+1u)-height(id.x,id.y-1u);
  let s=vec4f(dx,dz).xzyw*(0.5*f32(N)/span).xxyy;
  dst[id.y*N+id.x]=s;
  textureStore(slopes,id.xy,s);
}
// Reduce the slope field in the same command buffer. Each dispatch reads
// only the previous level and writes a disjoint buffer and mip view.
@compute @workgroup_size(8,8)
fn downsample(@builtin(global_invocation_id) id: vec3u) {
  let width=textureDimensions(slopes).x;
  if (id.x>=width || id.y>=width) { return; }
  let row=2u*width;
  let i=2u*(id.y*row+id.x);
  let s=.25*(src[i]+src[i+1u]+src[i+row]+src[i+row+1u]);
  dst[id.y*width+id.x]=s;
  textureStore(slopes,id.xy,s);
}`;

// One small bridge to the pinned Three backend. The compute pipelines and
// the water material must use the same device and the same mipmapped texture.
type NativeBackend = {
  device: GPUDevice;
  get(texture: StorageTexture): { texture: GPUTexture };
};
export async function computeWind(renderer: WebGPURenderer) {
  const backend = renderer.backend as unknown as NativeBackend;
  const { device } = backend;
  const module = device.createShaderModule({ label: 'Harbour wind', code: fftShader });
  const [rows, columns, gradients, downsample] = await Promise.all(
    ['rows', 'columns', 'gradients', 'downsample'].map((entryPoint) =>
      device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint } }),
    ),
  );
  const data = spectrum();
  const buffer = (size: number, usage: number) => device.createBuffer({ size, usage });
  const seed = buffer(data.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
  const scratch = buffer(data.byteLength, GPUBufferUsage.STORAGE);
  const field = buffer(data.byteLength, GPUBufferUsage.STORAGE);
  const clock = buffer(4, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
  device.queue.writeBuffer(seed, 0, data);
  const texture = new StorageTexture(size, size);
  texture.type = HalfFloatType;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  renderer.initTexture(texture);
  const view = backend.get(texture).texture.createView({ mipLevelCount: 1 });
  function bind(pipeline: GPUComputePipeline, entries: GPUBindGroupEntry[], x = 1, y = size) {
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
    return (pass: GPUComputePassEncoder) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(x, y);
    };
  }
  const entry = (binding: number, buffer: GPUBuffer) => ({ binding, resource: { buffer } });
  const row = bind(rows, [entry(0, seed), entry(1, scratch), entry(2, clock)]);
  const column = bind(columns, [entry(0, scratch), entry(1, field)]);
  const slope = bind(gradients, [entry(0, field), entry(1, scratch), { binding: 3, resource: view }]);
  const levels = Array.from({ length: Math.log2(size) }, (_, i) => {
    const mip = backend.get(texture).texture.createView({ baseMipLevel: i + 1, mipLevelCount: 1 });
    const groups = Math.ceil((size >> (i + 1)) / 8);
    return bind(
      downsample,
      [
        entry(0, i % 2 ? field : scratch),
        entry(1, i % 2 ? scratch : field),
        { binding: 3, resource: mip },
      ],
      groups,
      groups,
    );
  });
  let last = NaN;
  return {
    texture,
    update(seconds: number) {
      if (last === seconds) return;
      last = seconds;
      device.queue.writeBuffer(clock, 0, new Float32Array([seconds]));
      const commands = device.createCommandEncoder();
      const pass = commands.beginComputePass();
      row(pass);
      column(pass);
      slope(pass);
      for (const reduce of levels) reduce(pass);
      pass.end();
      device.queue.submit([commands.finish()]);
    },
    dispose() {
      for (const buffer of [seed, scratch, field, clock]) buffer.destroy();
      texture.dispose();
    },
  };
}
