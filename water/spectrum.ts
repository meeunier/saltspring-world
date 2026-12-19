import * as T from 'three';

// Two independent travelling-wave fields. Take the real part of each complex
// sum after the transform. This lets each mode travel with the chosen wind.
export const size = 128;
export const spans = [18, 3.7];
export function spectrum() {
  const data = new Float32Array(size * size * 4);
  let seed = 47231;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  }
  for (const [band, span] of spans.entries()) {
    const dk = 2 * Math.PI / span;
    let variance = 0;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = dk * (i < size / 2 ? i : i - size);
        const z = dk * (j < size / 2 ? j : j - size);
        const k = Math.hypot(x, z);
        if (k === 0) continue;
        // Directional Phillips spectrum with a smooth high-frequency cutoff.
        const downwind = (-0.8 * x - 0.6 * z) / k;
        const power = (0.03 + Math.max(0, downwind) ** 4) *
          Math.exp(-(((band ? 16 : 3) / k) ** 2) - (k / (dk * 44)) ** 4) / k ** 4;
        const a = Math.sqrt(-2 * Math.log(random()) * power);
        const phase = 2 * Math.PI * random();
        const offset = (j * size + i) * 4 + band * 2;
        data[offset] = a * Math.cos(phase);
        data[offset + 1] = a * Math.sin(phase);
        variance += a * a / 2;
      }
    }
    // Set RMS height in metres before the unnormalised inverse transform.
    const scale = (band ? 0.0024 : 0.021) / Math.sqrt(variance);
    for (let i = band * 2; i < data.length; i += 4) {
      data[i] *= scale;
      data[i + 1] *= scale;
    }
  }
  return data;
}

export function supportsHalfFloatRenderTarget(renderer: Pick<T.WebGLRenderer, 'extensions'>) {
  return (
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  );
}

export function windWaves(renderer: T.WebGLRenderer) {
  const seed = new T.DataTexture(spectrum(), size, size, T.RGBAFormat, T.FloatType);
  seed.needsUpdate = true;
  const buffers = [0, 1].map(() => new T.WebGLRenderTarget(size, size, {
    type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false,
  }));
  const slopes = new T.WebGLRenderTarget(size, size, {
    type: T.HalfFloatType, depthBuffer: false, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping,
    generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter,
  });
  const uniforms = {
    source: { value: seed as T.Texture }, seconds: { value: 0 },
    stride: { value: 0 }, vertical: { value: false },
  };
  const material = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms,
    vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `
      uniform sampler2D source;
      uniform float seconds;
      uniform int stride;
      uniform bool vertical;
      const int N = ${size};
      const float tau = 6.28318530718;
      const vec2 span = vec2(${spans.join(',')});
      vec4 rotatePair(vec4 a, vec2 angle){
        return a*cos(angle).xxyy + a.yxwz*vec4(-1.,1.,-1.,1.)*sin(angle).xxyy;
      }
      vec4 readPoint(ivec2 p){return texelFetch(source,p & ivec2(N-1),0);}
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        if(stride==0){
          // Bit-reverse both axes once, then evolve with deep-water dispersion.
          ivec2 q=ivec2(0);
          for(int b=1;b<N;b*=2) q=q*2+((p/b)&ivec2(1));
          vec2 f=vec2((q+N/2)%N-N/2);
          vec2 omega=sqrt(9.81*tau*length(f)/span);
          gl_FragColor=rotatePair(readPoint(q),-seconds*omega);
        }else if(stride==N){
          vec2 dx=(readPoint(p+ivec2(1,0))-readPoint(p-ivec2(1,0))).xz;
          vec2 dz=(readPoint(p+ivec2(0,1))-readPoint(p-ivec2(0,1))).xz;
          gl_FragColor=vec4(dx,dz).xzyw*(0.5*float(N)/span).xxyy;
        }else{
          // One radix-2 butterfly per pixel, first across rows then columns.
          ivec2 stepBy=vertical?ivec2(0,stride):ivec2(stride,0);
          int i=vertical?p.y:p.x;
          ivec2 a=p & (~stepBy);
          float angle=tau*float(i%(2*stride))/float(2*stride);
          gl_FragColor=readPoint(a)+rotatePair(readPoint(a+stepBy),vec2(angle));
        }
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const camera = new T.Camera();
  let last = NaN;
  function update(seconds: number) {
    if (last === seconds) return;
    last = seconds;
    const target = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    let next = 0;
    function pass(stride: number, vertical = false) {
      uniforms.stride.value = stride;
      uniforms.vertical.value = vertical;
      const dest = stride === size ? slopes : buffers[next];
      renderer.setRenderTarget(dest);
      renderer.render(quad, camera);
      uniforms.source.value = dest.texture;
      next ^= 1;
    }
    try {
      uniforms.seconds.value = seconds;
      uniforms.source.value = seed;
      pass(0);
      for (const vertical of [false, true])
        for (let s = 1; s < size; s *= 2) pass(s, vertical);
      pass(size);
    } finally {
      renderer.setRenderTarget(target);
      renderer.shadowMap.needsUpdate = shadows;
    }
  }
  return { texture: slopes.texture, spans, update };
}
