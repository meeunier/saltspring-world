import * as T from 'three';
import { reliefTiles } from '../island/tiles';
import type { islandTerrain } from '../island/land';
import { localUrl, islandUrl } from './source';

// Use the same baked terrain lighting and coastal wash as islandLight without
// starting a second renderer. Keep the plain wide materials until both maps
// are ready. The close terrain shares the original canopy material.
export function lightIslandGL(
  island: ReturnType<typeof islandTerrain>,
  invalidate: () => void,
  warm?: { renderer: T.WebGLRenderer; camera: T.Camera },
) {
  const loader = new T.TextureLoader();
  const phase = { value: 0 };
  const { relief, sea, grain } = island;
  Promise.all([loader.loadAsync(islandUrl), loader.loadAsync(localUrl)]).then(([coast, town]) => {
    coast.flipY = town.flipY = false;
    const uniforms = { coast: { value: coast }, town: { value: town }, phase };
    const head = `
      uniform sampler2D coast, town;
      uniform float phase;
      varying vec3 site;
    `;
    const common = `
      vec3 field = texture2D(coast, site.xz / 32768. + .5).rgb;
      float night = smoothstep(.82, 2., phase);
      float day = 1. - night;
      float dusk = 1. - abs(phase - 1.);
    `;
    const canopy = relief.material;
    relief.material = canopy.clone();
    relief.material.onBeforeCompile = function(shader, renderer) {
      canopy.onBeforeCompile(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = 'uniform sampler2D coast, town; uniform float phase;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', `
          ${common}
          float sunward = smoothstep(.28, .88, field.g);
          float cover = min(.7, field.b*.32 + (1.-sunward)*dusk*.36);
          vec3 blue = vec3(.018,.044,.078)*cover*(day*.68+.15);
          vec3 gold = smoothstep(15.,520.,site.y)*dusk*sunward*vec3(.115,.046,.011);
          vec3 slope = outgoingLight*(1.-cover)*vec3(1.61,1.38,1.04)*(sunward*1.8+.48)+blue+gold;
          vec3 horizon = mix(vec3(.27,.48,.59),vec3(.026,.065,.14),night);
          float haze = smoothstep(16500.,35000.,length(cameraPosition-site));
          vec2 localUV = (site.xz+vec2(512.,400.))/1024.;
          vec2 border = abs(localUV-.5);
          float lights = (1.-texture2D(town,localUV).a)*night*(1.-smoothstep(.47,.5,max(border.x,border.y)));
          outgoingLight = mix(slope,horizon,haze*.065)+vec3(1.6,.59,.11)*lights;
          #include <opaque_fragment>
        `);
    };
    // The island was already drawn while the textures loaded. Re-upload the
    // reordered index so offscreen tiles can be skipped without losing faces.
    reliefTiles(relief, 3600);
    relief.geometry.index!.needsUpdate = true;
    sea.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms, { grain: { value: grain } });
      shader.vertexShader = 'varying vec3 site;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nsite=(modelMatrix*vec4(position,1.)).xyz;',
      );
      shader.fragmentShader = head + 'uniform sampler2D grain;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', `
          ${common}
          vec2 p = site.xz;
          vec3 ink = texture2D(grain,p/11900.).rgb;
          float flow = sin(p.x*.00072+p.y*.0013+ink.r*1.5+2.*sin(p.y*.001+p.x*.0006));
          float streak = sin(p.x*.005+p.y*.034+ink.g*17.+flow*6.+1.3*sin(p.x*.018+p.y*.004));
          float band = pow(max(0.,1.-abs(p.x*.00028+p.y*.00017-.14+.17*flow)),3.);
          vec3 sky = vec3(.29,.54,.63)*day+vec3(.83,.32,.13)*dusk;
          float path = band*(.085+.52*pow(max(0.,streak),8.)*ink.g);
          vec3 deep = outgoingLight*(.57+ink.b*.39+.04*flow+.028*streak);
          vec3 edge = mix(vec3(.008,.068,.082),vec3(.055,.381,.323),day);
          outgoingLight = mix(deep,edge,field.r*field.r*.67)+sky*(path+.009*flow+.012);
          #include <opaque_fragment>
        `);
    };
    sea.material.needsUpdate = true;
    if (warm) {
      void warm.renderer.compileAsync(island.wide, warm.camera);
      warm.renderer.initTexture(coast);
      warm.renderer.initTexture(town);
    }
    invalidate();
  }).catch(error => console.warn('Island lighting unavailable', error));
  return phase;
}
