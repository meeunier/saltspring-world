import * as T from 'three';
import { rockVertex } from './rocks.ts';
import { launchWake, wakeVertex } from './wake.ts';
import type { Water } from 'three/addons/objects/Water.js';
import { supportsHalfFloatRenderTarget, windWaves } from './spectrum.ts';

export type WaveHeight = (x: number, z: number, t: number) => number;

// Long components displace the hull, wake and mesh together. The shorter
// Fourier waves only affect lighting. This avoids reading the GPU back.
export const components = [
  // wavelength, direction, amplitude, phase
  [14.3, .32, .026, 3.4], [11.7, .98, .028, 1.7], [9.6, .55, .035, .8],
  [8.1, .08, .024, 5.2], [7.2, 1.18, .021, 4.7], [6.4, .7, .018, 2.1],
  [5.6, -.45, .016, 3.7], [5.2, 1.46, .014, .3], [4.3, .4, .013, 4.2],
  [3.93, .9, .012, 1.2], [3.5, -.13, .011, 2.8], [3.1, .6, .009, 5.1],
].map(([length, angle, amplitude, phase]) => {
  const k = 2 * Math.PI / length;
  return { x: -k * Math.cos(angle), z: -k * Math.sin(angle), speed: Math.sqrt(9.81 * k), amplitude, phase };
});

// Illustrative shelter inside the outer float, increasing exposure offshore.
export function exposure(x: number, z: number) {
  return .24 + .76 * T.MathUtils.smoothstep(x - .13 * (z - 152), 85, 145)
    + .58 * T.MathUtils.smoothstep(x, 225, 520);
}
export function harbourHeight(x: number, z: number, t: number, camera?: { x: number; z: number }) {
  return longWaves(x, z, t, liftAt(x, z, camera));
}

function longWaves(x: number, z: number, t: number, fade: number) {
  if (fade === 0) return 0;
  let height = 0;
  for (const w of components)
    height += w.amplitude * Math.sin(w.x * x + w.z * z + w.phase - w.speed * t);
  return height * exposure(x, z) * fade;
}

