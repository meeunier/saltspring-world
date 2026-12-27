// Dry materials only. Height is peak-to-valley relief in metres, roughness
// is the perceptual range from sheltered recesses to worn high points.
// Artistic estimates for the miniature, shared by WebGL and WebGPU. The mixed
// Village_shops mesh holds trim, stock and lamps, so it keeps its plain finish.
type Dry = { height: number; smooth: number; rough: number };
const dry: Record<string, Dry> = {
  rock: { height: 0.008, smooth: 0.76, rough: 0.98 },
  roof: { height: 0.007, smooth: 0.53, rough: 0.84 },
  wood: { height: 0, smooth: 0.48, rough: 0.86 },
};
dry.wood_vertical = dry.wood;
export const dryFinish = (kind: string): Dry | undefined => dry[kind];

// The wear itself is written once, in the part of GLSL that wgsl() translates.
export const wgsl = (code: string) =>
  code
    .replace(/^(\w+) (\w+)\((.*)\)\{$/gm, (_, type, name, args) =>
      `fn ${name}(${args.replace(/(\w+) (\w+)/g, '$2:$1')})->${type}{`)
    .replace(/vec3 way\[(\d+)\]=vec3\[\d+\]/, 'var way=array<vec3,$1>')
    .replace(/\b(float|int|vec\d) (\w+)=/g, 'var $2=')
    .replace(/\bvec(\d)\b/g, 'vec$1f')
    .replace(/\bfloat\b/g, 'f32');

// Pale lichen grows on the tops of boulders. Sun fades roofs and paint in broad patches.
export const weather = (kind: string) => `
vec3 weather(vec3 col,float grain,vec3 broad,float up){${kind === 'rock' ? `
  float lichen=smoothstep(.02,.13,broad.r+.4*broad.b)*smoothstep(.16,.34,grain)*(.35+.65*up);
  return mix(col*(1.+2.2*broad.b),vec3(.35,.36,.3)*(.35+1.5*grain),.35*lichen);` : `
  float faded=smoothstep(-.03,.14,broad.r);
  return mix(col,vec3(1.2*dot(col,vec3(.3,.59,.11))),.3*faded)*(1.+1.4*broad.b);`}
}`;

// Slow noise in x and y, then the change in x over 12 cm each way. Close up, a
// screen derivative of the 8-bit texture is mostly rounding error. The caller sets
// footprint, so this can wait inside a branch until someone is near enough to see.
export const drift = `
vec4 drift(sampler2D map,vec2 p){
  mat2 reach=footprint*.0173;
  vec2 n=textureGrad(map,p*.0173,reach[0],reach[1]).rg;
  return vec4(n-.5,textureGrad(map,(p+vec2(.12,0.))*.0173,reach[0],reach[1]).r-n.r,textureGrad(map,(p+vec2(0.,.12))*.0173,reach[0],reach[1]).r-n.r);
}`;

// Tar seals the older cracks in thin wandering lines, 4 cm wide at most. Dividing
// by the slope of the noise keeps that width. Where it flattens the line would
// kink, so the seal thins out there and towards both ends. Tyres polish two strips
// in each lane and leave the crown darker.
export const tarmac = `
float crackSeal(vec4 wander,float pixel){
  float slope=length(wander.zw);
  float age=smoothstep(0.,.16,wander.y)*smoothstep(.002,.006,slope);
  float width=.019*abs(wander.x)/max(slope,1.e-4);
  return age*(1.-smoothstep(.003*age,.003*age+.004+pixel*.02,width))*(1.-smoothstep(.06,.4,pixel));
}
float tyres(float centre){
  vec2 strip=(vec2(centre)-vec2(.25,.66))/.1;
  return exp(-strip.x*strip.x)+exp(-strip.y*strip.y);
}
vec3 tarmac(vec3 tone,float stone,float tracks,float drive,float seal,vec3 grain){
  vec3 worn=tone*(1.+drive*(.15*tracks*(.7+grain.g)-.05));
  worn*=.62+.38*pow(stone,1.35)*(1.+.3*smoothstep(1.25,1.9,stone));
  return mix(worn,vec3(.032,.033,.035),seal*.55);
}`;

// Morningside Road, the junction and Fulford–Ganges Road from fulford/coast.py,
// each with half its paved width, in metres from the harbour origin.
const way = [
  [156, 169], [135, 156], [127, 151], [106, 134], [85, 117], [65, 100], [71, 91], [94, 64],
  [112, 42], [118, 27.8], [121, 20], [126, 4], [128, -20.5], [125, -41], [119, -55], [113, -70],
].map(([x, z], i) => `vec3(${x},${z},${i < 5 ? 3.25 : 4.3})`);

// Lane paint wears off the stones. The tracks come and go, and fade out before
// the junction and both ends of the line above, where the paving carries on.
export const harbourRoad = `
vec3 harbourRoad(vec2 p,vec3 paint,vec3 tone,vec3 speck,float stone,vec4 wander,float pixel){
  vec3 way[${way.length}]=vec3[${way.length}](${way});
  float centre=9.;
  for(int i=0;i<${way.length - 1};i++){
    vec2 a=p-way[i].xy;
    vec2 dir=way[i+1].xy-way[i].xy;
    centre=min(centre,length(a-dir*clamp(dot(a,dir)/dot(dir,dir),0.,1.))/way[i].z);
  }
  float open=min(length(p-vec2(65.,100.)),min(length(p-way[0].xy),length(p-way[${way.length - 1}].xy)));
  float drive=(1.-smoothstep(.85,1.01,centre))*smoothstep(7.,14.,open);
  float tracks=2.8*tyres(centre)*smoothstep(-.2,.15,wander.x+.4*wander.y);
  vec3 worn=tarmac(vec3(.14,.14,.137)*(1.+.7*tone.r+.5*tone.g+.2*speck.g),stone,tracks,drive,crackSeal(wander,pixel),vec3(0.));
  float bare=(1.-smoothstep(.05,.16,max(paint.r,paint.g)-paint.b))*(1.-smoothstep(.3,.5,paint.r));
  float rubbed=smoothstep(.6,1.1,stone+.8*speck.g+tone.r);
  return mix(mix(worn,paint*(.62+.5*smoothstep(.4,1.,stone)),.3+.7*rubbed),worn,bare);
}`;
