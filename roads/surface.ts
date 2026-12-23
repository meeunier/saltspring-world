import * as T from 'three';
import { cellSize, type Network, projection, type Segment } from './network.ts';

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

// Occupied cells are halved until they are this many parts across. A part keeps
// only the spans that can change one of its own pixels, so the loop below is
// short. Parts with the same spans share one list.
export const split = 8;
export function roadGrid({ cells, left, top, width }: Network) {
  const lists: Segment[] = [];
  const known = new Map<string, number>();
  let longest = 0;
  const spans = new Map<Segment, { s: Segment; id: number; slope: number; d: number }>();
  type Span = NonNullable<ReturnType<(typeof spans)['get']>>;
  const occupied = cells.reduce((n, c) => n + (c.length ? 1 : 0), 0);
  // First one entry a cell, which leads to a block of parts.
  const count = cells.length + occupied * split * split;
  const index = new Uint32Array(1024 * Math.ceil(count / 1024));

  function prune(list: Span[], x: number, z: number, size: number, lanes: boolean) {
    const reach = size * Math.SQRT1_2 + 0.001;
    // Somewhere wholly closer to another road, a span never wins.
    let nearest = Infinity,
      paved = Infinity;
    for (const span of list) {
      span.d = projection(span.s, x, z);
      if (span.s[6] <= 0) continue;
      const most = span.d + reach * span.slope;
      nearest = Math.min(nearest, most);
      if (span.s[6] > 1) paved = Math.min(paved, most);
    }
    return list.filter(({ s, slope, d }) => {
      const kind = s[6],
        least = d - reach * slope;
      if (kind === 0) return least < 0.45;
      if (kind < 0) return least < 1.25;
      // Lanes blend in up to 1.7 m from a street. Elsewhere only the kerb counts.
      if (least > (lanes ? 4.25 : 2.55)) return false;
      if (least <= (kind > 1 ? paved : nearest)) return true;
      // The centre line of a main road is painted independently.
      return kind === 3 && d + Math.min(s[4], s[5]) - Math.abs(s[7]) - reach < 1.3;
    });
  }
  function store(list: Span[]) {
    if (!list.length) return 0;
    longest = Math.max(longest, list.length);
    let key = '';
    for (const { id } of list) key += id + ' ';
    let start = known.get(key);
    if (start === undefined) {
      known.set(key, (start = lists.length));
      for (const { s } of list) lists.push(s);
    }
    return start * 256 + list.length;
  }
  function divide(list: Span[], block: number, i: number, j: number, parts: number, x: number, z: number, lanes: boolean) {
    const size = (parts * cellSize) / split;
    const kept = prune(list, x + size / 2, z + size / 2, size, lanes);
    if (parts > 1 && kept.length > 1) {
      const half = parts / 2;
      for (const [a, b] of [[0, 0], [half, 0], [0, half], [half, half]])
        divide(kept, block, i + a, j + b, half, x + (a * cellSize) / split, z + (b * cellSize) / split, lanes);
      return;
    }
    const entry = store(kept);
    for (let b = j; b < j + parts; b++) for (let a = i; a < i + parts; a++) index[block + b * split + a] = entry;
  }
  let block = cells.length;
  cells.forEach((cell, n) => {
    if (!cell.length) return;
    index[n] = block;
    const list = cell.map((s) => {
      let span = spans.get(s);
      // How fast the distance to the kerb can change across a part.
      const slope = 1 + Math.abs(s[5] - s[4]) / (Math.hypot(s[2] - s[0], s[3] - s[1]) || 1);
      if (!span) spans.set(s, (span = { s, id: spans.size, slope, d: 0 }));
      return span;
    });
    const x = (left + (n % width)) * cellSize,
      z = (top + Math.floor(n / width)) * cellSize;
    divide(list, block, 0, 0, split, x, z, cell.some((s) => s[6] === 1));
    block += split * split;
  });
  const rows = Math.ceil(lists.length / 256);
  const data = new Float32Array(512 * rows * 4);
  lists.forEach((s, i) => data.set(s, i * 8));
  const roadIndex = new T.DataTexture(index, 1024, index.length / 1024, T.RedIntegerFormat, T.UnsignedIntType);
  roadIndex.internalFormat = 'R32UI';
  const roadSpans = new T.DataTexture(data, 512, rows, T.RGBAFormat, T.FloatType);
  roadIndex.needsUpdate = roadSpans.needsUpdate = true;
  return { roadIndex, roadSpans, longest };
}

