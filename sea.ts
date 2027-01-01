import { pileWash, seabed } from './water/littoral.ts';
import * as T from 'three';
import { wakeShader, type Wake } from './otter-wake.ts';
import { Water } from 'three/addons/objects/Water.js';

// Harbour chop in metres. Use the same phases for the surface and the moving hull.
const waves = [
  [0.041, 0.51, 0.22, 1.49],
  [0.026, -0.28, 0.85, 1.89],
  [0.015, 1.22, -0.74, 2.34],
];
export function swell(x: number, z: number, time: number) {
  const fade = 1 - T.MathUtils.smoothstep(Math.hypot(x, z), 195, 340);
  return fade * waves.reduce((sum, [a, u, v, w]) => sum + a * Math.sin(x * u + z * v - time * w), 0);
}

export function seascape(heights: Int16Array, n: number, normals: T.Texture, wakes: Wake[]) {
  // Pack the low part of the contour mesh at 10 cm per step. It represents
  // an illustrative shore slope and is not hydrographic data.
  const pixels = Uint8Array.from(heights, (h) => T.MathUtils.clamp(h + 160, 0, 255));
  const floor = new T.DataTexture(pixels, n, n, T.RedFormat);
  floor.magFilter = floor.minFilter = T.LinearFilter;
  floor.needsUpdate = true;
  const surface = new T.PlaneGeometry(2, 2, 144, 144);
  const pos = surface.getAttribute('position');
  // Keep triangles small near the docks and cover the horizon with the same mesh.
  const spread = (t: number) =>
    t * 300 + Math.sign(t) * Math.pow(Math.max(0, (Math.abs(t) - 0.75) * 4), 3) * 90000;
  for (let i = 0; i < pos.count; i++) pos.setXY(i, spread(pos.getX(i)), spread(pos.getY(i)));
  const sea = new Water(surface, {
    textureWidth: 896,
    textureHeight: 576,
    waterNormals: normals,
    distortionScale: 2.5,
    fog: true,
  });
  sea.material.defines = { ...sea.material.defines, OTTERS: '' };
  sea.material.uniforms.tracks = { value: wakes.flatMap((w) => w.trail) };
  sea.material.uniforms.kicks = { value: wakes.flatMap((w) => w.kicks) };
  sea.material.uniforms.bounds = { value: wakes.map((w) => w.bounds) };
  sea.material.uniforms.impacts = { value: wakes.map((w) => w.impact) };
  sea.material.uniforms.jaws = { value: wakes.map((w) => w.jaw) };
  sea.material.uniforms.bedDetail = { value: seabed() };
  sea.material.uniforms.pileMask = { value: pileWash() };
  sea.material.uniforms.floorMap = { value: floor };
  sea.material.uniforms.seconds = { value: 0 };
  sea.material.uniforms.reflections = { value: 1 };
  sea.material.uniforms.ripples = { value: 1 };
  sea.material.uniforms.daylight = { value: 1 };
  sea.material.vertexShader =
    'uniform float seconds;\n' +
    sea.material.vertexShader
      .replace(
        'void main() {',
        `void main() {
      vec2 p=vec2(position.x,-position.y);
      vec3 displaced=position;
      displaced.z=(1.-smoothstep(195.,340.,length(p)))*(
        ${waves.map(([a, u, v, w]) => a + '*sin(dot(p,vec2(' + u + ',' + v + '))-seconds*' + w + ')').join('+')}
      );
    `,
      )
      .replaceAll('vec4( position, 1.0 )', 'vec4( displaced, 1.0 )');
  const shader = sea.material.fragmentShader;
  const a = shader.indexOf('float rf0'),
    b = shader.indexOf('gl_FragColor', a);
  if (a < 0 || b < 0) throw Error('Water shader changed');
  sea.material.fragmentShader =
    `
    uniform sampler2D floorMap, bedDetail, pileMask;

    // The small waves affect refraction, never the position of the shoreline.
    vec4 shallows(vec2 p, vec2 tilt, float depth, float elapsed, float sun, float facing){
      vec2 at=(p+tilt*clamp(depth,0.,2.)*.68)/32.;
      // Two fixed layouts of the same bed meet in wide bands, which hides the repeat.
      vec3 ground=mix(texture2D(bedDetail,at).rgb,texture2D(bedDetail,at.yx*.71+.37).rgb,smoothstep(-.3,.3,sin(p.x*.041+2.*sin(p.y*.037))));
      vec2 drift=elapsed*vec2(.003,-.005);
      float bands=texture2D(bedDetail,at*1.7+drift).a
        +texture2D(bedDetail,at.yx*1.32-drift).a;
      float wash=texture2D(pileMask,(p+vec2(96.,128.))/192.).r;
      float rays=smoothstep(.32,1.55,bands)*clamp(sun,0.,1.);
      vec3 bottom=ground*(.86+.75*rays*smoothstep(0.,.7,depth))*mix(vec3(.6,.52,.44),vec3(1.),smoothstep(0.,.55,depth));
      // Red light goes first, so the sand turns green and then blue.
      vec3 clear=exp(-max(depth,0.)*(1.5-.7*facing)*vec3(.72,.23,.28));
      float edge=(1.-smoothstep(.02,.2+.12*sin(elapsed*.7+p.x*.21+p.y*.17),depth))*step(0.,depth);
      float foam=wash*(.24+.55*smoothstep(.14,1.2,bands))+edge*smoothstep(.35,1.1,bands)*.6;
      return vec4(mix(vec3(.008,.16,.159),bottom,clear),foam);
    }
    uniform float daylight, reflections, ripples;
    #define WAKE_COUNT ${wakes.length}
    uniform vec4 impacts[WAKE_COUNT];
    uniform vec3 jaws[${wakes.length}];
    // Inverse of the nonuniform sampling intervals in terrain.py.
    vec2 shoreUV(vec2 p){
      vec2 r=abs(p);
      vec2 grid=min(r,300.)/3.+clamp(r-300.,0.,500.)/4.
        +clamp(r-800.,0.,900.)/18.+max(r-1700.,0.)/32.;
      return .5+sign(p)*grid/float(textureSize(floorMap,0).x);
    }
    float seaFloor(vec2 p){
      float bed=texture2D(floorMap,shoreUV(p)).r*25.5-16.;
      return mix(bed,-12.,smoothstep(4650.,4868.,max(abs(p.x),abs(p.y))));
    }
  ` +
    shader
      .slice(0, a)
      .replace(
        'void main() {',
        `#ifdef OTTERS
        ${wakeShader}
      #else
        const float contact=0., closeWater=0.;
        const vec2 slopes=vec2(0.);
      #endif
      void main() {`,
      )
      .replace(
        'vec3 surfaceNormal =',
        `
      // Short wind ripples break the broad, almost flat mirror near the lens.
      vec2 wind=worldPosition.xz*mat2(.69,.72,-.72,.69);
      vec2 caps=vec2(0.), ripple=vec2(0.);
      float reach=length(eye-worldPosition.xyz);
      #ifndef OTTERS
      if(reach<55.)
      #endif
      {
        caps=texture2D(normalSampler,wind*vec2(.17,.64)+time*vec2(.013,-.069)).rg-.5;
        ripple=texture2D(normalSampler,wind*vec2(.41,1.27)-time*vec2(.018,.095)).rg-.5;
        noise.xy += (caps*.65+ripple*.37)*(1.-smoothstep(8.,55.,reach));
      }
      #ifdef OTTERS
        otterWater(worldPosition.xz,caps,ripple,reach);
      #endif
      float depth=worldPosition.y-seaFloor(worldPosition.xz);
      noise.xy*=.49+.51*smoothstep(.1,4.,depth);
      noise.xy=mix(noise.xy,.135*noise.xy+.15*caps+.11*ripple,closeWater)*ripples+slopes;
      vec3 surfaceNormal =`,
      )
      .replace('0.001 + 1.0 / distance', '0.012 + .39 / distance')
      .replace('100.0, 2.0', '312.0, 1.4')
      .replace(
        'vec3 reflectionSample =',
        `
      // A short reflected ray under the head bends far less than a ray to
      // the opposite shore. Preserve the silhouette across the contact line.
      vec2 localDistortion=surfaceNormal.xz*vec2(.087,.27)*(1.-.76*contact);
      distortion=mix(distortion,localDistortion,closeWater);
      vec3 reflectionSample =`,
      ) +
    `
    vec2 p=worldPosition.xz;
    float grain=texture2D(normalSampler,p/146.+time*.002).r-.5;
    float strokes=texture2D(normalSampler,p*vec2(.012,.033)+vec2(.006,-.011)*time).g-.5;
    vec4 shelf=shallows(p,surfaceNormal.xz,depth,time/.42,sunColor.r*.42,clamp(theta,0.,1.));
    float shallow=1.-smoothstep(.35,7.5,depth);
    vec3 tint=mix(waterColor,shelf.rgb,shallow*daylight);
    float light=mix(.36,1.,getShadowMask());
    float fresnel=.025+.85*pow(1.-clamp(theta,0.,1.),5.);
    // At a steep angle, less of the sky is reflected off the water.
    float sky=daylight*smoothstep(.08,.78,theta);
    tint*=mix(vec3(1.),vec3(.62,.83,.9),sky*(1.-shallow));
    vec3 body=tint*(.93+grain*1.85+strokes*1.8+surfaceNormal.x*.78)*light;
    float grazing=pow(1.-clamp(theta,0.,1.),5.);
    fresnel=mix(fresnel,.022+.978*grazing,closeWater);
    body*=1.-closeWater*.70;
    vec3 outgoingLight=mix(body,reflectionSample,min(1.,fresnel*reflections))+specularLight*.25*light;
    // Break up the mirror image at grazing angles with ribbons of sky.
    vec2 chopUV=p*vec2(.035,.16)+vec2(.012,-.04)*time;
    float chop=texture2D(normalSampler,chopUV).r-.5;
    outgoingLight+=daylight*(.03+smoothstep(.04,.096,chop)*.42)*vec3(.012,.09,.17)*(1.-theta);
    // Short, broken marks of reflected sky on the wave crests.
    float sparkle=smoothstep(.095,.168,strokes+noise.y*.72);
    float glint=pow(max(0.,dot(reflect(-sunDirection,surfaceNormal),eyeDirection)),32.);
    outgoingLight+=light*sunColor*glint*sparkle*.48;
    outgoingLight+=daylight*light*(vec3(.32,.51,.59)*sparkle
      +vec3(.10,.23,.25)*smoothstep(.047,.11,strokes+noise.y*.2)*.36);
    outgoingLight=mix(outgoingLight,vec3(.61,.77,.74)*light,shelf.a*daylight);
    #ifdef OTTERS
      outgoingLight=otterLight(outgoingLight,eyeDirection.xz,daylight*light,caps,ripple);
    #endif
    ` +
    shader.slice(b);
  return sea;
}

