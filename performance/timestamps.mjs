// Inject into test pages before Three requests the device. Instrument a
// separate replay and read back once, never synchronously between frames.
export function installTimestamps() {
  if (!window.GPUAdapter) return;
  let device;
  const request = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (descriptor = {}) {
    if (this.features.has('timestamp-query')) {
      const features = new Set(descriptor.requiredFeatures);
      features.add('timestamp-query');
      descriptor = { ...descriptor, requiredFeatures: [...features] };
    }
    device = await request.call(this, descriptor);
    return device;
  };
  window.profilePasses = async () => {
    if (!device?.features.has('timestamp-query')) return null;
    const capacity = 2048;
    const queries = device.createQuerySet({ type: 'timestamp', count: capacity });
    const prototype = GPUCommandEncoder.prototype;
    const begin = prototype.beginRenderPass;
    let index = 0;
    prototype.beginRenderPass = function (pass) {
      if (index >= capacity || pass.timestampWrites) throw Error('Cannot instrument render pass');
      const timestampWrites = {
        querySet: queries, beginningOfPassWriteIndex: index++, endOfPassWriteIndex: index++,
      };
      return begin.call(this, { ...pass, timestampWrites });
    };
    window.passIndex = () => index;
    let frames;
    try {
      frames = await window.replay(40);
    } finally {
      prototype.beginRenderPass = begin;
      delete window.passIndex;
    }
    if (!index || frames.length !== 40) throw Error('Incomplete GPU timing replay');
    const size = index * 8;
    const output = device.createBuffer({ size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    const readback = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    encoder.resolveQuerySet(queries, 0, index, output, 0);
    encoder.copyBufferToBuffer(output, 0, readback, 0, size);
    device.queue.submit([encoder.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    const times = new BigUint64Array(readback.getMappedRange());
    const samples = frames.map(({ first, last, width, height }) => {
      const passes = [];
      for (let i = first; i < last; i += 2) passes.push(Number(times[i + 1] - times[i]) / 1e6);
      return { width, height, passes };
    });
    readback.unmap();
    readback.destroy();
    output.destroy();
    queries.destroy();
    return samples;
  };
}
