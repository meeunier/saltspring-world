import * as T from 'three/webgpu';
import {
  attribute,
  vec3,
  float,
  normalWorld,
  positionLocal,
  positionWorld,
  cameraPosition,
  texture,
  uniform,
  wgslFn,
  normalize,
} from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { east, south } from '../island/navigation';

async function geometry(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error('Missing ledge geometry');
  const file = await response.arrayBuffer();
  await MeshoptDecoder.ready;
  const [count, size, split] = new Uint32Array(file, 0, 3);
  const v = new Int16Array(4 * count),
    bytes = new Uint8Array(v.buffer),
    indices = new Uint32Array(size);
  MeshoptDecoder.decodeVertexBuffer(bytes, count, 8, new Uint8Array(file, 12, split));
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(indices.buffer), size, 4, new Uint8Array(file, 12 + split));
  const p = new Float32Array(count * 3),
    light = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++) p[3 * i + j] = v[4 * i + j] / 200;
    light[2 * i] = bytes[8 * i + 6] / 255;
    light[2 * i + 1] = bytes[8 * i + 7] / 255;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(p, 3));
  geo.setAttribute('bakedLight', new T.BufferAttribute(light, 2));
  geo.setIndex(new T.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
const paint = wgslFn(`
fn tideRock(p:vec3f,n:vec3f,eye:vec3f,sky:vec2f,coarse:vec3f,fine:vec3f,tide:f32,phase:f32,low:f32,dir:vec3f,visibility:f32,plants:f32)->vec3f{
 let sun=mix(normalize(vec3f(-.82,1.16,.59)),dir,low);
 let grain=coarse.r*.65+fine.g*.35;
 let height=p.y-tide+.32*(coarse.r-.5)+.14*(fine.b-.5);
 let dry=smoothstep(.22,1.55,height);
 let layer=p.y+.092*p.x+.18*p.z+.13*sin(.38*p.x)+.065*grain;
 let veins=.5+.5*sin(layer*22.+grain*3.);
 let seam=pow(veins,10.)*.17+.08*sin(layer*47.+fine.r*5.);
 let mottle=clamp(1.1*coarse.r+.53*fine.b-.32,0.,1.);
 let rock=mix(vec3f(.11,.095,.078),vec3f(.64,.53,.37),mottle);
 let lichen=smoothstep(.61,.83,coarse.b*.6+fine.g*.4+.15*n.y)*smoothstep(1.25,2.9,height);
 let base=mix(rock,vec3f(.19,.205,.074),lichen)*(.55+.95*grain-seam);
 let cover=plants*smoothstep(1.75,3.22,p.y)*smoothstep(.18,.75,n.y)*smoothstep(.34,.64,grain+.09*sin(p.x*1.15+p.z*1.6));
 let moss=mix(vec3f(.038,.063,.014),vec3f(.33,.37,.073),smoothstep(.32,.83,grain));
 let wet=mix(base*vec3f(.24,.29,.31),mix(base,moss,cover),dry);
 let ao=.06+.94*smoothstep(.18,1.,sky.x);
 let rough=normalize(n+(fine.rgb-.5)*.47+vec3f(.08,-.19,.11)*(veins-.5));
 let diffuse=max(0.,dot(sun,rough))*sky.y;
 let day=vec3f(.76,.91,1.15)*(.17+.19*n.y)*ao+vec3f(1.,.91,.75)*diffuse*1.25;
 let afternoon=vec3f(.55,.8,1.18)*(.18+.18*n.y)*ao+vec3f(1.,.62,.28)*max(0.,dot(sun,rough))*visibility*1.95;
 let light=mix(day,afternoon,low);
 let rim=pow(1.-clamp(dot(n,eye),0.,1.),4.);
 let sparkle=pow(max(dot(normalize(sun+eye),rough),0.),44.)*sky.y;
 return (wet*light+(1.-dry)*ao*(vec3f(.055,.082,.105)*rim+vec3f(.21,.19,.14)*sparkle))*mix(vec3f(1.),vec3f(.13,.16,.23),phase*.5);
}`);
export function ledges(refresh: () => void, study?: { shade: T.ShadowNode; sun: T.DirectionalLight }) {
  const low = uniform(0),
    plants = uniform(0);
  const level = uniform(0),
    phase = uniform(0);
  const stone = new T.TextureLoader().load(new URL('../study/shore.webp', import.meta.url).href, refresh);
  stone.wrapS = stone.wrapT = T.RepeatWrapping;
  const m = new T.MeshBasicNodeMaterial();
  const uv = positionLocal.xz.add(positionLocal.y.mul(0.78));
  const coarse = texture(stone, uv.mul(0.26)),
    fine = texture(stone, uv.mul(1.8));
  m.colorNode = paint(
    positionLocal,
    normalWorld,
    normalize(cameraPosition.sub(positionWorld)),
    attribute('bakedLight', 'vec2'),
    coarse.rgb,
    fine.rgb,
    level,
    phase,
    low,
    study ? normalize(uniform(study.sun.position).sub(uniform(study.sun.target.position))) : vec3(0, 1, 0),
    study ? vec3(study.shade as unknown as T.Node<'vec3'>).x : float(1),
    plants,
  ) as T.Node<'vec3'>;
  const meshes = new Map<string, T.Mesh>();
  const requested = new Set<string>();
  const failed = new Set<string>();
  let disposed = false;
  let lod = 'far';
  return {
    get unavailable() {
      return failed.has(lod);
    },
    dispose() {
      disposed = true;
      stone.dispose();
      m.dispose();
      for (const mesh of meshes.values()) mesh.geometry.dispose();
    },
    select(range: number, tide: number, hour: number, afternoon = false, planted = false) {
      plants.value = planted ? 1 : 0;
      low.value = study && afternoon ? 1 : 0;
      level.value = tide;
      phase.value = hour;
      if (range < 76) lod = 'near';
      else if (range > 82) lod = 'far';
      const requestedLod = lod;
      if (!requested.has(lod)) {
        requested.add(lod);
        const url =
          lod === 'near'
            ? new URL('./ledge-near.bin', import.meta.url)
            : new URL('./ledge-far.bin', import.meta.url);
        void geometry(url.href)
          .then((geo) => {
            if (disposed) {
              geo.dispose();
              return;
            }
            const mesh = new T.Mesh(geo, m);
            mesh.name = 'North cove ' + requestedLod;
            mesh.position.set(east, 0, south);
            meshes.set(requestedLod, mesh);
            refresh();
          })
          .catch((error) => {
            console.warn('Keeping original shoreline', error);
            failed.add(requestedLod);
            if (!disposed) refresh();
          });
      }
      return meshes.get(lod) ?? meshes.values().next().value;
    },
  };
}
