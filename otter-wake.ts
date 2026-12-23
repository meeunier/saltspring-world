import * as T from 'three';

// Reconstruct the recent track from the same arc-length parameter as the
// animation. This also works on the first frame after a camera change.
const interval = 0.22;
export const paddleRate = 9;
export const hindPhase = 2.5;
const strokePeriod = Math.PI / paddleRate;
const strokeStart = (Math.PI - hindPhase) / paddleRate;
export const strokes = 7;
export const segments = 16;
export const impactDuration = 2.4;
export const lifetime = segments * interval;
export const spread = 0.44; // outward travel in metres per second

export type SwimTrack = {
  curve: T.CatmullRomCurve3;
  duration: number;
  elapsed: number;
  phase: number;
};

export function createWake() {
  const swimmer = new T.Vector4();
  const impact = new T.Vector4(0, 0, -1, 0);
  const jaw = new T.Vector3();
  const trail = Array.from({ length: segments + 1 }, () => new T.Vector4());
  const kicks = Array.from({ length: strokes }, () => new T.Vector4());
  const bounds = new T.Vector4();
  const p = new T.Vector3(),
    heading = new T.Vector3();

  function clear() {
    bounds.set(1, 1, -1, -1);
  }
  clear();

  function trace(track: SwimTrack | undefined, seconds: number) {
    if (!track || track.elapsed <= 0.32 || track.elapsed >= track.duration + lifetime) {
      clear();
      return;
    }
    const { curve, duration, elapsed } = track;
    // Remember the point where the hind feet pushed, even when the
    // swimmer has turned or left the water. Alternate at the same phase
    // as the skinned hind paws, at the end of the backward sweep.
    const newest = Math.min(duration, elapsed);
    const origin = seconds - elapsed + track.phase - strokeStart;
    const last = Math.floor((origin + newest) / strokePeriod);
    for (let i = 0; i < strokes; i++) {
      const beat = last - i;
      const t = beat * strokePeriod - origin;
      const age = Math.max(0, elapsed - t);
      const u = T.MathUtils.clamp(t / duration, 0, 1);
      curve.getPointAt(u, p);
      curve.getTangentAt(u, heading);
      const side = beat % 2 === 0 ? 0.104 : -0.104;
      const strength =
        T.MathUtils.smoothstep(t, 0.43, 0.8) *
        T.MathUtils.smoothstep(age, 0, 0.12) *
        (1 - T.MathUtils.smoothstep(age, 0.15, 1.98));
      kicks[i].set(
        p.x - 0.4 * heading.x - side * heading.z,
        p.z - 0.4 * heading.z + side * heading.x,
        age,
        Math.sign(side) * strength,
      );
    }
    bounds.set(Infinity, Infinity, -Infinity, -Infinity);
    const oldest = Math.max(0.32, elapsed - lifetime);
    for (let i = 0; i <= segments; i++) {
      const t = T.MathUtils.lerp(newest, oldest, i / segments);
      const age = Math.max(0, elapsed - t);
      const u = t / duration;
      curve.getPointAt(u, p);
      curve.getTangentAt(u, heading);
      p.addScaledVector(heading, 0.45);
      // Follow small head turns at the bow without swinging the older wake.
      const follow = (1 - T.MathUtils.smoothstep(age, 0, 0.32)) * impact.w;
      const x = T.MathUtils.lerp(p.x, jaw.x, follow);
      const z = T.MathUtils.lerp(p.z, jaw.z, follow);
      const strength =
        T.MathUtils.smoothstep(t, 0.32, 0.65) * (1 - T.MathUtils.smoothstep(age, 0.32, lifetime));
      trail[i].set(x, z, age, strength);
      const reach = 1.25 + spread * age;
      bounds.x = Math.min(bounds.x, x - reach);
      bounds.y = Math.min(bounds.y, z - reach);
      bounds.z = Math.max(bounds.z, x + reach);
      bounds.w = Math.max(bounds.w, z + reach);
    }
  }
  return { swimmer, impact, jaw, trail, kicks, bounds, trace, clear };
}
export type Wake = ReturnType<typeof createWake>;

