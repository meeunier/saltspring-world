import { reflectionUrl } from './reflection.ts';
import { unpackMap } from '../network/read.ts';
import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { bulbs } from '../model';

const zones = [
  { id: 'manor', x: 7, z: -173, r: 62, names: ['Manor House', 'Verandah'] },
  {
    id: 'barn',
    x: 19,
    z: -232,
    r: 75,
    names: ['The Barn', 'Reception', 'Housekeeping', 'Farmhouse', 'Post Cottage', 'Hillside Suites'],
  },
  {
    id: 'pub',
    x: -87,
    z: -159,
    r: 72,
    names: [
      'Moby’s Pub',
      'Pub entrance',
      'Moby’s lower patio',
      'Salt Spring Marina office',
      'Marina ice machine',
    ],
  },
  {
    id: 'shops',
    x: -116,
    z: -188,
    r: 59,
    names: [
      'North commercial building',
      '126 Upper Ganges – west',
      '126 Upper Ganges – south',
      '126 Upper Ganges – north',
      '126 Upper Ganges – east',
      '122 Upper Ganges',
      'Pacific Paint & More',
    ],
  },
];
const texture = async (url: string, atlas = false) => {
  const t = await new T.TextureLoader().loadAsync(url);
  if (atlas) {
    t.flipY = false;
    t.generateMipmaps = false;
    t.minFilter = T.LinearFilter;
  } else {
    t.wrapT = t.wrapS = T.RepeatWrapping;
    t.anisotropy = 4;
  }
  return t;
};
async function geometry(url: string) {
  const raw = await unpackMap(url);
  if (!raw.byteLength || raw.byteLength % 224) throw Error('Incomplete surface data');
  const vertices = new T.InterleavedBuffer(new Float32Array(raw), 14);
  const g = new T.BufferGeometry();
  const attr = (name: string, offset: number, size: number) =>
    g.setAttribute(name, new T.InterleavedBufferAttribute(vertices, size, offset));
  attr('position', 0, 3);
  attr('normal', 3, 3);
  attr('uv', 6, 2);
  attr('lightUV', 8, 2);
  attr('color', 10, 3);
  attr('finishId', 13, 1);
  const indices = new Uint16Array(vertices.count * 1.5);
  if (vertices.count > 65536) throw Error('Detail index overflow');
  for (let i = 0, j = 0; i < vertices.count; i += 4) {
    indices[j++] = i;
    indices[j++] = i + 1;
    indices[j++] = i + 2;
    indices[j++] = i;
    indices[j++] = i + 2;
    indices[j++] = i + 3;
  }
  g.setIndex(new T.BufferAttribute(indices, 1));
  return g;
}

// In the yard, trees and buildings fill the low part of a window's reflection.
function facade(baked: T.Texture, wood: T.Texture, sky: T.Texture, phase: { value: number }, yard: number) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  finishes.set(m, { type: 'facade', baked, wood, sky, phase, yard });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      indirect: { value: baked },
      materials: { value: wood },
      horizon: { value: sky },
      hour: phase,
      yard: { value: yard },
    });
    const shared = 'varying vec4 coords; varying float kind;\n';
    s.vertexShader =
      shared +
      'attribute vec2 lightUV; attribute float finishId;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     coords=vec4(uv,lightUV);kind=finishId;`,
      );
    s.fragmentShader =
      shared +
      'uniform sampler2D indirect, materials, horizon; uniform float hour, yard;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
     #include <color_fragment>
     vec2 st=coords.xy;
     vec3 finish=texture2D(materials,kind<.5?st.yx:st).rgb;
     bool pane=abs(kind-3.)<.25;
     float detail=kind<.5?finish.r:kind<1.5?finish.g:finish.b;
     float relief=kind<.5?.72:kind<1.5?1.31:kind<2.5?.34:.09;
     diffuseColor.rgb*=max(.19,1.+(detail-.54)*relief);
     if(abs(kind-1.)<.25) diffuseColor.rgb*=vec3(.88,.94,.96);
     if(abs(kind-2.)<.25) diffuseColor.rgb*=vec3(1.12,1.14,1.19);
     if(kind<.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),.115);
     if(pane)diffuseColor.rgb*=.22;
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
     float roughnessFactor=pane?.19:kind>3.5?.41:clamp(.85-.23*detail,.48,.9);
   `,
        )
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kind>3.5?.42:0.;')
        .replace(
          '#include <normal_fragment_maps>',
          `
     #include <normal_fragment_maps>
     vec3 dpdx=dFdx(-vViewPosition), dpdy=dFdy(-vViewPosition);
     vec3 rx=cross(dpdy,normal), ry=cross(normal,dpdx);
     float determinantScale=dot(dpdx,rx);
     vec3 change=dFdx(detail)*rx+dFdy(detail)*ry;
     normal=normalize(normal-sign(determinantScale)*change*(.004*relief)/max(.000001,abs(determinantScale)));
   `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
     vec3 bounce=pow(texture2D(indirect,coords.zw).rgb,vec3(1.54));
     reflectedLight.indirectDiffuse*=mix(vec3(.22),vec3(1.47,1.4,1.32),bounce);
     reflectedLight.directDiffuse*=.79+.26*bounce;
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
     if(pane){
       vec3 eye=normalize(vViewPosition);
       vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
       vec2 env=vec2(atan(ray.z,ray.x)*.159155+.46,asin(clamp(ray.y,-1.,1.))*.225+.565);
       // Slightly different angles of the individual panes in a sash.
       vec2 paneId=floor(st*vec2(8.,5.));
       env+=.0024*sin(paneId.yx*14.1+paneId.xy*7.9);
       vec3 reflection=texture2D(horizon,env,-.64).rgb;
       float fresnel=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
       vec3 tint=mix(vec3(.78,.94,1.1),vec3(1.25,.65,.36),min(1.,hour));
       tint=mix(tint,vec3(.09,.16,.25),max(0.,hour-1.));
       vec3 glass=pow(reflection,vec3(2.2))*tint*(.56+.34*fresnel);
       glass*=1.-yard*(1.-smoothstep(.02,.5,ray.y));
       float shade=1.-smoothstep(.0,.125,min(st.x,1.-st.x));
       float folds=.7+.24*sin(st.x*119.)+.06*sin(st.x*223.);
       float inside=max(yard*.2,smoothstep(.28,1.8,hour));
       vec2 back=st+.22*eye.xy;
       float lamps=exp(-16.*length(vec2(fract(back.x*2.)-.5,back.y-.62)));
       float falloff=.38+.62*smoothstep(.04,.68,back.y);
       vec3 room=mix(vec3(.017,.025,.031),vec3(.68,.32,.108)*falloff,inside);
       room+=vec3(1.8,.88,.23)*lamps*inside;
       float ledge=1.-smoothstep(.005,.024,abs(st.y-.21));
       vec3 interior=room*(.51+shade*folds)*(.62+bounce*.52)*(1.-.41*ledge);
       outgoingLight=glass*(.44+.61*bounce)+interior+totalSpecular*.19;
     }
     #include <opaque_fragment>
   `,
        );
  };
  return m;
}

