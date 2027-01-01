import * as T from 'three/webgpu';
import {
  cameraPosition,
  float,
  length,
  max,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl';
import { otterNodes } from './otter-nodes';
import { components } from './harbour.ts';
import { spans } from './spectrum.ts';

type Uniforms = T.ShaderMaterial['uniforms'];
const wave = wgslFn(`
fn harbourWave(p: vec2f, d: f32, seconds: f32) -> vec4f {
  let shelter = .24 + (.76*smoothstep(85.,145.,p.x-.13*(p.y-152.))
    + .58*smoothstep(225.,520.,p.x))*(1.-smoothstep(7500.,8800.,p.y));
  if (d >= 110.) { return vec4f(0.,0.,0.,shelter); }
  var h = 0.;
  var slope = vec2f(0.);
  ${components
    .map(
      (w) => `{
    let k = vec2f(${w.x},${w.z});
    let phase = dot(k,p)+${w.phase}-${w.speed}*seconds;
    h += ${w.amplitude}*sin(phase);
    slope += k*${w.amplitude}*cos(phase);
  }`,
    )
    .join('\n')}
  return vec4f(slope*shelter*(1.-smoothstep(49.,110.,d)),
    h*shelter*(1.-smoothstep(44.,105.,d)),shelter);
}`);

const shore = wgslFn(`
fn shoreUV(p: vec2f, n: f32) -> vec2f {
  let r = abs(p);
  let grid = min(r,vec2f(300.))/3. + clamp(r-300.,vec2f(0.),vec2f(500.))/4.
    + clamp(r-800.,vec2f(0.),vec2f(900.))/18. + max(r-1700.,vec2f(0.))/32.;
  return .5+sign(p)*grid/n;
}`);

const shading = wgslFn(`
fn harbourLight(V: vec3f, N: vec3f, d: f32, depth: f32, breeze: f32, lift: f32, mirror: vec3f,
  sunlit: f32, water: vec3f, sun: vec3f, light: vec3f, day: f32, reflections: f32, closeWater:f32, contact:f32, disturbance:vec2f, ground:vec3f, bands:f32, wash:f32, lap:f32) -> vec3f {
  let shallow = 1.-smoothstep(.35,7.5,depth);
  let facing = clamp(dot(V,N),0.,1.);
  let rays=smoothstep(.32,1.55,bands)*clamp(light.r*.42,0.,1.);
  let bottom=ground*(.86+.75*rays*smoothstep(0.,.7,depth))*mix(vec3f(.6,.52,.44),vec3f(1.),smoothstep(0.,.55,depth));
  // Red light goes first, so the sand turns green and then blue.
  let clear=exp(-max(depth,0.)*(1.5-.7*facing)*vec3f(.72,.23,.28));
  var body = mix(water,mix(vec3f(.008,.16,.159),bottom,clear),day*shallow);
  let sky = clamp(N.y*.5+.5,0.,1.);
  let lit = dot(N,sun);
  body *= sunlit*(.53+.21*sky+.46*lit+breeze*.52);
  let crest = smoothstep(.008,.13,lift)*max(0.,dot(-V,sun));
  body += vec3f(.012,.098,.100)*crest*sunlit*(.25+day);
  let fresnel=mix(.035+.89*pow(1.-facing,4.),.022+.978*pow(1.-facing,5.),closeWater);
  // Diffuse sky penetrates the upper water even at steep viewing angles.
  let scatter=vec3f(.006,.048,.054)*day*sunlit*(.26+.74*shallow)*facing;
  body+=scatter;
  body*=1.-closeWater*.70;
  let H = normalize(V+sun);
  let nh = max(0.,dot(N,H));
  let a2 = .0023+.009*smoothstep(35.,230.,d);
  let den = 1.+nh*nh*(a2-1.);
  let glint = a2/(3.14159*den*den);
  var waterLight=mix(body,mirror,min(1.,fresnel*reflections))+light*sunlit*glint*.043*smoothstep(0.,.16,lit);
  let edge=(1.-smoothstep(.02,.2+.12*sin(lap),depth))*step(0.,depth);
  let foam=wash*(.24+.55*smoothstep(.14,1.2,bands))+edge*smoothstep(.35,1.1,bands)*.6;
  waterLight=mix(waterLight,vec3f(.61,.77,.74)*sunlit,foam*day);
  return waterLight*(1.-clamp(.36*contact+disturbance.x,0.,.64))+day*sunlit*vec3f(.49,.66,.79)*disturbance.y;
}`);

export function waterNodes(
  u: Uniforms,
  wind: T.Texture,
  mirror: T.Texture,
  projection: T.Matrix4,
  shade: T.ShadowNode,
  moving: T.Texture,
  movingProjection: T.Matrix4,
  patchXY: T.Node<'vec2'> = positionGeometry.xy,
) {
  const material = new T.MeshBasicNodeMaterial();
  const seconds = uniform(0),
    ripples = uniform(1),
    reflections = uniform(1),
    daylight = uniform(1);
  const p = vec2(patchXY.x, patchXY.y.negate()).add(cameraPosition.xz);
  const displacement = wave(p, length(patchXY), seconds) as T.Node<'vec4'>;
  material.positionNode = vec3(p.x, p.y.negate(), displacement.z);
  const chop = varying(displacement);
  const site = positionWorld.xz;
  const eye = cameraPosition.sub(positionWorld);
  const d = length(eye);
  const mid = texture(wind, site.div(spans[0])).rg;
  const fine = texture(wind, site.div(spans[1])).ba;
  const breeze = texture(
    u.normalSampler.value,
    site.mul(vec2(0.004, 0.009)).add(seconds.mul(0.42).mul(vec2(0.004, 0.002))),
  ).rg.sub(0.5);
  const { wave: wake, close, contact, update: updateWakes, dispose } = otterNodes(u, seconds);
  const map = u.floorMap.value;
  const grid = shore(site, float(map.image.width)) as T.Node<'vec2'>;
  const bed = texture(map, grid).r.mul(25.5).sub(16);
  const depth = positionWorld.y.sub(
    mix(bed, -12, smoothstep(4650, 4868, max(site.x.abs(), site.y.abs()))),
  );
  const fetch = smoothstep(.1, 4, depth).mul(.51).add(.49);
  const slope = chop.xy.add(
    mid
      .add(fine)
      .mul(chop.w.sqrt())
      .add(breeze.mul(0.57).mul(smoothstep(35, 180, d)))
      .mul(ripples).mul(fetch),
  ).mul(close.mul(.65).oneMinus()).sub(wake.xy);
  const N = normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
  const projected = uniform(projection).mul(vec4(positionWorld, 1));
  // WebGPU's render target origin is at the upper left.
  const reflectionUV = projected.xy.div(projected.w).mul(vec2(0.5, -0.5)).add(0.5);
  const bend = N.xz.mul(float(0.55).div(max(d, 2)).add(0.043)).mul(vec2(0.67, -1.38));
  const local = N.xz.mul(vec2(.087, -.27)).mul(contact.mul(.76).oneMinus());
  const background = texture(mirror, reflectionUV.add(mix(bend, local, close))).rgb;
  const overlay = uniform(0);
  const launch = uniform(movingProjection).mul(vec4(positionWorld, 1));
  const movingUV = launch.xy.div(launch.w).mul(vec2(0.5, -0.5)).add(0.5).add(bend);
  const hull = texture(moving, movingUV);
  const reflected = background.mul(hull.a.mul(overlay).oneMinus()).add(hull.rgb.mul(overlay));
  const at = site.add(N.xz.mul(depth.clamp(0, 2)).mul(.68)).div(32);
  const drift = seconds.mul(vec2(.003, -.005));
  const bedDetail = u.bedDetail.value;
  const bands = texture(bedDetail, at.mul(1.7).add(drift)).a
    .add(texture(bedDetail, at.yx.mul(1.32).sub(drift)).a);
  const wash = texture(u.pileMask.value, site.add(vec2(96, 128)).div(192)).r;
  const sunlit = mix(0.32, 1, vec3(shade as unknown as T.Node<'vec3'>).x);
  material.colorNode = shading(
    normalize(eye),
    N,
    d,
    depth,
    breeze.x,
    chop.z,
    reflected,
    sunlit,
    uniform(u.waterColor.value as T.Color),
    uniform(u.sunDirection.value as T.Vector3),
    uniform(u.sunColor.value as T.Color),
    daylight,
    reflections, close, contact, wake.zw,
    // Two fixed layouts of the same bed meet in wide bands, which hides the repeat.
    mix(texture(bedDetail, at).rgb, texture(bedDetail, at.yx.mul(.71).add(.37)).rgb, smoothstep(-.3, .3, site.x.mul(.041).add(site.y.mul(.037).sin().mul(2)).sin())),
    bands, wash, seconds.mul(.7).add(site.dot(vec2(.21, .17))),
  ) as T.Node<'vec3'>;
  return {
    material,
    dispose,
    overlay,
    update() {
      updateWakes();
      seconds.value = u.seconds.value;
      ripples.value = u.ripples.value;
      reflections.value = u.reflections.value;
      daylight.value = u.daylight.value;
    },
  };
}

const clouds = wgslFn(`
fn harbourSky(ray: vec3f, horizon: vec3f, zenith: vec3f, sun: vec3f, glow: vec3f, strength: f32, coverage: f32) -> vec3f {
  let dir=normalize(ray);
  let d=max(0.,dot(dir,sun));
  let rgb=mix(horizon,zenith,smoothstep(-.05,.65,dir.y))+glow*strength*(.45*pow(d,32.)+1.4*pow(d,500.)+2.*smoothstep(.99984,.99992,d));
  var p=dir.xz/max(.035,dir.y)*1.15;
  p+=vec2f(skyField(p*2.1)*.29);
  let cloud=skyField(p)*.50+skyField(p*2.3)*.25+skyField(p*5.7)*.14+skyField(p*13.)*.07+skyField(p*37.)*.04;
  let bank=smoothstep(.46,.73,cloud+coverage)*smoothstep(.02,.16,dir.y);
  let vapour=mix(horizon*.87,mix(horizon,glow,.6)*1.32,smoothstep(.48,.67,cloud));
  return mix(rgb,vapour,bank*.91);
}
fn skyHash(p: vec2f) -> f32 {return fract(sin(dot(p,vec2f(96.4,187.5)))*43758.5453);}
fn skyField(p: vec2f) -> f32 {
  let i=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(skyHash(i),skyHash(i+vec2f(1,0)),f.x),mix(skyHash(i+vec2f(0,1)),skyHash(i+1.),f.x),f.y);
}`);

export function skyNodes(u: Uniforms) {
  const material = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false });
  const strength = uniform(1),
    coverage = uniform(0);
  material.colorNode = clouds(
    positionGeometry,
    uniform(u.horizon.value as T.Color),
    uniform(u.zenith.value as T.Color),
    uniform(u.sun.value as T.Vector3),
    uniform(u.glow.value as T.Color),
    strength,
    coverage,
  ) as T.Node<'vec3'>;
  return {
    material,
    update() {
      strength.value = u.strength.value;
      coverage.value = u.coverage.value;
    },
  };
}

