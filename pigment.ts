import { paintByMaterial, waterline } from './gpu/bindings.ts';
import * as T from 'three';
import { marks, ripples } from './noise.ts';

function tile(data: Uint8Array) {
  const texture = new T.DataTexture(data, 256, 256);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

// Compute the two seamless maps while the main thread builds the village.
// A blocked module worker must never prevent the map from opening.
export async function prepareTextures() {
  let worker: Worker | undefined;
  let timeout: number | undefined;
  try {
    const generator = new Worker(new URL('./noise.worker.ts', import.meta.url), { type: 'module' });
    worker = generator;
    const { paint, waves } = await new Promise<{ paint: Uint8Array; waves: Uint8Array }>((resolve, reject) => {
      // WebKit can deliver an overdue timer before an already queued
      // worker message after a long mesh build. Let that message run first.
      timeout = window.setTimeout(() => {
        timeout = window.setTimeout(reject, 100);
      }, 3000);
      generator.onmessage = event => resolve(event.data);
      generator.onerror = generator.onmessageerror = reject;
    });
    texture = tile(paint);
    return tile(waves);
  } catch {
    return tile(ripples());
  } finally {
    window.clearTimeout(timeout);
    worker?.terminate();
  }
}

// Several sizes of pigment marks in one repeatable texture. Sample in metres,
// so the colour variation stays put during orbits, reflections and zooms.
let texture: T.DataTexture;
export function pigment() {
  return texture ??= tile(marks());
}

export function brush(material: T.MeshLambertMaterial, mode: 'land' | 'facade' | 'detail' | 'shore') {
  paintByMaterial.set(material, mode);
  const apply = material.onBeforeCompile.bind(material);
  material.customProgramCacheKey = () => mode;
  material.onBeforeCompile = (shader, renderer) => {
    apply(shader, renderer);
    shader.uniforms.marks = { value: pigment() };
    shader.uniforms.tide = waterline;
    shader.vertexShader =
      'varying vec3 surfacePos; varying float surfaceY;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      vec4 here=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        here=instanceMatrix*here;
      #endif
      surfacePos=here.xyz;
      surfaceY=(modelMatrix*here).y;
    `,
      );
    shader.fragmentShader =
      `${mode === 'shore' ? 'uniform float tide;' : ''} uniform sampler2D marks; varying vec3 surfacePos; varying float surfaceY;\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 uvMark=surfacePos.xz+surfacePos.y*vec2(.58,1.27);
      vec3 grain=texture2D(marks,uvMark/${mode === 'land' ? '82.' : '13.'}).rgb-.5;
      float flecks=floor(dot(grain,vec3(2.,2.,3.)) * 3.)/3.;
      ${
        mode === 'land'
          ? `
        outgoingLight*=.85+.16*flecks;
        outgoingLight*=mix(vec3(.61,.78,.81),vec3(1.),smoothstep(-.75,2.6,surfacePos.y+grain.g*2.));
      `
          : mode === 'facade'
            ? `
        // Separate pitched roofs from siding. Align the shingle courses
        // with each roof's fall line, fading seams at subpixel sizes.
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        vec2 fall = n.xz * sign(n.y);
        fall = length(fall) > .01 ? normalize(fall) : vec2(0.,1.);
        vec2 tile = vec2(dot(surfacePos.xz, fall) / .21, dot(surfacePos.xz, vec2(-fall.y, fall.x)) / .45);
        vec2 aa = 1. - smoothstep(vec2(.06),vec2(.53),fwidth(tile));
        tile.y += floor(tile.x) * .5;
        float course = smoothstep(.77,1.,fract(tile.x)) * aa.x;
        float joint = smoothstep(.93,1.,fract(tile.y)) * aa.y;
        float boards = surfacePos.y / .19;
        float siding = smoothstep(.84,1.,fract(boards)) * (1.-smoothstep(.05,.6,fwidth(boards)));
        // Weather broad walls and roofs with fine blotches and faint runs.
        vec3 fleck=texture2D(marks,uvMark/3.1).rgb-.5;
        float runs=texture2D(marks,vec2(dot(surfacePos.xz,vec2(.71,.7)),surfacePos.y*.09)*.34).b-.5;
        outgoingLight*=1.+.13*fleck.g+.07*fleck.b+.11*runs*(1.-abs(n.y));
        outgoingLight *= .98+.093*flecks-mix(.35*siding,.22*course+.13*joint,smoothstep(.15,.72,abs(n.y)));
      `
            : `
        outgoingLight*=.99+.072*flecks;
        ${mode === 'shore' ? `
        // Stones, piles and the sides of floats stay wet just above the tide.
        outgoingLight*=mix(vec3(.4,.45,.44),vec3(1.),smoothstep(.06,.46,surfaceY-tide+grain.g*.55));` : ''}
      `
      }
      #include <opaque_fragment>
    `,
      );
  };
  return material;
}
