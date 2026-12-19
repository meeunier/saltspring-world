import * as T from 'three/webgpu';
import { cameraPosition, float, length, max, positionWorld, smoothstep, texture, uniform, vec2, wgslFn } from 'three/tsl';
import { segments, strokes, impactDuration, spread } from '../otter-wake';

// One row per swimmer. Reuse the WebGL track and impulse samples, including
// their world coordinates after the animal climbs back out.
const start = 2;
const kicks = start + segments + 1;
const width = kicks + strokes;
const wake = wgslFn(`
fn disturbance(p:vec2f, records:texture_2d<f32>, seconds:f32, caps:vec2f, ripple:vec2f,
    view:vec2f, detail:f32, activeCount:i32) -> vec4f {
  let footprint = length(fwidth(p));
  var slope = vec2f(0.);
  var shade = 0.;
  var wash = 0.;
  var froth = 0.;
  for(var i=0; i<activeCount; i++){
    let impact=textureLoad(records,vec2i(0,i),0);
    if(impact.z>=0. && impact.z<${impactDuration}){
      let delta=p-impact.xy;
      let r=length(delta);
      let age=impact.z;
      let band=(r-.07-.86*age+.28*caps.x+.09*ripple.y)/(.055+.049*age);
      let ring=exp(-abs(band+.34)*.79)*(1.-smoothstep(.12,${impactDuration},age));
      slope+=delta/max(.003,r)*ring*.22*sin(band*2.8+caps.y*4.);
      let boil=exp(-r*r/(.033+.3*age))*(1.-smoothstep(.09,1.25,age));
      slope+=boil*(ripple+caps)*2.1;
      froth+=boil*smoothstep(-.11,.14,caps.y-ripple.x);
      froth+=ring*.31*smoothstep(.035,.18,ripple.y+caps.x)*(1.-smoothstep(.12,.66,age));
    }
    let box=textureLoad(records,vec2i(1,i),0);
    if(any(p<box.xy) || any(p>box.zw)){continue;}
    var a=textureLoad(records,vec2i(${start},i),0);
    var edge=100.;
    var centre=100.;
    var radial=vec2f(0.);
    var source=vec2f(0.);
    var passage=vec2f(0.);
    var aft=vec2f(0.);
    for(var j=1; j<=${segments}; j++){
      let b=textureLoad(records,vec2i(${start}+j,i),0);
      let axis=b.xy-a.xy;
      let rel=p-a.xy;
      let len2=max(.000001,dot(axis,axis));
      let along=dot(rel,axis)/len2;
      let t=clamp(along,0.,1.);
      let dist=length(rel-axis*t);
      if(dist<centre){
        centre=dist;
        passage=mix(a.zw,b.zw,t);
        aft=axis*inverseSqrt(len2);
      }
      let dr=${spread}*(b.z-a.z);
      let across=length(rel-axis*along);
      let u=clamp(along+dr*across*inverseSqrt(max(.00000001,len2*(len2-dr*dr))),0.,1.);
      let emitter=mix(a,b,u);
      let delta=p-emitter.xy;
      let r=length(delta);
      let front=r-(.101+${spread}*emitter.z);
      if(front<edge){
        edge=front;
        radial=delta/max(.001,r);
        source=emitter.zw;
      }
      a=b;
    }
    if(edge>.67 && centre>1.35){continue;}
    let age=source.x;
    let width=.02+.031*sqrt(age);
    let rough=smoothstep(.035,.9,age);
    let q=(edge+(.018+.21*rough)*caps.x+(.024+.035*rough)*ripple.y)/width;
    let filterWidth=footprint/width;
    let strength=source.y/(1.+age*.89);
    let pulse=sin((seconds-age)*7.+f32(i)*2.25+ripple.y*4.);
    let band=exp(-abs(q)*.58);
    let ridge=q*exp(-q*q*1.21);
    let train=sin(5.1*q+1.8*age+caps.y*5.+rough*ripple.x*4.)*exp(-abs(q+1.85)*.69);
    let tilt=ridge*.29+train*.119*(1.-smoothstep(.28,1.24,filterWidth));
    let amplitude=strength*(.97+.23*pulse+ripple.x*2.3)*(1.-smoothstep(1.3,3.9,filterWidth));
    slope+=(radial*tilt+ripple*band*.7)*amplitude;
    shade+=strength*band*.28;
    let ageBehind=passage.x;
    let radius=.119+.131*sqrt(ageBehind);
    var churn=passage.y*smoothstep(.008,.21,ageBehind)*exp(-centre*centre/(radius*radius));
    let stroke=.75+.25*sin((seconds-ageBehind)*7.+f32(i)*2.25+ripple.x*4.);
    for(var j=0; j<${strokes}; j++){
      let kick=textureLoad(records,vec2i(${kicks}+j,i),0);
      let delta=p-kick.xy;
      let r=length(delta);
      let outer=.064+.38*kick.z;
      if(kick.w==0. || r>outer+.46){continue;}
      let direction=delta/max(.001,r);
      let lobe=dot(direction,aft*.6+vec2f(aft.y,-aft.x)*sign(kick.w)*.8);
      let power=abs(kick.w)*smoothstep(-.32,.86,lobe+caps.y*3.);
      let arc=(r-outer+.16*caps.x+.16*ripple.x)/(.036+.026*kick.z);
      let curl=sin(arc*2.85)*exp(-abs(arc)*.57)*power;
      slope+=direction*curl*.093*(1.-smoothstep(.018,.08,footprint));
      churn+=.37*abs(kick.w)*exp(-r*r/(.022+.095*kick.z));
    }
    slope+=(ripple*1.45+caps*1.06)*churn*stroke;
    wash+=churn*stroke;
  }
  let glint=dot(slope,view);
  let streak=clamp(1.+caps.y*5.+ripple.x*3.,.2,1.9);
  let gleam=pow(max(0.,glint+.48*length(slope)),1.69)*streak*(1.-detail*.91);
  return vec4f(slope, shade+wash*.23+max(0.,-glint)*1.8,
      gleam*1.91+wash*(.009+max(0.,ripple.x)*.31)+froth);
}`);