// The swell is at most 8 cm. From higher up it is well below a pixel, but the
// small triangles that carry it still cost the water shader extra passes along
// every edge. Keep every sixth vertex of the same grid for those views.
const span = 6;
// Likewise the wakes stay out of the shader until an otter is in the water
// nearby. Without one they add exactly nothing to the picture.
//
// Low over the harbour, waves from water/harbour.ts replace the plain chop.
type Waves = { select(enabled: boolean): unknown; share: { value: number } };
export function seaDetail(sea: T.Mesh<T.BufferGeometry, T.ShaderMaterial>, wakes: Wake[], waves?: Waves) {
  waves?.select(false);
  const near = sea.geometry as T.PlaneGeometry, far = new T.BufferGeometry();
  const n = near.parameters.widthSegments, indices: number[] = [];
  for (const [name, attribute] of Object.entries(near.attributes)) far.setAttribute(name, attribute);
  for (let j = 0; j < n; j += span)
    for (let i = 0; i < n; i += span) {
      const a = j * (n + 1) + i, b = a + span * (n + 1);
      indices.push(a, b, a + span, b, b + span, a + span);
    }
  far.setIndex(indices);
  function calm(wild: T.ShaderMaterial) {
    // Share the uniforms. Three cannot copy the mirror among them.
    const { uniforms } = wild;
    wild.uniforms = {};
    const open = wild.clone();
    open.uniforms = wild.uniforms = uniforms;
    delete open.defines.OTTERS;
    return open;
  }
  const wild = sea.material, open = calm(wild);
  waves?.select(true);
  const wildWaves = sea.material, openWaves = waves && calm(wildWaves);
  // Compile the versions that the opening view did not need.
  const spare = new T.Group();
  for (const material of new Set([wild, open, wildWaves, openWaves ?? open])) {
    const mesh = new T.Mesh(near, material);
    mesh.receiveShadow = true;
    spare.add(mesh);
  }
  return {
    spare,
    update(camera: T.PerspectiveCamera, only?: 'plain' | 'waves') {
      const height = (camera.position.y - sea.position.y) / camera.zoom;
      const blend = only ? Number(only === 'waves') : 1 - T.MathUtils.smoothstep(height, 70, 115);
      const share = waves ? blend : 0;
      waves?.select(share > 0);
      if (waves) waves.share.value = share;
      const otters = wakes.some(({ bounds, impact }) => bounds.x <= bounds.z || impact.z >= 0 || impact.w > 0);
      if (share > 0) {
        if (!otters) sea.material = openWaves!;
        return;
      }
      sea.geometry = height > 120 ? far : near;
      sea.material = otters ? wild : open;
    },
  };
}
