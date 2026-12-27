import * as T from 'three/webgpu';
import { waterline } from './bindings';
import {
  attribute,
  uniform,
  mix,
  positionWorld,
  positionView,
  texture,
  uv,
  smoothstep,
  vec2,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl';
import { tarmac, wgsl } from '../island/finishes';
import { pigment } from '../pigment';
import { cellSize, type Network } from '../roads/network';
import { aggregate, drift, relief } from './relief';

// The same segment buckets as roads/surface.ts. Integer loads preserve exact
// indices on adapters that cannot filter float32 textures. Up close, streets and
// painted lots share the photographed aggregate and wear of the WebGL version,
// without its leaves. Alpha is the height of the stones.
const streets = wgslFn(`
fn streetColour(p:vec2f,base:vec3f,grain:vec3f,fleck:vec3f,grid:vec4f,roads:texture_2d<f32>,near:f32,stone:f32,wander:vec4f,lot:f32) -> vec4f {
  let pixel=max(length(dpdx(p)),length(dpdy(p)));
  let cell=vec2i(floor(p/${cellSize}.))-vec2i(grid.xy);
  let laid=near*lot;
  let bay=tarmac(vec3f(.176,.173,.165)*(1.+.5*grain.r+.3*grain.g+.16*fleck.g),stone,0.,0.,0.,grain);
  let ground=mix(base,mix(base*(.55+.45*stone),bay,.72),laid*step(dot(base,vec3f(.333)),.5));
  if(any(cell<vec2i(0)) || any(cell>=vec2i(grid.zw))){return vec4f(ground,laid*stone);}
  let bucket=roadEntry(roads,cell.y*i32(grid.z)+cell.x).xy;
  var centre=0.;var edge=100.;var axis=100.;var junction=100.;var kind=0.;var paved=100.;var crossing=0.;
  let aa=clamp(pixel*.56,.018,1.2);
  for(var i=0;i<i32(bucket.y);i++){
    let index=i32(bucket.x)+2*i;
    let ends=roadEntry(roads,index);
    let profile=roadEntry(roads,index+1);
    let a=p-ends.xy;let dir=ends.zw-ends.xy;
    if(profile.z==0.){junction=min(junction,length(a)-profile.x);continue;}
    let t=clamp(dot(a,dir)/dot(dir,dir),0.,1.);
    let delta=a-t*dir;
    let dist=length(delta);
    if(profile.z<0.){
      let bar=abs(fract(t*round(length(dir)/1.03))-.5);
      let paint=(1.-smoothstep(.23-aa,.23+aa,bar))*(1.-smoothstep(profile.x-aa,profile.x+aa,dist));
      crossing=max(crossing,paint*(1.-smoothstep(.25,1.,pixel)));
      junction=min(junction,dist-profile.x-.65);
      continue;
    }
    let d=dist-mix(profile.x,profile.y,t);
    if(profile.z>1.){paved=min(paved,d);}
    if(d<edge){edge=d;kind=profile.z;centre=dist/max(1.,dist-d);}
    if(profile.z==3.){axis=min(axis,length(delta-normalize(vec2f(-dir.y,dir.x))*profile.w*(1.-t)));}
  }
  if(edge>2.5){return vec4f(ground,laid*stone);}
  let n=grain.r+.48*fleck.b;
  let drive=(1.-step(1.5,kind))*smoothstep(0.,1.7,paved-edge);
  let margin=mix(.75,.37,drive)+.45*n;
  let gravel=vec3f(.346,.302,.225)*(1.+.6*fleck.r+.54*grain.g)*mix(1.,.3+.6*stone,near);
  let lip=edge+.085*n;
  let verge=mix(gravel,ground,smoothstep(margin-aa-.2,margin+aa+.2,lip));
  var tar=mix(vec3f(.166,.166,.16),vec3f(.258,.245,.218),drive);
  tar*=1.+.31*grain.r+.43*fleck.b+.26*fleck.g;
  tar*=1.-.19*smoothstep(-.46,-.03,edge);
  let worn=mix(vec3f(.128,.129,.128),vec3f(.186,.180,.166),drive)*(1.+.42*grain.r+.2*grain.g+.12*fleck.g);
  tar=mix(tar,tarmac(worn,stone,tyres(centre),1.-drive,crackSeal(wander,pixel),grain),near);
  let rubbed=mix(1.,smoothstep(.36,.92,stone+.5*fleck.g+.55*grain.b),near*.72);
  let stripe=1.-smoothstep(.073-aa,.073+aa,axis);
  let edgeLine=1.-smoothstep(.054-aa,.054+aa,abs(edge+.59));
  let fade=smoothstep(-.35,.45,junction)*(1.-smoothstep(.15,1.4,pixel))*(.84+.36*n)*rubbed;
  tar=mix(tar,vec3f(.78,.51,.135),stripe*fade);
  tar=mix(tar,vec3f(.8,.77,.65),edgeLine*step(2.5,kind)*fade);
  tar=mix(tar,vec3f(.71,.68,.57),crossing*(.86+.35*n)*rubbed);
  let cover=smoothstep(-aa,aa,lip);
  return vec4f(mix(tar,verge,cover),stone*mix(near,laid,cover));
}
fn roadEntry(roads:texture_2d<f32>,i:i32)->vec4f {
  return textureLoad(roads,vec2i(i%512,i/512),0);
}${wgsl(tarmac)}`);

const lawn = wgslFn(`
fn villageGround(p:vec2f,d:f32,base:vec3f,tufts:vec3f,blade:vec3f,fine:vec3f,street:vec4f,litter:vec3f,grass:f32)->vec4f{
  let path=mix(street.a,smoothstep(.20,.76,street.a+fine.g*.23+fine.b*.11),grass);
  let hue=tufts.r*.72+tufts.b*.36+fine.r*.26;
  var turf=mix(vec3f(.72,.91,.77),vec3f(1.33,1.07,1.),.5+hue);
  turf*=1.+.36*tufts.g+.32*fine.g+.32*fine.b+.93*(blade.r-.47);
  turf+=vec3f(.65,.37,.11)*blade.b;
  var col=mix(base*mix(vec3f(1.),turf,grass),street.rgb*(1.+.25*fine.g+.4*(blade.g-.5)),path);
  let field=length((p+vec2f(92.,373.))*vec2f(1.12,.88));
  if (litter.g>0.){
    let cover=(1.-smoothstep(19.,34.,field))*(1.-smoothstep(30.,65.,d));
    let sod=litter*vec3f(.26,.49,.32)*(.88+.72*tufts.g+.33*tufts.r+.32*fine.r);
    col=mix(col,sod,cover*grass*(1.-path)*.84);
  }
  return vec4f(col,path);
}`);
const soil = wgslFn(`
fn garden(col:vec3f,site:vec3f,d:f32,gardenUV:vec2f,shade:f32,s:vec3f,chips:f32,grass:f32,path:f32,tufts:vec3f,fine:vec3f)->vec3f{
  if(any(gardenUV<=vec2f(0.)) || any(gardenUV>=vec2f(1.))){return col;}
  var result=col*(.32+.68*shade);
  if(s.r+s.g+s.b>0.){
    let green=grass*(1.-path);
    let bank=1.-smoothstep(2.5,4.,site.y);
    var grain=mix(mix(s.g,s.r,green),s.b,bank);
    let court=min(length(site.xz-vec2f(12.,-240.)),length(site.xz-vec2f(-112.,-146.))+9.);
    grain+=path*(1.-smoothstep(19.,34.,court))*(1.-smoothstep(10.,28.,d))*(chips-.5)*1.64;
    result*=mix(vec3f(1.),vec3f(.78,.82,.86),green);
    result*=mix(vec3f(1.),vec3f(.67,.69,.53),4.*path*green);
    result*=1.+green*(.45*tufts.b+.39*(s.r-.5));
    result*=mix(vec3f(1.),vec3f(.66,.69,.75),bank);
    result*=max(.29,1.+(grain-.5)*1.13+fine.g*.13);
  }
  return result;
}`);

export function groundColour(
  source: T.MeshLambertMaterial,
  mat: T.NodeMaterial,
  data: { streets: Network; turf: T.Texture; index: () => T.Texture },
) {
  const { left, top, width, height } = data.streets;
  const p = positionWorld.xz,
    d = positionView.z.negate();
  const base = attribute('color', 'vec3');
  const tufts = texture(pigment(), p.mul(0.052)).rgb.sub(0.5);
  const blade = texture(data.turf, p.mul(0.32).add(tufts.r.mul(0.16))).rgb;
  const fine = texture(pigment(), p.mul(0.31)).rgb.sub(0.5);
  const grass = smoothstep(0.015, 0.07, base.g.sub(base.r));
  const street = texture(
    source.map!,
    uv().add(tufts.gb.mul(0.17).add(fine.rg.mul(0.11)).mul(grass).div(1700)),
  );
  const { pasture, soil: earth, contacts } = source.userData;
  const litter = pasture.value ? texture(pasture.value, p.mul(0.49).add(tufts.gb.mul(0.13))).rgb : vec3(0);
  const field = lawn(p, d, base, tufts, blade, fine, street, litter, grass) as T.Node<'vec4'>;
  const paving = streets(
    p,
    field.rgb,
    tufts,
    fine,
    vec4(left, top, width, height),
    texture(data.index()),
    smoothstep(70, 240, positionView.length()).oneMinus(),
    aggregate(p, tufts.b.mul(1.7).add(0.5)),
    drift(p),
    // Lots are painted in greys and footpaths in warmer tones.
    smoothstep(0.8, 0.97, street.a).mul(smoothstep(0.02, 0.075, street.r.sub(street.b)).oneMinus()),
  ) as T.Node<'vec4'>;
  mat.normalNode = relief(paving.a.mul(0.0042));
  const road = paving.rgb;
  const gardenUV = p.add(vec2(150, 340)).div(256);
  const tide = uniform(0).onRenderUpdate(() => waterline.value);
  const dry = smoothstep(.04, .83, positionWorld.y.sub(tide).add(tufts.r.mul(.26)).add(fine.g.mul(.16)));
  const terrain = soil(
    road,
    positionWorld,
    d,
    gardenUV,
    texture(contacts.value, gardenUV).r,
    texture(earth.value, p.mul(0.22).add(tufts.gb.mul(0.079))).rgb,
    texture(earth.value, p.mul(0.83).add(fine.gb.mul(0.033))).g,
    grass,
    field.a,
    tufts,
    fine,
  ) as T.Node<'vec3'>;
  return terrain.mul(mix(vec3(.48, .57, .59), vec3(1), dry));
}
