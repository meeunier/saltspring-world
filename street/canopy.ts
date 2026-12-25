// Crowns for woodland seen from the air, in metres on the ground. The planted
// trees thin out with distance from the village, so shade the floor between
// them as a closed canopy. Average the crowns before they become subpixel.
export const canopyShader = `
vec3 canopyColour(vec2 p,float footprint,vec3 patches){
  float stand=smoothstep(.40,.72,patches.r*.7+patches.g*.3);
  float clear=1.-smoothstep(.16,.52,footprint/10.);
  vec3 tint=mix(vec3(.027,.058,.028),vec3(.056,.060,.028),.04+.22*stand);
  if(clear>0.){
    // The four nearest crowns. Any other is hidden below them.
    vec2 q=p/10.-.5,i=floor(q),f=q-i,at=vec2(0.);
    float top=0.,seed=.5;
    for(int k=0;k<4;k++){
      vec2 cell=vec2(k&1,k>>1),r=fract(sin(vec2(dot(i+cell,vec2(127.1,311.7)),dot(i+cell,vec2(269.5,183.3))))*4375.85);
      vec2 d=f-cell-(r-.5)*.8;
      float dome=(.55+.45*r.x)*(1.-dot(d,d)*1.7);
      if(dome>top){top=dome;at=d;seed=r.y;}
    }
    float turned=smoothstep(.0,.12,seed-.97+.30*stand);
    vec3 fir=vec3(.030,.066,.030)*(.72+.6*seed),maple=mix(vec3(.10,.10,.030),vec3(.16,.078,.025),fract(seed*37.));
    float light=(.30+1.15*top)*(1.+.95*dot(at,vec2(-.812,.584)));
    tint=mix(tint,mix(fir,maple,turned)*max(.12,light),clear);
  }
  return tint*(.72+.56*patches.b);
}
`;
