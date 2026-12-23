import { ShaderChunk } from 'three';

// Every lit surface in the WebGL map runs these chunks, so skip work that
// cannot change the result. A light at zero intensity adds nothing, and a face
// turned away from the sun is dark whether or not something shades it.
type Chunk = 'lights_fragment_begin' | 'shadowmap_pars_fragment';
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
  // Three turns the same five-point disk by a new angle at every pixel. Work out
  // the disk once and rotate it, instead of taking five sines and cosines.
  edit('shadowmap_pars_fragment', /float phi = interleavedGradientNoise\([^;]*;(?=\s*(?:\/\/[^\n]*\s*)*shadow = \()/,
    (line) => `${line}\n\t\t\t\tfloat across = cos( phi ), along = sin( phi );\n\t\t\t\tmat2 spin = mat2( across, along, - along, across );`);
  for (let i = 0; i < 5; i++) {
    const r = Math.sqrt((i + 0.5) / 5), a = i * 2.399963229728653;
    edit('shadowmap_pars_fragment', `vogelDiskSample( ${i}, 5, phi ) * radius`,
      () => `spin * vec2( ${(r * Math.cos(a)).toFixed(9)}, ${(r * Math.sin(a)).toFixed(9)} ) * radius`);
  }
  return done;
}