export function buildings(
  scene: T.Scene,
  ground: T.MeshLambertMaterial,
  rock: T.MeshStandardMaterial,
  invalidate: () => void,
) {
  let soil = false;
  const neutral = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  neutral.needsUpdate = true;
  ground.userData.soil.value = neutral;
  const phase = { value: 0 };
  let shared: Promise<T.Texture[]> | undefined;
  const levels = zones.map(({ id, x, z, r, names }) => {
    const base: T.Mesh[] = [],
      lights: T.Mesh[] = [];
    for (const obj of scene.children)
      if (names.includes(obj.name))
        for (const child of obj.children) {
          if (!(child instanceof T.InstancedMesh)) continue;
          if (child.geometry.userData.structure) base.push(child);
          if (child.material === bulbs && obj.name !== 'Moby’s lower patio') lights.push(child);
        }
    // These step aside for the close model by themselves.
    for (const mesh of [...base, ...lights]) mesh.userData.closeUp = true;
    let loading = false,
      active = false;
    let model: T.Mesh | undefined;
    async function stream() {
      loading = true;
      shared ??= Promise.all([
        texture(new URL('./cladding.webp', import.meta.url).href),
        texture(reflectionUrl()),
      ]).catch(error => {
        shared = undefined;
        throw error;
      });
      const [g, light, [surface, sky]] = await Promise.all([
        geometry(new URL(`./${id}.bin`, import.meta.url).href),
        texture(new URL(`./${id}.webp`, import.meta.url).href, true),
        shared,
      ]);
      model = new T.Mesh(g, facade(light, surface, sky, phase, /pub|shops/.test(id) ? .92 : 0));
      model.name = id + ' close detail';
      model.visible = false;
      model.receiveShadow = model.castShadow = true;
      scene.add(model);
      invalidate();
    }
    return (eye: T.Vector3) => {
      const distance = Math.hypot(eye.x - x, eye.y - 8, eye.z - z);
      if (!loading && distance < r + 16 && typeof DecompressionStream !== 'undefined')
        stream().catch(() => {
          console.warn('Using the base tour model for ' + id);
          // Retry only if the visitor is still close when connectivity returns.
          window.addEventListener('online', () => {
            loading = false;
            invalidate();
          }, { once: true });
        });
      if (!model) return;
      const near = distance < r + (active ? 12 : 0);
      if (active !== near) {
        active = near;
        model.visible = near;
        invalidate();
      }
      for (const mesh of base) mesh.layers.mask = active ? 0 : 1;
      for (const mesh of lights) mesh.layers.mask = active ? 0 : 1;
    };
  });
  return (eye: T.Vector3, time: number) => {
    phase.value = time;
    if (!soil && Math.hypot(eye.x + 34, eye.y, eye.z + 194) < 183) {
      soil = true;
      texture(new URL('./shore.webp', import.meta.url).href)
        .then((t) => {
          ground.userData.soil.value = t;
          rock.bumpMap = t;
          rock.bumpScale = 0.045;
          rock.needsUpdate = true;
          invalidate();
        })
        .catch(() => console.warn('Using the default ground texture'));
    }
    for (const update of levels) update(eye);
  };
}
