import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  float,
  normalWorld,
  output,
  positionGeometry,
  positionWorld,
  reflect,
  texture,
  uniform,
  varying,
  vec4,
  wgslFn,
} from 'three/tsl';
import type { Finish } from './bindings';

// Surface codes, deck seams and the baked light-space mask come from the
// Fishing boat model. Keep its metre coordinates independent of the berth.
const weather = wgslFn(`
fn paintBoat(p:vec3f,code:f32,base:vec3f)->vec4f{
  var colour=base;
  let deckSeam=caulk(p.x*5.8);
  let aftSeam=caulk(p.x*6.5);
      var uv:vec2f=vec2f(p.z+.48*p.x,p.y+.08*p.x);
      var salt:f32=mottling(uv*vec2f(11.,2.4))*.56+mottling(uv*vec2f(39.,3.7))*.44;
      var scuff:f32=mottling(uv*vec2f(41.,36.));
      var seam:f32=caulk((p.y-.010*pow(max(0.,p.z+2.4),2.)-.0029*p.z*p.z)*7.67);
      var grain:f32=mottling(uv*vec2f(3.2,143.)+1.6*salt);
      var rough:f32=.59;
      var occlusion:f32=1.;
      var k:i32=i32(code+.5);
      if(k==1) {
        var foot:f32=smoothstep(.09,.82,p.y-.26*salt);
        var wale:f32=.673+.0091*pow(max(0.,p.z+3.5),2.);
        occlusion*=1.-.34*exp(-abs(p.y-wale)*15.)*(1.-smoothstep(3.5,4.6,p.z));
        colour*=mix(vec3f(.52,.61,.57),vec3f(1.),foot)
          *(1.09-.17*salt-.13*seam+.05*(grain-.5));
        colour*=vec3f(1.)-vec3f(.03,.115,.148)*smoothstep(.68,.89,salt);
        rough=.44+.23*scuff;
      } else if(k==2) {
        var timber:f32=mottling(vec2f(p.y*3.,(p.z+p.x)*84.+salt));
        colour*=(.56+.47*grain+.41*timber+.21*salt);
        colour+=vec3f(.093,.068,.034)*smoothstep(.71,.95,scuff);
        rough=.31+.24*grain;
      } else if(k==3) {
        colour*=.8+.32*scuff+.08*grain;
        colour*=mix(vec3f(1.),vec3f(.9,.52,.29),smoothstep(.72,.88,salt)*.53);
        rough=.225+.22*salt;
      } else if(k==5) {
        occlusion*=1.-.52*contact(p.xz-vec2f(-.81,-.5),vec2f(.55,1.72),.33);
        occlusion*=1.-.48*contact(p.xz-vec2f(.818,-1.1),vec2f(.24,.78),.24);
        occlusion*=1.-.33*contact(p.xz-vec2f(-.64,3.33),vec2f(.10),.29);
        occlusion*=1.-.22*smoothstep(1.38,1.68,length(vec2f(p.x,max(0.,p.z-4.066))));
        colour*=1.02-.06*deckSeam-.12*salt;
      } else if(k==6) {
        occlusion*=.54+.33*smoothstep(0.,.34,abs(p.z+2.68));
        colour*=1.-.16*aftSeam-.14*scuff;
      } else {
        colour*=1.045-.115*salt;
      }
      if((k==0 || k==4) && p.y<3.925 && p.y>1.1 && abs(p.x)<1.8 && p.z> -2.79 && p.z<5.9) {
        occlusion*=1.-.48*smoothstep(3.39,3.931,p.y);
        occlusion*=.64+.36*smoothstep(1.23,2.04,p.y);
        occlusion*=1.-.39*exp(-6.*abs(length(p.zy-vec2f(.009,2.96))-.377))*step(1.49,abs(p.x))*step(abs(p.x),1.64);
      }
      if(p.z< -2.6 && p.y<1.7 && k!=1){occlusion*=.65+.35*smoothstep(1.08,1.57,p.y);}
      if(k==0 && p.y>4.06 && p.y<4.77){occlusion*=1.-.14*smoothstep(4.47,4.77,p.y);}
  return vec4f(colour*occlusion,select(rough,.135,k==4 || k==7));
}
fn deckHash(a:vec2f)->f32{
  var b=fract(a.xyx*vec3f(.1031,.11369,.13787));
  b+=vec3f(dot(b,b.yzx+19.19));
  return fract((b.x+b.y)*b.z);
}
fn mottling(p:vec2f)->f32{
  let a=floor(p);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  return mix(mix(deckHash(a),deckHash(a+vec2f(1.,0.)),f.x),mix(deckHash(a+vec2f(0.,1.)),deckHash(a+1.),f.x),f.y);
}
fn contact(p:vec2f,halfSize:vec2f,w:f32)->f32{
  return 1.-smoothstep(0.,w,length(max(abs(p)-halfSize,vec2f(0.))));
}
fn caulk(phase:f32)->f32{
  let f=fwidth(phase);
  return (1.-smoothstep(.006,.028+.46*f,abs(fract(phase)-.5)))*(1.-smoothstep(.21,.77,f));
}`);
const mirror = wgslFn(`
fn boatGlass(p:vec3f,code:f32,v:vec3f,depth:texture_2d<f32>,lit:vec3f,ray:vec3f,glare:f32,day:f32)->vec3f{
  let slope=cross(dpdx(v),dpdy(v));
  let grad=clamp(-slope.xy*sign(slope.z)/max(.000001,abs(slope.z)),vec2f(-4.),vec2f(4.));
  let pixel=(v.xy+vec2f(10.,6.))*.05*768.-.5;
  var total=0.;var shade=0.;
  for(var y=-1;y<=2;y++){for(var x=-1;x<=2;x++){
    let delta=vec2f(f32(x),f32(y))-fract(pixel);
    let weight=max(0.,1.75-length(delta));
    let z=dot(textureLoad(depth,vec2i(round(pixel+delta)),0).rg,vec2f(65280.,255.))/2048.-10.;
    shade+=weight*smoothstep(.013,.043,z-(v.z+dot(delta,grad)*(20./768.)));
    total+=weight;
  }}
  var colour=lit*(1.-.84*shade/total*smoothstep(.25,.9,day));
  let profile=.019+.042*sin(13.*ray.x+ray.z*4.)+.074*mottling(ray.xz*33.);
  let u=vec2f(p.z+.48*p.x,p.y+.08*p.x);
  let bank=ray.y+.44+.26*(p.y-3.28)+.019*mottling(u*24.);
  let sky=smoothstep(profile-.038,profile+.021,bank);
  let mirrored=mix(mix(vec3f(.019,.095,.112),vec3f(.021,.047,.046),smoothstep(-.07,0.,ray.y)),vec3f(.32,.59,.74)-.21*max(0.,ray.y),sky);
  let k=i32(code+.5);
  if(k==4||k==7){
    let fade=select(.27+.68*glare,.94,k==7);
    let tint=select(.29+.56*smoothstep(2.61,3.90,p.y),1.,k==7);
    colour=colour*.34+day*tint*fade*mirrored;
    if(k==4){
      let sill=smoothstep(2.86,3.09,p.y)*(1.-smoothstep(3.58,3.83,p.y));
      let salt=mottling(u*vec2f(11.,2.4))*.56+mottling(u*vec2f(39.,3.7))*.44;
      colour*=.72+.28*sill;
      colour+=day*(vec3f(.027,.016,.009)*salt+vec3f(.047,.075,.097)*mottling(ray.xz*9.)*sill);
    }
  }else if(k==3||k==2){colour+=mirrored*day*select(.034,.19,k==3)*(.41+glare);}
  else if(k==1){colour+=vec3f(.012,.04,.042)*day*exp(-1.7*p.y);}
  return colour;
}`);

export function trawler(
  mat: T.MeshStandardNodeMaterial,
  s: Extract<Finish, { type: 'trawler' }>,
  sun: T.DirectionalLight,
) {
  const p = varying(positionGeometry),
    id = attribute('finish', 'float');
  const paint = weather(p, id, attribute('color', 'vec3')) as T.Node<'vec4'>;
  mat.vertexColors = false;
  mat.colorNode = paint.rgb;
  mat.roughnessNode = paint.a;
  mat.metalnessNode = id.sub(3).abs().lessThan(0.5).select(0.27, 0);
  const view = cameraPosition.sub(positionWorld).normalize();
  const day = uniform(1).onRenderUpdate(() => T.MathUtils.clamp(sun.intensity * sun.color.b * 0.94, 0.03, 1));
  const glass = mirror(
    p,
    id,
    uniform(s.projection).mul(p),
    texture(s.shadeMap),
    output.rgb,
    reflect(view.negate(), normalWorld),
    view.dot(normalWorld).abs().oneMinus().pow(3),
    day,
  ) as T.Node<'vec3'>;
  mat.outputNode = vec4(glass, output.a);
}
