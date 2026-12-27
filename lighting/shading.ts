import { ShaderChunk } from 'three';

// Every lit surface in the WebGL map runs these chunks, so skip work that
// cannot change the result. A light at zero intensity adds nothing, and a face
// turned away from the sun is dark whether or not something shades it.
type Chunk = 'lights_fragment_begin' | 'shadowmap_pars_fragment';
// The WebGPU shadow filter reads the same taps from the sun.
export const shadowTaps = [[0, 0], [0.35, 0.9], [-0.9, 0.35], [-0.35, -0.9], [0.9, -0.35]] as const;
let done: boolean | undefined;

// Returns false if an upgrade renamed something. That costs speed, never the picture.
export function leanShading() {
  if (done !== undefined) return done;
  done = true;
  function edit(chunk: Chunk, from: string | RegExp, to: (match: string) => string) {
    const source = ShaderChunk[chunk], next = source.replace(from, to);
    if (next === source) done = false;
    else ShaderChunk[chunk] = next;
  }
  edit('lights_fragment_begin', /(?<=pointLight = pointLights\[ i \];)[\s\S]*?RE_Direct\([^;]*;/,
    (body) => `\n\t\tif ( pointLight.color != vec3( 0.0 ) ) {${body}\n\t\t}`);
  // A clear coat is lit through its own normal.
  edit('lights_fragment_begin', 'IncidentLight directLight;', (line) => `
#ifdef USE_CLEARCOAT
	#define FACES_SUN true
#else
	#define FACES_SUN dot( geometryNormal, directLight.direction ) > 0.0
#endif
${line}`);
  edit('lights_fragment_begin', /directLight\.visible && receiveShadow(?= \) \? getShadow\( directionalShadowMap)/,
    (test) => `${test} && FACES_SUN`);
  // Three turns five taps by noise at every pixel, which leaves visible grain
  // when nothing averages it over time. Fixed taps on a turned square have
  // evenly spaced edges on both axes, so hardware filtering joins them.
  edit('shadowmap_pars_fragment', /vogelDiskSample\( \d, 5, phi \)/g, (tap) => `vec2( ${shadowTaps[+tap[17]]} )`);
  return done;
}