export function otterNodes(u: T.ShaderMaterial['uniforms'], seconds: T.Node<'float'>) {
  const count = u.impacts.value.length;
  const data = new Float32Array(width * count * 4);
  const map = new T.DataTexture(data, width, count, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  const rows: T.Vector4[][] = Array.from({ length: count }, (_, i) => [
    u.impacts.value[i], u.bounds.value[i],
    ...u.tracks.value.slice(i * (segments + 1), (i + 1) * (segments + 1)),
    ...u.kicks.value.slice(i * strokes, (i + 1) * strokes),
  ]);
  const active = uniform(0, 'int');
  const p = positionWorld.xz;
  const eye = cameraPosition.sub(positionWorld);
  const detail = smoothstep(1.7, 5, length(eye)).oneMinus();
  let close: T.Node<'float'> = float(0), contact: T.Node<'float'> = float(0);
  for (let i = 0; i < count; i++) {
    const range = length(p.sub(uniform(u.jaws.value[i] as T.Vector3).xz));
    const swim = uniform(rows[i][0]).w;
    close = max(close, swim.mul(detail).mul(smoothstep(.65, 3.5, range).oneMinus()));
    contact = max(contact, swim.mul(smoothstep(.045, .115, range).oneMinus()));
  }
  const caps = texture(u.normalSampler.value, p.mul(vec2(.17,.64)).add(seconds.mul(vec2(.013,-.069)))).rg.sub(.5);
  const ripple = texture(u.normalSampler.value, p.mul(vec2(.41,1.27)).add(seconds.mul(vec2(-.018,.095)))).rg.sub(.5);
  const wave = wake(p, texture(map), seconds, caps, ripple, eye.normalize().xz, detail, active) as T.Node<'vec4'>;
  return {
    wave, close, contact,
    update() {
      active.value = rows.some(([impact, box]) => box.x <= box.z || (impact.z >= 0 && impact.z < impactDuration)) ? count : 0;
      if (!active.value) return;
      let at = 0;
      for (const row of rows) for (const point of row) {
        point.toArray(data, at);
        at += 4;
      }
      map.needsUpdate = true;
    },
    dispose() { map.dispose(); },
  };
}