const wash = wgslFn(`
fn wakeColour(point: vec2f, seconds: f32, brightness: f32) -> vec4f {
  let d=(1.-point.y)*58.;
  let w=max(0.,d-13.);
  let x=(point.x-.5)*(8.+w*.68);
  let p=vec2f(x,d-seconds*2.572);
  let foam=foamField(p*2.3)*.52+foamField(p*6.2)*.27+foamField(p*20.)*.21;
  let rail=abs(x)-min(2.02,sqrt(d)*.91)-w*.22+(foam-.5)*(.9+w*.055);
  let bow=exp(-abs(rail)*3.)*(1.-smoothstep(1.,10.,d))*.9;
  let waves=exp(-abs(rail)/(.23+.036*w))*.73;
  let wash=exp(-abs(x)/(.88+w*.049))*.88;
  var opacity=(bow+smoothstep(10.,14.,d)*(waves+wash))*(1.-smoothstep(15.,57.,d));
  opacity*=smoothstep(.27,.69,foam)*smoothstep(0.,.8,d);
  return vec4f(mix(vec3f(.14,.55,.59),vec3f(.96,1.,.99),smoothstep(.29,.72,foam))*brightness,opacity);
}
fn foamHash(p: vec2f) -> f32 {
  var a=fract(p.xyx*.1031);
  a+=vec3f(dot(a,a.yzx+33.33));
  return fract((a.x+a.y)*a.z);
}
fn foamField(p: vec2f) -> f32 {
  let i=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(foamHash(i),foamHash(i+vec2f(1,0)),f.x),mix(foamHash(i+vec2f(0,1)),foamHash(i+1.),f.x),f.y);
}`);

export function wakeNodes(u: Uniforms) {
  const material = new T.MeshBasicNodeMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const seconds = uniform(0),
    brightness = uniform(1);
  material.colorNode = wash(uv(), seconds, brightness) as T.Node<'vec4'>;
  return {
    material,
    update() {
      seconds.value = u.seconds.value;
      brightness.value = u.brightness.value;
    },
  };
}
