import * as T from 'three';
import type { openingScene } from './view';
import { readMap } from '../network/read';
import shots from './shots.json' with { type: 'json' };

export const wideUrl = new URL('./wide.webp', import.meta.url).href;
export const tallUrl = new URL('./tall.webp', import.meta.url).href;
export const townUrl = new URL('./town.webp', import.meta.url).href;

const list = (values: number[]) => values.map(v => v.toFixed(9)).join();

async function load(url: string) {
  const texture = new T.Texture(await readMap(url, async response =>
    createImageBitmap(await response.blob(), { premultiplyAlpha: 'none' })));
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}
const portrait = innerWidth < innerHeight * 0.85;
let pending: ReturnType<typeof load> | undefined;
// Download alongside the mesh. The shader is written once both are here.
export function takePicture() {
  return (pending ??= load(portrait ? tallUrl : wideUrl));
}

// Drape pictures of the finished village over the small opening mesh. The
// perspective picture matches the first view. The plan carries on past its
// edges, so dragging away does not uncover the plain blocks underneath.
export async function drape({ meshes }: Awaited<ReturnType<typeof openingScene>>, invalidate: () => void) {
  const shot = portrait ? shots.tall : shots.wide;
  const { x, z, span } = shots.town;
  const picture = await takePicture();
  const uniforms = { picture: { value: picture }, plan: { value: picture }, shown: { value: 0 }, planned: { value: 0 } };
  const ray = new T.Vector3(...shot.eye).sub(new T.Vector3(87, -0.89, 388)).normalize().toArray();
  const head = `
    uniform sampler2D picture,plan;
    uniform float shown,planned;
    vec3 pictured(vec3 p){
      vec3 eye=vec3(${list(shot.eye)});
      vec4 c=mat4(${list(shot.matrix)})*vec4(p,1.);
      vec2 q=c.xy/c.w,rim=smoothstep(1.,.93,abs(q));
      float turn=dot(normalize(p-eye),normalize(p-cameraPosition));
      float stay=1.-smoothstep(25.,160.,length(cross(cameraPosition-eye,vec3(${list(ray)}))))*planned;
      return vec3(q*vec2(.5,-.5)+.5,step(0.,c.w)*rim.x*rim.y*smoothstep(.88,.96,turn)*stay*shown);
    }
    vec4 planAt(vec3 p){
      vec2 q=(p.xz-vec2(${list([x, z])}))/${span.toFixed(1)}+.5,rim=smoothstep(.5,.46,abs(q-.5));
      vec4 c=texture2D(plan,q);
      return vec4(c.rgb,c.a*rim.x*rim.y*planned);
    }
  `;
  const solid = meshes.ground.material, leaves = meshes.stand.material;
  const surface = solid.clone(), stand = leaves.clone();
  Object.assign(surface.uniforms, solid.uniforms, uniforms);
  Object.assign(stand.uniforms, leaves.uniforms, uniforms);
  surface.fragmentShader = head + solid.fragmentShader
    .replace('float haze=', 'vec4 above=planAt(world);c=mix(c,above.rgb,above.a*smoothstep(.4,.7,abs(normal.y)));\nfloat haze=')
    .replace(/\}\s*$/, `
      vec3 seen=pictured(world);
      // The picture was taken at the opening tide.
      seen.z*=1.-smoothstep(.1,.5,abs(tide+.89));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,texture2D(picture,seen.xy).rgb*light,seen.z);
    }`);
  // Both pictures already include every tree.
  stand.vertexShader = 'varying vec3 root;\n' + leaves.vertexShader.replace('tex=uv;', 'tex=uv;root=tree.xyz;');
  stand.fragmentShader = 'varying vec3 root;\n' + head +
    leaves.fragmentShader.replace('void main(){', 'void main(){if(max(pictured(root).z,planAt(root).a)>.5)discard;');
  for (const mesh of [meshes.ground, meshes.buildings, meshes.fixed, meshes.docks]) mesh.material = surface;
  meshes.stand.material = stand;
  const reveal = (amount: { value: number }) => {
    // Behind the loading cover there is nothing to fade from.
    if (!document.querySelector<HTMLElement>('#loading')!.hidden) {
      amount.value = 1;
      return invalidate();
    }
    const began = performance.now();
    requestAnimationFrame(function step(now) {
      amount.value = T.MathUtils.smoothstep(now - began, 0, 260);
      invalidate();
      if (amount.value < 1) requestAnimationFrame(step);
    });
  };
  reveal(uniforms.shown);
  performance.mark('harbour-picture');
  void load(townUrl).then(plan => {
    uniforms.plan.value = plan;
    reveal(uniforms.planned);
  }).catch(error => console.warn('Village plan unavailable', error));
}