// Find the road under a pixel first. Where it is solid asphalt the caller can
// leave out the grass, and away from it the tar.
// GPUs run a loop with a known limit and no `continue` much faster, even on the
// pixels that never enter it.
export function roadShader({ left, top, width, height }: Network, longest: number) {
  return `
  uniform highp usampler2D roadIndex;
  uniform highp sampler2D roadSpans;
  uint roadEntry(uint i){return texelFetch(roadIndex,ivec2(i&1023u,i>>10),0).r;}
  struct Road {float edge,centre,axis,junction,kind,paved,crossing,pixel,aa,n,lip,tar;};
  void meet(inout Road r,vec2 p,uint span){
    ivec2 at=ivec2(span&511u,span>>9);
    vec4 ends=texelFetch(roadSpans,at,0),profile=texelFetch(roadSpans,at+ivec2(1,0),0);
    vec2 a=p-ends.xy,dir=ends.zw-ends.xy;
    if(profile.z==0.){
      r.junction=min(r.junction,length(a)-profile.x);
      return;
    }
    float t=clamp(dot(a,dir)/dot(dir,dir),0.,1.);
    vec2 delta=a-t*dir;
    float distanceToLine=length(delta);
    if(profile.z<0.){
      float stripes=round(length(dir)/1.03);
      float bar=abs(fract(t*stripes)-.5);
      float paint=(1.-smoothstep(.23-r.aa,.23+r.aa,bar))*(1.-smoothstep(profile.x-r.aa,profile.x+r.aa,distanceToLine));
      r.crossing=max(r.crossing,paint*(1.-smoothstep(.25,1.,r.pixel)));
      r.junction=min(r.junction,distanceToLine-profile.x-.65);
      return;
    }
    float d=distanceToLine-mix(profile.x,profile.y,t);
    if(profile.z>1.)r.paved=min(r.paved,d);
    if(d<r.edge){r.edge=d;r.kind=profile.z;r.centre=distanceToLine/max(1.,distanceToLine-d);}
    if(profile.z==3.){
      r.axis=min(r.axis,length(delta-normalize(vec2(-dir.y,dir.x))*profile.w*(1.-t)));
    }
  }
  Road findRoad(vec2 p,vec3 grain,vec3 fleck){
    Road r=Road(100.,0.,100.,100.,0.,100.,0.,max(length(dFdx(p)),length(dFdy(p))),0.,0.,0.,0.);
    vec2 place=p/${cellSize}.-vec2(${left},${top});
    ivec2 cell=ivec2(floor(place));
    if(cell.x<0||cell.y<0||cell.x>=${width}||cell.y>=${height})return r;
    uint block=roadEntry(uint(cell.y*${width}+cell.x));
    if(block==0u)return r;
    ivec2 part=min(ivec2(fract(place)*${split}.),${split - 1});
    uint bucket=roadEntry(block+uint(part.y*${split}+part.x));
    if(bucket==0u)return r;
    r.aa=clamp(r.pixel*.56,.018,1.2);
    uint span=(bucket>>8)*2u,last=span+(bucket&255u)*2u;
    for(int i=0;i<${longest};i++){
      if(span<last)meet(r,p,span);else break;
      span+=2u;
    }
    if(r.edge>2.5)return r;
    r.n=grain.r+.48*fleck.b;
    r.lip=r.edge+.085*r.n;
    r.tar=1.-smoothstep(-r.aa,r.aa,r.lip);
    return r;
  }
  vec3 streetColour(Road r,vec2 p,vec3 base,vec3 grain,vec3 fleck,float near){
    if(r.edge>2.5)return base;
    float aa=r.aa,lip=r.lip,n=r.n;
    if(near>0.)tarSheen=near*r.tar;
    float access=(1.-step(1.5,r.kind))*smoothstep(0.,1.7,r.paved-r.edge);
    // Crushed stone shoulders fade into grass, with a darker asphalt seam.
    float margin=mix(.75,.37,access)+.45*n;
    float grown=smoothstep(margin-aa-.2,margin+aa+.2,lip);
    float ragged=smoothstep(margin-aa-.35,margin+aa+.3,lip+.5*fleck.g);
    if(r.tar==0.&&(near==1.||grown==1.)&&(near==0.||ragged==1.))return base;
    float stone=near>0.?mix(1.,asphaltGrain(p,.5+grain.b*1.7),near):1.;
    vec3 verge=base;
    if(r.tar<1.){
      vec3 gravel=vec3(.346,.302,.225)*(1.+.6*fleck.r+.54*grain.g);
      verge=mix(gravel,base,grown);
      if(near>0.){
        vec3 stones=untiled(litterMap,p,1.7,.5+fleck.r);
        vec3 grit=mix(vec3(.24,.215,.17)*(.35+1.3*dot(stones,vec3(.6,.6,.3))+.35*stone),stones*vec3(.5,.52,.5),smoothstep(.0,.3,grain.r+grain.b));
        verge=mix(verge,mix(grit,base,ragged),near);
      }
      if(r.tar==0.)return verge;
    }
    vec3 tar=mix(vec3(.166,.166,.16),vec3(.258,.245,.218),access);
    tar*=1.+.31*grain.r+.43*fleck.b+.26*fleck.g;
    tar*=1.-.19*smoothstep(-.46,-.03,r.edge);
    float rubbed=1.;
    if(near>0.){
      // Tar seals the older cracks in thin wandering lines.
      float seal=0.;
      if(r.pixel<.4){
        vec2 wander=textureGrad(marks,p*.0173,footprint[0]*.0173,footprint[1]*.0173).rg-.5;
        float width=abs(wander.r+.05*fleck.r);
        seal=(1.-smoothstep(.0035,.0035+.004+r.pixel*.02,width))*smoothstep(.02,.09,wander.g)*(1.-smoothstep(.06,.4,r.pixel));
      }
      vec3 worn=mix(vec3(.128,.129,.128),vec3(.186,.180,.166),access)*(1.+.42*grain.r+.2*grain.g+.12*fleck.g);
      // Tyres polish two strips in each lane and leave the crown darker.
      vec2 strip=(r.centre-vec2(.25,.66))/.1;
      float tracks=exp(-strip.x*strip.x)+exp(-strip.y*strip.y);
      worn*=1.+(1.-access)*(.15*tracks*(.7+grain.g)-.05);
      worn*=.62+.38*pow(stone,1.35)*(1.+.3*smoothstep(1.25,1.9,stone));
      worn=mix(worn,vec3(.032,.033,.035),seal*.78);
      // Grit and fallen leaves collect along the shoulder.
      float drift=smoothstep(-.95,.1,r.edge+.62*grain.g+.5*fleck.g);
      float leaves=drift*.62*smoothstep(.98,1.5,stone+.45*fleck.b+.3*drift);
      if(drift>0.)worn=mix(worn,woodsColour(p,grain,fleck)*1.05,leaves);
      tar=mix(tar,worn,near);
      groundRelief=mix(groundRelief,stone*.0042,near*r.tar);
      rubbed=mix(1.,smoothstep(.36,.92,stone+.5*fleck.g+.55*grain.b),near*.72);
    }
    float clear=smoothstep(-.35,.45,r.junction);
    float stripe=1.-smoothstep(.073-aa,.073+aa,r.axis);
    float edgeLine=1.-smoothstep(.054-aa,.054+aa,abs(r.edge+.59));
    float fade=clear*(1.-smoothstep(.15,1.4,r.pixel))*(.84+.36*n)*rubbed;
    tar=mix(tar,vec3(.78,.51,.135),stripe*fade);
    tar=mix(tar,vec3(.8,.77,.65),edgeLine*step(2.5,r.kind)*fade);
    tar=mix(tar,vec3(.71,.68,.57),r.crossing*(.86+.35*n)*rubbed);
    return mix(verge,tar,r.tar);
  }
  `;
}
