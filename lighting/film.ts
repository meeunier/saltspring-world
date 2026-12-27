import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Develop the WebGL view like a photograph: contact shade where surfaces meet,
// a soft highlight shoulder and a little glow around bright sky. Contact shade
// and glow stop with height. The aerial map keeps a lighter grade.
const vertexShader = 'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}';

const depthShader = `
  uniform highp sampler2D depthMap;
  uniform vec4 lens; // near, far, half width and half height at one metre
  float metres(vec2 p){
    float z=texture2D(depthMap,p).r*2.-1.;
    return 2.*lens.x*lens.y/(lens.y+lens.x-z*(lens.y-lens.x));
  }
  vec3 eyeSpace(vec2 p){float d=metres(p);return vec3((p*2.-1.)*lens.zw*d,-d);}
`;

export function supportsFilm(renderer: T.WebGLRenderer) {
  return renderer.extensions.has('EXT_color_buffer_float');
}

export function film(renderer: T.WebGLRenderer) {
  // Phones have dense screens and little memory bandwidth.
  const samples = matchMedia('(pointer: coarse)').matches ? 2 : 4;
  const colour = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples });
  // Mirrors in the scene also draw during this pass, unlike in their own.
  colour.texture.userData.mainView = true;
  colour.depthTexture = new T.DepthTexture(4, 4, T.FloatType);
  // Shade in red and the distance it was measured at in green, both at half size.
  const shades = [0, 1].map(() => new T.WebGLRenderTarget(2, 2, {
    type: T.HalfFloatType, format: T.RGFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false,
  }));
  const small = [0, 1].map(() => new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, depthBuffer: false }));
  const lens = { value: new T.Vector4() };
  const depthMap = { value: colour.depthTexture as T.Texture };
  const contact = new FullScreenQuad(new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { depthMap, lens },
    vertexShader,
    fragmentShader: `
      varying vec2 at;
      ${depthShader}
      void main(){
        vec2 texel=1./vec2(textureSize(depthMap,0));
        vec3 p=eyeSpace(at);
        float d=-p.z;
        if(d>150.){gl_FragColor=vec4(1.,min(d,60000.),0.,1.);return;}
        // Take the nearer neighbour on each axis so edges keep their own normal.
        vec3 l=p-eyeSpace(at-vec2(texel.x,0.)),r=eyeSpace(at+vec2(texel.x,0.))-p;
        vec3 b=p-eyeSpace(at-vec2(0.,texel.y)),t=eyeSpace(at+vec2(0.,texel.y))-p;
        vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
        float noise=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        float reach=mix(.95,3.2,smoothstep(8.,70.,d));
        vec2 span=min(vec2(.16),reach/(d*lens.zw*2.));
        float sum=0.;
        const int taps=12;
        for(int i=0;i<taps;i++){
          float f=(float(i)+.5)/float(taps),a=6.2832*(noise+f*5.);
          vec3 v=eyeSpace(at+vec2(cos(a),sin(a))*span*f*f)-p;
          float q=dot(v,v);
          float fall=max(0.,1.-q/(reach*reach));
          sum+=fall*fall*max(0.,dot(v,n)-.0012*d-.009)/(sqrt(q)+.02);
        }
        float open=max(.26,1.-sum*2.65/float(taps));
        gl_FragColor=vec4(mix(open,1.,smoothstep(70.,150.,d)),d,0.,1.);
      }`,
  }));
  // Average out the noise over four by four texels that lie on the same surface.
  // Doing it at half size leaves only four reads for each pixel on screen.
  const settle = new FullScreenQuad(new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { shadeMap: { value: shades[0].texture } },
    vertexShader,
    fragmentShader: `
      uniform highp sampler2D shadeMap;
      void main(){
        ivec2 at=ivec2(gl_FragCoord.xy),last=textureSize(shadeMap,0)-1;
        float d=texelFetch(shadeMap,at,0).g,sum=0.,total=0.;
        if(d>150.){gl_FragColor=vec4(1.,d,0.,1.);return;}
        for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
          vec2 s=texelFetch(shadeMap,clamp(at+ivec2(i,j),ivec2(0),last),0).rg;
          // Suppress transfer across silhouettes without widening the kernel.
          float w=1.;
          float gap=(s.g-d)/(.012*d+.012);
          w/=1.+gap*gap;
          sum+=w*s.r;
          total+=w;
        }
        gl_FragColor=vec4(sum/total,d,0.,1.);
      }`,
  }));
  const source = { value: colour.texture as T.Texture };
  const axis = { value: new T.Vector2() };
  const spread = new FullScreenQuad(new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { source, axis },
    vertexShader,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D source;
      uniform vec2 axis;
      void main(){
        vec3 sum=vec3(0.);
        float total=0.;
        for(int i=-5;i<=5;i++){
          float w=exp(-float(i*i)*.085);
          sum+=w*min(vec3(3.),texture2D(source,at+axis*float(i)).rgb);
          total+=w;
        }
        gl_FragColor=vec4(sum/total,1.);
      }`,
  }));
  const strength = { value: 0 }, close = { value: 0 }, dusk = { value: 0 }, grainSeed = { value: 0 };
  const develop = new FullScreenQuad(new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      picture: { value: colour.texture }, shadeMap: { value: shades[1].texture }, glowMap: { value: small[1].texture },
      depthMap, lens, strength, close, dusk, grainSeed,
    },
    vertexShader,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D picture,glowMap;
      uniform highp sampler2D shadeMap;
      uniform float strength,close,dusk,grainSeed;
      ${depthShader}
      // Straight through the midtones, then a long shoulder for sunlit paint and sky.
      vec3 shoulder(vec3 c){
        vec3 over=max(c-.55,0.);
        return min(c,vec3(.55))+.45*(1.-exp(-over/.45));
      }
      void main(){
        vec3 c=texture2D(picture,at).rgb;
        if(strength>0.){
          float d=close>0.?metres(at):1e4,open=1.;
          if(d<160.){
            // Each texel holds the average around its far corner.
            ivec2 last=textureSize(shadeMap,0)-1;
            vec2 p=at*vec2(last+1)-1.,f=fract(p);
            float sum=0.,total=0.;
            for(int j=0;j<2;j++)for(int i=0;i<2;i++){
              vec2 s=texelFetch(shadeMap,clamp(ivec2(floor(p))+ivec2(i,j),ivec2(0),last),0).rg;
              float w=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y)+.02;
              float gap=(s.g-d)/(.012*d+.012);
              w/=1.+gap*gap;
              sum+=w*s.r;
              total+=w;
            }
            // Thin objects can miss every half-resolution sample.
            open=mix(1.,sum/total,min(1.,total*7.));
          }
          float bright=dot(c,vec3(.25,.65,.1));
          // Sunlight reaches into corners that the open sky cannot.
          open=mix(open,1.,.45*smoothstep(.3,1.,bright));
          vec3 lit=c*mix(vec3(1.),mix(vec3(.10,.115,.14),vec3(1.),open),1.-.35*dusk);
          if(close>0.)lit+=max(vec3(0.),texture2D(glowMap,at).rgb-.5)*mix(.075,.17,dusk);
          // Open the deep shade, then set contrast around a mid grey.
          lit*=1.08;
          float luma=dot(lit,vec3(.2126,.7152,.0722));
          lit=mix(vec3(luma),lit,.96);
          // Camera film and summer grass both keep sunlit greens below neon.
          float lime=clamp((min(lit.r,lit.g)-lit.b)/max(.02,lit.g),0.,1.)*smoothstep(-.02,.22,(lit.g-lit.r*.86)/max(.02,lit.g));
          lit=mix(lit,mix(vec3(luma),lit*vec3(1.,.93,1.),.72),lime);
          lit=pow(max(lit,vec3(0.))/.18,vec3(1.07))*.18+vec3(.0028,.0031,.0036)*(1.-dusk);
          lit*=mix(vec3(1.),vec3(1.022,1.,.968),smoothstep(.12,.6,luma));
          lit=shoulder(lit);
          vec2 off=at-.5;
          lit*=1.-.24*dot(off,off);
          float grain=fract(sin(dot(gl_FragCoord.xy+grainSeed,vec2(12.9898,78.233)))*43758.5453)-.5;
          lit+=grain*.011*sqrt(max(vec3(.0004),lit));
          c=mix(c,lit,strength);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }));
  const size = new T.Vector2();
  function pass(quad: FullScreenQuad, target: T.WebGLRenderTarget | null) {
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }
  return {
    target: colour,
    // Compile against the target the scene is drawn into.
    prepare<A>(compile: () => A) {
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(colour);
      try { return compile(); } finally { renderer.setRenderTarget(previous); }
    },
    render(scene: T.Scene, camera: T.PerspectiveCamera, view: { radius: number; phase: number; seconds: number }) {
      renderer.getDrawingBufferSize(size);
      // A collapsed pane has nothing to draw into.
      if (size.x < 1 || size.y < 1) return;
      if (colour.width !== size.x || colour.height !== size.y) {
        colour.setSize(size.x, size.y);
        for (const s of shades) s.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
        for (const s of small) s.setSize(Math.ceil(size.x / 8), Math.ceil(size.y / 8));
      }
      close.value = 1 - T.MathUtils.smoothstep(view.radius, 260, 900);
      strength.value = Math.max(0.7, close.value);
      dusk.value = Math.min(1, view.phase / 2);
      grainSeed.value = (view.seconds * 60) % 61;
      // The renderer clears once it has drawn the shadows. Clearing here as well
      // would write the whole multisampled target out and throw it away.
      renderer.setRenderTarget(colour);
      renderer.render(scene, camera);
      if (close.value > 0) {
        const e = camera.projectionMatrix.elements;
        lens.value.set(camera.near, camera.far, 1 / e[0], 1 / e[5]);
        pass(contact, shades[0]);
        pass(settle, shades[1]);
        source.value = colour.texture;
        axis.value.set(1.4 / small[0].width, 0);
        pass(spread, small[0]);
        source.value = small[0].texture;
        axis.value.set(0, 1.4 / small[0].height);
        pass(spread, small[1]);
      }
      pass(develop, null);
    },
  };
}
export type Film = ReturnType<typeof film>;
