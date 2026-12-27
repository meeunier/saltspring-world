import * as T from 'three';

// Close-up ground for visitors on foot, on a bike or at a street stop. The
// photographs arrive once the eye comes down to street level. Until then, and
// from the air, the painted colours remain.
const files = {
  asphalt: new URL('./asphalt.webp', import.meta.url).href,
  litter: new URL('./leaf-litter.webp', import.meta.url).href,
  lawn: new URL('../hastings/leafy-grass.webp', import.meta.url).href,
};
type Photo = keyof typeof files;
const blank = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
blank.needsUpdate = true;
export const closeGround = {
  asphaltMap: { value: blank as T.Texture },
  litterMap: { value: blank as T.Texture },
  lawnMap: { value: blank as T.Texture },
  closeUp: { value: 0 },
};

let request: Promise<void> | undefined, retryAt = 0;
// WebGPU shades its own planting and reads only the asphalt.
export function loadCloseGround(refresh: () => void, names = Object.keys(files) as Photo[]) {
  if (request || performance.now() < retryAt) return;
  request = Promise.allSettled(names.map(async (name) => {
    const map = await new T.TextureLoader().loadAsync(files[name]);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 8;
    if (name !== 'asphalt') map.colorSpace = T.SRGBColorSpace;
    return [name, map] as const;
  })).then((results) => {
    const maps = results.flatMap((r) => r.status === 'fulfilled' ? [r.value] : []);
    if (maps.length < results.length) {
      // Try again in a while. The painted ground is complete without them.
      for (const [, map] of maps) map.dispose();
      retryAt = performance.now() + 30000;
      request = undefined;
      return;
    }
    for (const [name, map] of maps) closeGround[`${name}Map`].value = map;
    if (closeGround.lawnMap.value !== blank) closeGround.closeUp.value = 1;
    refresh();
  });
}

// Shared by the Ganges terrain and the Fulford model.
export const closeGroundShader = `
  uniform sampler2D asphaltMap, litterMap, lawnMap;
  uniform float closeUp;
  // Filled in by the ground colour, then read by the lighting below.
  float groundRelief=0., tarSheen=0.;
  // How far one pixel reaches in metres. Set it before any branch.
  mat2 footprint=mat2(0.);
  // Blend two bearings of each photograph so its repeat never lines up.
  vec3 untiled(sampler2D photo,vec2 p,float size,float k){
    // Most of the ground shows one bearing. Read the other only in the blend.
    float turned=smoothstep(.38,.62,k);
    const mat2 turn=mat2(.8,.6,-.6,.8);
    mat2 reach=footprint/size;
    vec3 tone=vec3(0.);
    p/=size;
    if(turned<1.)tone=textureGrad(photo,p,reach[0],reach[1]).rgb*(1.-turned);
    reach=turn*reach*.83;
    if(turned>0.)tone+=textureGrad(photo,turn*p*.83+.37,reach[0],reach[1]).rgb*turned;
    return tone;
  }
  // Ratio to the average tone. Exposed stones are above one, cracks below.
  float asphaltGrain(vec2 p,float k){
    return 2.*untiled(asphaltMap,p,2.6,k).r;
  }
  vec3 turfColour(vec2 p,vec3 broad,vec3 fine){
    vec3 photo=untiled(lawnMap,p,2.1,.5+broad.b*1.6);
    vec3 green=photo*vec3(.44,.86,.36);
    vec3 dry=photo*vec3(.82,.88,.62);
    return mix(green,dry,smoothstep(-.12,.42,broad.r+.5*broad.g))*(1.+.34*broad.g+.2*fine.g);
  }
  vec3 woodsColour(vec2 p,vec3 broad,vec3 fine){
    vec3 photo=untiled(litterMap,p,2.9,.5+broad.r*1.6);
    return photo*mix(vec3(.30,.40,.42),vec3(.52,.56,.60),.5+broad.g)*(1.+.3*fine.g);
  }
`;

// Exposed grit, water stains and hairline dirt on poured concrete.
export const concreteShader = `
  float near=closeUp*(1.-smoothstep(40.,150.,length(vViewPosition)));
  vec2 slab=surfacePos.xz*1.4;
  footprint=mat2(dFdx(slab),dFdy(slab));
  if(near>0.){
    vec3 stain=texture2D(marks,surfacePos.xz*.043).rgb-.5;
    vec3 speck=texture2D(marks,surfacePos.xz*.37).rgb-.5;
    float grit=asphaltGrain(slab,.5+stain.b*1.7);
    diffuseColor.rgb*=mix(1.,(.80+.2*grit)*(1.+.34*stain.g+.22*stain.r+.14*speck.g),near);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.74,.77,.68),near*smoothstep(.05,.3,stain.r+.4*speck.b));
    groundRelief=near*grit*.0016;
  }
`;

// Tilt the ground by the photographed relief, fading below a pixel.
export const reliefShader = `
  if(groundRelief>0.){
    vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
    vec3 ra=cross(sy,normal), rb=cross(normal,sx);
    float det=dot(sx,ra);
    vec3 tilt=sign(det)*(dFdx(groundRelief)*ra+dFdy(groundRelief)*rb)/max(1.e-6,abs(det));
    normal=normalize(normal-tilt/max(1.,length(tilt)*1.6));
  }
`;

// Asphalt is dull underfoot and pale towards the horizon and the low sun.
export const sheenShader = `
  if(tarSheen>0.){
    vec3 toEye=normalize(vViewPosition);
    float graze=pow(1.-clamp(dot(toEye,normal),0.,1.),4.);
    vec3 lit=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.02));
    #ifdef USE_FOG
      outgoingLight+=tarSheen*graze*fogColor*.17;
    #endif
    #if NUM_DIR_LIGHTS > 0
      float gleam=pow(max(0.,dot(normal,normalize(toEye+directionalLights[0].direction))),22.);
      outgoingLight+=tarSheen*lit*gleam*.11;
    #endif
  }
`;

export function pourConcrete(shader: T.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, closeGround);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', closeGroundShader + 'void main() {')
    .replace('#include <normal_fragment_begin>', concreteShader + '#include <normal_fragment_begin>')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + reliefShader);
}
