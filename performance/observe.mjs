// Runs only in the test page. Count callbacks that actually issue work on
// the requested backend, excluding unrelated browser animation callbacks.
export function observe(backend) {
  let draws = 0;
  const gpu = backend === 'webgpu';
  const prototype = gpu ? GPURenderPassEncoder.prototype : WebGL2RenderingContext.prototype;
  for (const name of gpu ? ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect'] :
    ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const original = prototype[name];
    prototype[name] = function (...args) {
      draws++;
      return original.apply(this, args);
    };
  }
  const raf = requestAnimationFrame.bind(window);
  const rows = [];
  window.requestAnimationFrame = callback => raf(time => {
    const before = draws;
    const first = window.passIndex?.();
    const start = performance.now();
    callback(time);
    const cpu = performance.now() - start;
    if (draws === before) return;
    const layer = document.querySelector('#experience canvas[data-webgpu]:not([hidden])');
    const canvas = layer || document.querySelector('#experience canvas');
    if (Boolean(layer) === gpu && canvas)
      rows.push({ start, cpu, first, last: window.passIndex?.(), draws: draws - before, width: canvas.width, height: canvas.height });
  });
  window.replay = async count => {
    const input = document.querySelector('#experience canvas:not([data-webgpu])');
    // Small pixel deltas otherwise trigger trackpad panning on newer builds.
    // Change only this test page, without persisting a browser preference.
    const scroll = document.querySelector('#scroll-action');
    if (scroll) {
      scroll.value = 'zoom';
      if (scroll.value !== 'zoom') throw Error('Missing wheel zoom option');
    }
    rows.length = 0;
    for (let i = 0; i < count; i++) {
      const k = count < 40 ? (i * 10) % 40 : i % 40;
      const options = { bubbles: true, cancelable: true };
      const event = k < 20 ?
        new KeyboardEvent('keydown', { ...options, key: k < 10 ? 'ArrowLeft' : 'ArrowRight' }) :
        new WheelEvent('wheel', { ...options, deltaY: k < 30 ? -18 : 18,
          clientX: innerWidth / 2, clientY: innerHeight / 2 });
      if (input.dispatchEvent(event)) throw Error('Map ignored ' + event.type);
      await new Promise(raf);
    }
    return rows.slice();
  };
}
