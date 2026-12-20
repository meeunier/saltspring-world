import * as T from 'three';

// One stone per terrain sample in the central 3 m grid. Store its actual
// horizontal offset, height and scale, without changing the scenery seed.
const half = 100;
const side = half * 2 + 1;
export function shoreRocks() {
  const data = new Uint8Array(side * side * 4);
  const map = new T.DataTexture(data, side, side);
  map.needsUpdate = true;
  function add(x: number, z: number, dx: number, dz: number, y: number, size: number) {
    if (Math.max(Math.abs(x), Math.abs(z)) > half * 3) return;
    const i = 4 * ((z / 3 + half) * side + x / 3 + half);
    data[i] = Math.round((dx + 2) * 60);
    data[i + 1] = Math.round((dz + 2) * 60);
    data[i + 2] = Math.round((y + 3) * 40);
    data[i + 3] = Math.round(size * 36);
  }
  return { map, add };
}

// Approximate the irregular, rotated stones with rounded cross-sections.
// Find the nearest contact at this tide, once per nearby water vertex.
export const rockVertex = `
  uniform sampler2D stones;
  varying float rockEdge;
  float shoreContact(vec2 p, float waterline, float d) {
    float extent=max(abs(p.x),abs(p.y));
    if(!interactions || d>65. || extent>294.) return 3.;
    vec2 cell=round(p/3.);
    float edge=3.;
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
      vec2 q=cell+vec2(i,j);
      vec4 stone=texelFetch(stones,ivec2(q)+${half},0)*255.;
      if(stone.w==0.) continue;
      vec2 centre=q*3.+stone.xy/60.-2.;
      float dy=waterline-(stone.z/40.-3.);
      float dist=length(vec3(p-centre,dy*1.24))-stone.w*(.413/36.);
      edge=min(edge,dist);
    }
    return mix(edge,3.,max(smoothstep(50.,65.,d),smoothstep(280.,294.,extent)));
  }
`;
