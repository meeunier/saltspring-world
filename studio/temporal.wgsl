// Jitter is in source pixels. The history texture is always display-sized.
struct Frame {
  previousFromCurrent: mat4x4f,
  inverseSize: vec2f,
  jitter: vec2f,
  projection: vec2f,
  valid: f32,
  tracking: f32,
  hullFromClip: mat4x4f,
  previousFromHull: mat4x4f,
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var colour: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_depth_2d;
@group(0) @binding(3) var history: texture_2d<f32>;
@group(0) @binding(4) var linear: sampler;

@vertex fn triangle(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i & 1u) * 4. - 1., f32(i >> 1u) * 4. - 1., 0., 1.);
}

struct Result {
  @location(0) display: vec4f,
  @location(1) next: vec4f,
}
@fragment fn resolve(@builtin(position) pixel: vec4f) -> Result {
  let uv = pixel.xy * frame.inverseSize;
  let size = vec2f(textureDimensions(colour));
  let point = uv * size - frame.jitter;
  // Sample the jittered image once using hardware filtering. Depth stays
  // point-sampled to avoid inventing surfaces between wires and the sea.
  let current = textureSampleLevel(colour, linear, point / size, 0.).rgb;
  let z = textureLoad(depth, clamp(vec2i(point + .001),vec2i(0),vec2i(size)-1), 0);
  let clip = vec4f(uv * vec2f(2.,-2.) + vec2f(-1.,1.), z, 1.);
  var previous = frame.previousFromCurrent * clip;
  if (frame.tracking > 0.) {
    // Approximate coverage by the depth sample in launch-local metres.
    // Restrict it to above the waterline so the wake keeps camera motion.
    let local = frame.hullFromClip * clip;
    let p = local.xyz / local.w;
    if (abs(p.x) < 2.45 && abs(p.z) < 7.5 && p.y > .04 && p.y < 10.) {
      previous = frame.previousFromHull * local;
    }
  }
  let oldUV = previous.xy / max(previous.w, .00001) * vec2f(.5,-.5) + .5;
  let sample = textureSampleLevel(history, linear, oldUV, 0.);
  // The remaining channel stores log eye distance, about 5% per step.
  let distance = frame.projection.y / (z + frame.projection.x);
  let logZ = (log2(max(distance, .125)) + 3.) / 20.;
  let predicted = logZ + log2(max(previous.w,.00001)) / 20.;
  // Bound how much a previous sample can change a pixel, even when
  // camera reprojection misses the motion of a hull, wake or reflection.
  let delta = sample.rgb - current;
  let difference = abs(delta);
  let contrast = max(max(difference.r,difference.g),difference.b);
  let valid = previous.w > 0. && all(oldUV > vec2f(0.)) && all(oldUV < vec2f(1.));
  let accept = 1. - smoothstep(.004, .018, abs(sample.a - predicted));
  let offset = fract(point) - .5;
  let weight = min(.96, .52 + 1.7 * dot(offset,offset));
  let reuse = select(0., frame.valid * weight * accept, valid);
  let result = current + delta * (reuse * min(1., .15 / max(contrast,.001)));
  return Result(vec4f(result,1.),vec4f(result,logZ));
}
