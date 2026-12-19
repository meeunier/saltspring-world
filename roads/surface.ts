import * as T from 'three';
import { cellSize, type Network } from './network.ts';

// Store the index and the spans together in one nearest-filtered texture.
// One lookup per terrain pixel outside a road cell, two more per local span.
export function roadTexture({ cells }: Network) {
  const count = cells.reduce((total, cell) => total + cell.length * 2, cells.length);
  const rows = Math.ceil(count / 512);
  const data = new Float32Array(512 * rows * 4);
  let index = cells.length;
  cells.forEach((cell, i) => {
    data[4 * i] = index;
    data[4 * i + 1] = cell.length;
    for (const span of cell) {
      data.set(span, index * 4);
      index += 2;
    }
  });
  const map = new T.DataTexture(data, 512, rows, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  return map;
}

export function roadShader({ left, top, width, height }: Network) {
  return `
  uniform highp sampler2D roadIndex;
  vec4 readRoad(int i){return texelFetch(roadIndex,ivec2(i%512,i/512),0);}
  vec3 streetColour(vec2 p,vec3 base,vec3 grain,vec3 fleck){
    float pixel=max(length(dFdx(p)),length(dFdy(p)));
    ivec2 cell=ivec2(floor(p/${cellSize}.))-ivec2(${left},${top});
    if(cell.x<0||cell.y<0||cell.x>=${width}||cell.y>=${height})return base;
    vec2 bucket=readRoad(cell.y*${width}+cell.x).xy;
    if(bucket.y==0.)return base;
    float edge=100.,axis=100.,junction=100.,kind=0.,paved=100.,crossing=0.;
    float aa=clamp(pixel*.56,.018,1.2);
    for(int i=0;i<int(bucket.y);i++){
      int index=int(bucket.x)+2*i;
      vec4 ends=readRoad(index),profile=readRoad(index+1);
      vec2 a=p-ends.xy,dir=ends.zw-ends.xy;
      if(profile.z==0.){
        junction=min(junction,length(a)-profile.x);
        continue;
      }
      float t=clamp(dot(a,dir)/dot(dir,dir),0.,1.);
      vec2 delta=a-t*dir;
      float distanceToLine=length(delta);
      if(profile.z<0.){
        float stripes=round(length(dir)/1.03);
        float bar=abs(fract(t*stripes)-.5);
        float paint=(1.-smoothstep(.23-aa,.23+aa,bar))*(1.-smoothstep(profile.x-aa,profile.x+aa,distanceToLine));
        crossing=max(crossing,paint*(1.-smoothstep(.25,1.,pixel)));
        junction=min(junction,distanceToLine-profile.x-.65);
        continue;
      }
      float d=distanceToLine-mix(profile.x,profile.y,t);
      if(profile.z>1.)paved=min(paved,d);
      if(d<edge){edge=d;kind=profile.z;}
      if(profile.z==3.){
        axis=min(axis,length(delta-normalize(vec2(-dir.y,dir.x))*profile.w*(1.-t)));
      }
    }
    if(edge>2.5)return base;
    float n=grain.r+.48*fleck.b;
    float mainRoad=step(2.5,kind);
    float access=(1.-step(1.5,kind))*smoothstep(0.,1.7,paved-edge);
    // Crushed stone shoulders fade into grass, with a darker asphalt seam.
    float margin=mix(.75,.37,access)+.45*n;
    vec3 gravel=vec3(.346,.302,.225)*(1.+.6*fleck.r+.54*grain.g);
    float lip=edge+.085*n;
    vec3 verge=mix(gravel,base,smoothstep(margin-aa-.2,margin+aa+.2,lip));
    vec3 tar=mix(vec3(.166,.166,.16),vec3(.258,.245,.218),access);
    tar*=1.+.31*grain.r+.43*fleck.b+.26*fleck.g;
    tar*=1.-.19*smoothstep(-.46,-.03,edge);
    float clear=smoothstep(-.35,.45,junction);
    float stripe=1.-smoothstep(.073-aa,.073+aa,axis);
    float edgeLine=1.-smoothstep(.054-aa,.054+aa,abs(edge+.59));
    float fade=clear*(1.-smoothstep(.15,1.4,pixel))*(.84+.36*n);
    tar=mix(tar,vec3(.78,.51,.135),stripe*fade);
    tar=mix(tar,vec3(.8,.77,.65),edgeLine*mainRoad*fade);
    tar=mix(tar,vec3(.71,.68,.57),crossing*(.86+.35*n));
    return mix(tar,verge,smoothstep(-aa,aa,lip));
  }
  `;
}