export function harbourWater(renderer: T.WebGLRenderer, scene: T.Scene, spectral = true, stones?: T.DataTexture) {
  const sea = scene.children.find(child => child.userData.pickSurface === 'water') as Water | undefined;
  if (!sea) throw new Error('Missing water surface');
  const halfFloat = supportsHalfFloatRenderTarget(renderer);
  if (!spectral || !halfFloat) {
    // Three Water uses a half-float mirror by default. Switch it to RGBA8
    // before its first draw so the original shader can still reflect the scene.
    if (!halfFloat) sea.material.uniforms.mirrorSampler.value.type = T.UnsignedByteType;
    return {
      surface: sea,
      supported: false,
      interactions: (_on: boolean) => {},
      wake: (_camera: T.Vector3): WaveHeight | undefined => undefined,
      select: (_enabled: boolean, _time?: number): WaveHeight | undefined => undefined,
      update(_time: number, refreshReflection = false) {
        sea.userData.refreshReflection = refreshReflection;
      },
      height: (_camera?: { x: number; z: number }): WaveHeight | undefined => undefined,
    };
  }
  const water = sea;
  const original = water.material;
  const grid = water.geometry;
  const wind = windWaves(renderer);
  const wake = launchWake();
  const interactions = { value: true };
  // Concentrate vertices around the camera, retaining the distant horizon.
  const mesh = new T.PlaneGeometry(2, 2, 320, 320);
  const pos = mesh.getAttribute('position');
  const spread = (v: number) => v * 50 + 340 * v ** 5 + 7000 * v ** 15 + 85000 * v ** 55;
  for (let i = 0; i < pos.count; i++) pos.setXY(i, spread(pos.getX(i)), spread(pos.getY(i)));
  const material = new T.ShaderMaterial({
    lights: true, fog: true,
    // Reuse Three Water's planar reflection, tide, sunlight and shore data.
    uniforms: {
      ...original.uniforms,
      windMap: { value: wind.texture },
      rings: { value: wake.rings },
      wakeBounds: { value: wake.bounds },
      stones: { value: stones },
      interactions,
    },
    vertexShader: `
      ${wakeVertex}
      ${rockVertex}
      varying vec4 chop;
      ` + original.vertexShader.replace(/vec2 p=vec2\(position.x,[\s\S]*?mirrorCoord = modelMatrix/, `
        // Move the sampling grid continuously. Snapping it makes crests
        // and their reflected highlights jump under a tracking camera.
        vec2 p=vec2(position.x,-position.y)+cameraPosition.xz;
        float shelter=.24+.76*smoothstep(85.,145.,p.x-.13*(p.y-152.))
          +.58*smoothstep(225.,520.,p.x);
        float h=0.;
        vec2 slope=vec2(0.);
        ${components.map(w => `{
          vec2 k=vec2(${w.x},${w.z});
          float phase=dot(k,p)+${w.phase}-${w.speed}*seconds;
          h+=${w.amplitude}*sin(phase);
          slope+=k*${w.amplitude}*cos(phase);
        }`).join('\n')}
        float d=length(position.xy);
        float lift=1.-smoothstep(44.,105.,d);
        chop=vec4(slope*shelter*(1.-smoothstep(49.,110.,d)),h*shelter*lift,shelter);
        applyWake(p,lift,seconds,chop);
        rockEdge=shoreContact(p,modelMatrix[3].y+chop.z,d);
        vec3 displaced=vec3(p.x,-p.y,chop.z);
        mirrorCoord = modelMatrix`),
    fragmentShader: `
      varying vec4 chop;
      uniform sampler2D windMap;
      uniform bool interactions;
      varying float crestFoam;
      varying float rockEdge;
      ` + original.fragmentShader.replace(/vec4 noise = getNoise[\s\S]*?gl_FragColor = vec4\( outgoingLight/, `
        vec2 p=worldPosition.xz;
        vec3 V=normalize(eye-worldPosition.xyz);
        float d=length(eye-worldPosition.xyz);
        vec2 mid=texture2D(windMap,p/${wind.spans[0].toFixed(1)}).rg;
        vec2 fine=texture2D(windMap,p/${wind.spans[1]}).ba;
        // Filter subpixel waves and retain broad wind streaks at chart scale.
        vec2 breeze=texture2D(normalSampler,p*vec2(.004,.009)+time*vec2(.004,.002)).rg-.5;
        vec2 slope=chop.xy+ripples*((mid+fine)*sqrt(chop.w)+breeze*.57*smoothstep(35.,180.,d));
        vec2 wind=p*mat2(.69,.72,-.72,.69);
        vec2 caps=texture2D(normalSampler,wind*vec2(.17,.64)+time*vec2(.013,-.069)).rg-.5;
        vec2 ripple=texture2D(normalSampler,wind*vec2(.41,1.27)-time*vec2(.018,.095)).rg-.5;
        otterWater(p,caps,ripple,d);
        slope=slope*(1.-.65*closeWater)-slopes;
        vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
        float facing=clamp(dot(V,N),0.,1.);
        vec2 uv=mirrorCoord.xy/mirrorCoord.w;
        vec2 bend=N.xz*(.043+.55/max(d,2.));
        bend=mix(bend*vec2(.67,1.38),N.xz*vec2(.087,.27)*(1.-.76*contact),closeWater);
        vec3 mirror=texture2D(mirrorSampler,uv+bend).rgb;
        float sunlit=mix(.32,1.,getShadowMask());
        float depth=worldPosition.y-seaFloor(p);
        float shallow=1.-smoothstep(.35,7.5,depth);
        vec3 shoal=mix(vec3(.008,.16,.159),vec3(.17,.285,.197),1.-smoothstep(.1,2.4,depth));
        vec3 body=mix(waterColor,shoal,daylight*shallow);
        float sky=clamp(N.y*.5+.5,0.,1.);
        float lit=dot(N,sunDirection);
        body*=sunlit*(.53+.21*sky+.46*lit+breeze.x*.52);
        float crest=smoothstep(.008,.13,chop.z)*max(0.,dot(-V,sunDirection));
        body+=vec3(.012,.098,.100)*crest*sunlit*(.25+daylight);
        float fresnel=.035+.89*pow(1.-facing,4.);
        body*=1.-closeWater*.70;
        fresnel=mix(fresnel,.022+.978*pow(1.-facing,5.),closeWater);
        vec3 outgoingLight=mix(body,mirror,min(1.,fresnel*reflections));
        vec3 H=normalize(V+sunDirection);
        float nh=max(0.,dot(N,H));
        float a2=.0023+.009*smoothstep(35.,230.,d);
        float den=1.+nh*nh*(a2-1.);
        float glint=a2/(3.14159*den*den);
        outgoingLight+=sunColor*sunlit*glint*.043*smoothstep(0.,.16,lit);
        if(interactions && (crestFoam>.01 || rockEdge<1.5 || (depth<1.6 && d<135.))){
          vec2 flecks=texture2D(normalSampler,p*.073+time*vec2(.014,-.01)).rg-.5;
          vec2 froth=texture2D(normalSampler,p*.38+flecks*.21-time*.047).rg-.5;
          float noise=flecks.x*3.6+froth.y*3.+breeze.y;
          float wake=smoothstep(.36,1.05,crestFoam+noise)*smoothstep(.05,.58,crestFoam);
          float lap=.26+.16*sin(depth*7.-time*3.3+breeze.y*8.)+noise*.22;
          float shore=(1.-smoothstep(.0,.38,abs(depth-lap)))*(1.-smoothstep(65.,135.,d));
          float surge=.14*sin(time*4.6+p.x*.84+p.y*.47)+noise*.31;
          float contact=1.-smoothstep(.04,.53,abs(rockEdge-.14-surge));
          float foam=max(wake*.84,max(contact,shore)*.7)*smoothstep(-.16,.37,noise);
          vec3 white=vec3(.86,.98,.96)*sunlit*(.055+.945*daylight);
          outgoingLight+=vec3(.018,.12,.135)*crestFoam*sunlit*daylight;
          outgoingLight=mix(outgoingLight,white,foam);
        }
        outgoingLight=otterLight(outgoingLight,V.xz,daylight*sunlit,caps,ripple);
        gl_FragColor = vec4( outgoingLight`),
  });
  if (!material.vertexShader.includes('chop=vec4') || !material.fragmentShader.includes('float glint=a2'))
    throw Error('Unexpected water shader');
  let enabled = false;
  function select(next: boolean, time?: number): WaveHeight | undefined {
    enabled = next;
    water.material = enabled ? material : original;
    water.geometry = enabled ? mesh : grid;
    if (enabled && time !== undefined) wind.update(time);
    return enabled ? harbourHeight : undefined;
  }
  const sampleWake = (camera: { x: number; z: number }): WaveHeight =>
    (x, z, t) => {
      const lift = liftAt(x, z, camera);
      return lift && wake.height(x, z, t) * lift;
    };
  select(true);
  return {
    surface: sea,
    supported: true,
    interactions(on: boolean) { interactions.value = on; },
    wake(camera: T.Vector3) {
      return enabled && interactions.value ? sampleWake(camera) : undefined;
    },
    select,
    update(time: number, refreshReflection = false) {
      water.userData.refreshReflection = refreshReflection;
      if (enabled) {
        wind.update(time);
        if (interactions.value) wake.advance(time);
      }
    },
    height(camera?: { x: number; z: number }): WaveHeight | undefined {
      if (!enabled) return undefined;
      if (!camera) return harbourHeight;
      const active = interactions.value;
      return (x, z, t) => {
        const lift = liftAt(x, z, camera);
        if (!lift) return 0;
        return longWaves(x, z, t, lift) + (active ? wake.height(x, z, t) * lift : 0);
      };
    },
  };
}

function liftAt(x: number, z: number, camera?: { x: number; z: number }) {
  if (!camera) return 1;
  return 1 - T.MathUtils.smoothstep(Math.hypot(x - camera.x, z - camera.z), 44, 105);
}