// A sample emits a circular wave. The envelope of the expanding circles
// bends with the course and widens after the otter leaves the water.
export const wakeShader = `
  uniform vec4 tracks[WAKE_COUNT * ${segments + 1}];
  uniform vec4 kicks[WAKE_COUNT * ${strokes}];
  uniform vec4 bounds[WAKE_COUNT];
  uniform float seconds;
  const float travel = ${spread};

  void disturb(int i, vec2 p, vec2 caps, vec2 ripple, float footprint,
               inout vec2 slope, inout float wash, inout float shadow){
    vec4 box=bounds[i];
    if(any(lessThan(p,box.xy)) || any(greaterThan(p,box.zw))) return;

    float edge=100., centre=100.;
    vec2 radial=vec2(0.), source=vec2(0.), passage=vec2(0.);

    vec2 aft=vec2(0.);
    vec4 a=tracks[i*${segments + 1}];
    for(int j=1;j<=${segments};j++){
      vec4 b=tracks[i*${segments + 1}+j];
      vec2 axis=b.xy-a.xy, rel=p-a.xy;
      float len2=max(.000001,dot(axis,axis));
      float along=dot(rel,axis)/len2;
      float t=clamp(along,0.,1.);
      float dist=length(rel-axis*t);
      if(dist<centre){
        centre=dist;
        passage=mix(a.zw,b.zw,t);
        aft=axis*inversesqrt(len2);

      }
      // Minimize distance minus radius along the segment, including
      // the extra propagation time at its older end.
      float dr=travel*(b.z-a.z);
      float across=length(rel-axis*along);
      float u=clamp(along+dr*across*inversesqrt(max(.00000001,len2*(len2-dr*dr))),0.,1.);
      vec4 emitter=mix(a,b,u);
      vec2 delta=p-emitter.xy;
      float r=length(delta);
      float front=r-(.101+travel*emitter.z);
      if(front<edge){
        edge=front;
        radial=delta/max(.001,r);
        source=emitter.zw;
      }
      a=b;
    }

    if(edge>.67 && centre>1.35) return;
    // A smooth pressure ridge, with shorter, fainter ripples running
    // down its inside face. Resolve the smallest ripples only up close.
    float age=source.x;
    // Explicit LOD keeps sampling stable at the edge of a wake, where
    // neighbouring fragments may already have left this branch.
    float lod=max(0.,log2(max(.001,footprint)*128.));
    vec2 wind=textureLod(normalSampler,p*vec2(.57,.71)+seconds*vec2(.013,-.021),lod).rg-.5;
    vec2 eddy=textureLod(normalSampler,p*1.28+wind*.044-seconds*vec2(.019,.008),lod+1.).rg-.5;
    float width=.02+.031*sqrt(age);
    float rough=smoothstep(.035,.9,age);
    float q=(edge+(.018+.21*rough)*caps.x+(.024+.035*rough)*ripple.y)/width;
    float filterWidth=footprint/width;
    float strength=source.y/(1.+age*.89);
    float pulse=sin((seconds-age)*7.+float(i)*2.25+wind.y*4.);
    float band=exp(-abs(q)*.58);
    float ridge=q*exp(-q*q*1.21);
    float train=sin(5.1*q+1.8*age+caps.y*5.+rough*wind.x*4.)*exp(-abs(q+1.85)*.69);
    float tilt=ridge*.29+train*.119*(1.-smoothstep(.28,1.24,filterWidth));
    float amplitude=strength*(.97+.23*pulse+wind.x*2.3)*(1.-smoothstep(1.3,3.9,filterWidth));
    slope+=(radial*tilt+eddy*band*.7)*amplitude;
    shadow+=strength*band*.28;

    // Each stroke leaves a broken arc inside the bow ridge. Phase is
    // measured at the passing swimmer, so older ripples expand in place.
    float behind=passage.x;
    float radius=.119+.131*sqrt(behind);
    float churn=passage.y*smoothstep(.008,.21,behind)*exp(-centre*centre/(radius*radius));
    float strokeTime=(seconds-behind)*7.+float(i)*2.25;
    float stroke=.75+.25*sin(strokeTime+wind.x*4.);
    for(int j=0;j<${strokes};j++){
      vec4 kick=kicks[i*${strokes}+j];
      vec2 delta=p-kick.xy;
      float r=length(delta);
      float outer=.064+.38*kick.z;
      if(kick.w!=0. && r<=outer+.46){
        vec2 direction=delta/max(.001,r);
        float lobe=dot(direction,aft*.6+vec2(aft.y,-aft.x)*sign(kick.w)*.8);
        float power=abs(kick.w)*smoothstep(-.32,.86,lobe+caps.y*3.);
        float arc=(r-outer+.16*caps.x+.099*wind.y+.061*ripple.x)/(.036+.026*kick.z);
        float curl=sin(arc*2.85)*exp(-abs(arc)*.57)*power;
        slope+=direction*curl*.093*(1.-smoothstep(.018,.08,footprint));
        churn+=.37*abs(kick.w)*exp(-r*r/(.022+.095*kick.z));
      }
    }
    slope+=(eddy*1.45+wind*1.06)*churn*stroke;
    wash+=churn*stroke;
  }

  float froth=0., contact=0., closeWater=0., churn=0., shade=0., detail=0.;
  vec2 slopes=vec2(0.);
  // Most of the bay has no otter. Leave before the wave trains are traced.
  bool besideOtter(vec2 p){
    for(int i=0;i<WAKE_COUNT;i++){
      vec4 box=bounds[i], impact=impacts[i];
      if(all(greaterThanEqual(p,box.xy)) && all(lessThanEqual(p,box.zw))) return true;
      if(impact.w>0. && length(p-jaws[i].xz)<3.5) return true;
      if(impact.z>=0. && length(p-impact.xy)<5.) return true;
    }
    return false;
  }
  void otterWater(vec2 point, vec2 caps, vec2 ripple, float d){
      float footprint=length(fwidth(point));
      if(!besideOtter(point)) return;
      detail=1.-smoothstep(1.7,5.,d);
      for(int i=0;i<WAKE_COUNT;i++){
        vec4 impact=impacts[i];
        float range=length(point-jaws[i].xz);
        closeWater=max(closeWater,impact.w*detail*(1.-smoothstep(.65,3.5,range)));
        contact=max(contact,impact.w*(1.-smoothstep(.045,.115,range)));
        disturb(i,point,caps,ripple,footprint,slopes,churn,shade);
        if(impact.z>=0. && impact.z<${impactDuration}){
          vec2 radial=point-impact.xy;
          float r=length(radial), age=impact.z;
          float radius=.07+.86*age;
          float band=(r-radius+.28*caps.x+.09*ripple.y)/(.055+.049*age);
          float ring=exp(-abs(band+.34)*.79)*(1.-smoothstep(.12,${impactDuration},age));
          slopes+=radial/max(.003,r)*ring*.22*sin(band*2.8+caps.y*4.);
          float boil=exp(-r*r/(.033+.3*age))*(1.-smoothstep(.09,1.25,age));
          slopes+=boil*(ripple+caps)*2.1;
          froth+=boil*smoothstep(-.11,.14,caps.y-ripple.x);
          froth+=ring*.31*smoothstep(.035,.18,ripple.y+caps.x)*(1.-smoothstep(.12,.66,age));
        }
      }

  }
  vec3 otterLight(vec3 outgoingLight, vec2 view, float lit, vec2 caps, vec2 ripple){
    // The alternating bright and dark slopes reflect the sky and hulls.
    // Small bubbles only catch the light in the churn behind the body.
    float glint=dot(slopes,view);
    float reflectedSky=max(0.,glint+.48*length(slopes));
    float streak=clamp(1.+caps.y*5.+ripple.x*3.,.2,1.9);
    float glimmer=pow(reflectedSky,1.69)*streak*(1.-detail*.91);
    outgoingLight*=1.-clamp(.36*contact+shade+churn*.23+max(0.,-glint)*1.8,0.,.64);
    outgoingLight+=lit*vec3(.49,.66,.79)*(glimmer*1.91+churn*(.009+max(0.,ripple.x)*.31));

    return mix(outgoingLight,vec3(.69,.88,.9)*(.12+.88*lit),clamp(froth,0.,.93));
  }
`;
