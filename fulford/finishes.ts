import { reflectionUrl } from '../study/reflection.ts';
import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { dryFinish, drift, harbourRoad, tarmac, weather } from '../island/finishes.ts';
import { pigment } from '../pigment.ts';
import { closeGround, closeGroundShader, reliefShader, sheenShader } from '../street/ground.ts';

// The same photographs as the Ganges streets, in the model's metre grid.
const broad = `
      footprint = mat2(dFdx(pt.xz),dFdy(pt.xz));
      float near = closeUp*(1.-smoothstep(70.,240.,length(vViewPosition)));
      vec3 tone = vec3(texture2D(shore,pt.xz/29.).b,texture2D(shore,pt.zx/17.).g,texture2D(shore,pt.xz/23.+.4).r)-vec3(.32,.37,.25);
      vec3 speck = texture2D(shore,pt.xz/6.1).gbr-vec3(.37,.32,.25);`;
// Lane paint is part of the model and keeps its own colour.
const asphalt = `${broad}
      if(near>0.){
        float stone = asphaltGrain(pt.xz,.5+tone.b*1.7);
        vec3 road = harbourRoad(pt.xz,vColor.rgb,tone,speck,stone,drift(marks,pt.xz),
          max(length(footprint[0]),length(footprint[1])));
        diffuseColor.rgb = mix(diffuseColor.rgb,road,near);
        groundRelief = near*stone*.0042;
        tarSheen = near*(1.-smoothstep(.22,.34,road.r));
      }
      grain = mix(grain,0.,near);`;
const gravel = `${broad}
      vec3 chips = untiled(litterMap,pt.xz,1.7,.5+speck.r);
      diffuseColor.rgb = mix(diffuseColor.rgb,vColor.rgb*(.35+1.7*dot(chips,vec3(.6,.6,.3))+.35*2.*untiled(asphaltMap,pt.xz,2.,.5+tone.r).r),near*.85);
      groundRelief = near*chips.r*.012;
      grain = mix(grain,0.,near);`;
const meadow = `${broad}
      vec3 living = mix(turfColour(pt.xz,tone,speck),woodsColour(pt.xz,tone,speck),smoothstep(-.05,.3,tone.r+.8*tone.b));
      diffuseColor.rgb = mix(diffuseColor.rgb,living,near);
      groundRelief = near*dot(living,vec3(.05));
      grain = mix(grain,0.,near);`;

// The textures come from the Hastings House and marina studies. The atlas
// contains visibility at each facade, aligned with the Blender UV islands.
export function finishHarbour(root: T.Object3D, refresh: () => void) {
  const loader = new T.TextureLoader();
  const wood: T.MeshStandardMaterial[] = [];
  const glass: T.Mesh[] = [];
  let requested = false;
  function channel(url: string, tiled = true) {
    const value = new T.DataTexture(
      new Uint8Array(tiled ? [134, 134, 134, 255] : [255, 255, 255, 255]),
      1,
      1,
    );
    value.needsUpdate = true;
    const uniform: { value: T.Texture } = { value };
    loader.load(url, (map) => {
      map.flipY = false;
      if (tiled) {
        map.wrapS = map.wrapT = T.RepeatWrapping;
        map.anisotropy = 4;
      } else {
        map.generateMipmaps = false;
        map.minFilter = T.LinearFilter;
      }
      uniform.value = map;
      value.dispose();
      refresh();
    });
    return uniform;
  }
  const shore = channel(new URL('../study/shore.webp', import.meta.url).href);
  const cladding = channel(new URL('../study/cladding.webp', import.meta.url).href);
  const floor = channel(new URL('./apron.webp', import.meta.url).href, false);
  const faces = channel(new URL('./faces.webp', import.meta.url).href, false);
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const kind = obj.name.replace(/^Finish_/, '');
    const finish = dryFinish(kind);
    const ground = ['asphalt', 'gravel', 'meadow'].includes(kind);
    const timber = kind === 'wood' || kind === 'wood_vertical';
    const relief = ground || !!finish?.height;
    const mapped = obj.geometry.hasAttribute('uv1');
    const material = new T.MeshStandardMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      flatShading: true,
      roughness: kind === 'steel' ? 0.43 : 0.86,
      metalness: kind === 'steel' ? 0.46 : 0,
    });
    obj.material = material;
    obj.receiveShadow = true;
    // The gentle grades would only shade themselves, in ridges a texel wide.
    obj.castShadow = !ground;
    if (kind === 'bulbs') {
      material.emissive.set(0xffbf65);
      material.emissiveIntensity = 2.2;
      obj.castShadow = false;
      return;
    }
    if (kind === 'glass') {
      obj.castShadow = false;
      material.transparent = true;
      material.opacity = 0.32;
      material.forceSinglePass = true;
      material.depthWrite = false;
      material.roughness = 0.12;
      glass.push(obj);
      return;
    }
    if (timber) {
      wood.push(material);
      material.defines = { ...material.defines, USE_PACKED_NORMALMAP: '' };
      material.normalScale.setScalar(0.57);
    }
    if (mapped) obj.geometry.setAttribute('metres', obj.geometry.getAttribute('uv1'));
    const shade = ground
      ? `
      vec2 site = (pt.xz+vec2(48.,0.))/vec2(192.,168.);
      float light = texture2D(apron, clamp(site,0.,1.)).r;
      float edge = max(abs(site.x-.5),abs(site.y-.5));
      light = mix(light,1.,smoothstep(.46,.50,edge));`
      : mapped
        ? 'float light = atlas.x>0. ? texture2D(exposureMap,atlas).r : .94;'
        : 'float light = 1.;';
    const surface =
      kind === 'rock'
        ? `
      vec3 stone = texture2D(shore, plane/2.2).rgb;
      grain = stone.b;
      diffuseColor.rgb *= mix(vec3(.19,.30,.28),vec3(1.),smoothstep(.15,2.4,pt.y));
      diffuseColor.rgb *= .24+1.49*grain;`
        : kind === 'meadow'
          ? `
      grain = texture2D(shore,pt.xz/4.4).r;
      diffuseColor.rgb *= (.42+grain)*(.67+.56*texture2D(shore,pt.xz/36.).r);
      ${meadow}`
          : ground
            ? `
      // Mix two scales and rotate the fine aggregate to break up repeating grooves.
      vec2 fine = mat2(.8,.6,-.6,.8)*pt.xz;
      grain = mix(texture2D(shore,pt.xz/3.6).g, texture2D(shore,fine/1.43).g, .62);
      float mottling = texture2D(shore,pt.xz/29.).b;
      float wear = texture2D(shore,pt.zx/9.).g;
      diffuseColor.rgb *= (.48 + .54*grain + .29*mottling + .28*wear);
      ${kind === 'asphalt' ? asphalt : gravel}`
            : kind === 'roof'
              ? `
      grain = texture2D(cladding,uvM/4.5).g;
      diffuseColor.rgb *= .43+1.04*grain;`
              : `
      grain = texture2D(cladding,plane/3.8).b;
      diffuseColor.rgb *= .86+.25*grain;`;
    material.customProgramCacheKey = () => 'fulford-' + kind;
    finishes.set(material, { type: 'fulford', root, kind, timber, ground, mapped, floor, shore, cladding, faces });
    material.onBeforeCompile = (shader) => {
      // The map places the harbour several kilometres from its local
      // origin. Sample baked contact shadows in the model’s own metre grid.
      const siteOrigin = { value: root.getWorldPosition(new T.Vector3()) };
      Object.assign(shader.uniforms, ground ? closeGround : {}, { marks: { value: pigment() }, shore, cladding, apron: floor, exposureMap: faces, siteOrigin });
      const shared = 'varying vec3 pt; varying vec2 atlas,uvM;\n';
      shader.vertexShader =
        shared + 'uniform vec3 siteOrigin;\n' +
        (mapped ? 'attribute vec2 metres;\n' : '') +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          pt=(modelMatrix*vec4(transformed,1.)).xyz-siteOrigin;
          atlas=uv;
          uvM=${mapped ? 'metres' : 'pt.xz'};
          ${
            timber
              ? `
            #ifdef USE_MAP
              vMapUv=uvM/vec2(1.36,2.4);
            #endif
            #ifdef USE_NORMALMAP
              vRoughnessMapUv=vNormalMapUv=uvM/vec2(1.36,2.4);
            #endif`
              : ''
          }
        `,
        );
      shader.fragmentShader =
        shared +
        'uniform sampler2D shore,cladding,apron,exposureMap,marks;\n' +
        (ground ? closeGroundShader : 'float groundRelief=0.;') +
        (kind === 'asphalt' ? drift + tarmac + harbourRoad : finish ? weather(kind) : '') + '\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec2 plane = pt.xz + pt.y * vec2(.68,-.89);
          float grain;
          ${surface}
          ${shade}
          ${finish ? `
          // The tidal tint on rock ends at 2.4 m. Weather only what stays dry above
          // it, and let the wear go before it is finer than a pixel.
          float dry = smoothstep(2.4,3.2,pt.y)*(1.-smoothstep(.03,.14,length(fwidth(pt))));
          float up = abs(normalize(cross(dFdx(pt),dFdy(pt))).y);
          vec3 broad = texture2D(shore,plane/9.,${kind === 'rock' ? '0.' : '4.'}).rgb-vec3(.25,.38,.32);
          diffuseColor.rgb = mix(diffuseColor.rgb,weather(diffuseColor.rgb,grain,broad,up),dry);` : ''}
          ${relief ? `groundRelief += grain*${finish ? `mix(${kind === 'rock' ? '.006' : '0.'},${finish.height},dry)` : '.006'};` : ''}
          ${kind === 'Tidal_rock_and_village_roads' ? `
          // Match the surrounding forest and taper the old rectangular silhouette.
          float fringe=smoothstep(170.,325.,length(pt.xz));
          float edgeNoise=texture2D(shore,pt.xz/240.).g;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015,.055,.029)*(.65+edgeNoise),fringe);
          if (pt.x > 450.+edgeNoise*95. || pt.z > 350.+edgeNoise*86.) discard;
          ` : ''}
        `,
          )
          .replace(
            '#include <aomap_fragment>',
            `
          float visibility = .25+.75*light;
          reflectedLight.indirectDiffuse *= visibility*visibility;
          reflectedLight.directDiffuse *= .68+.32*light;
          reflectedLight.indirectSpecular *= visibility;
        `,
          );
      if (relief)
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + reliefShader);
      if (ground)
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <opaque_fragment>', sheenShader + '#include <opaque_fragment>');
      if (timber) {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
          #ifdef USE_MAP
            diffuseColor.rgb *= .49 + texture2D(map,vMapUv).g * 1.55;
          #endif
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            T.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g', 'texelRoughness.b'),
          );
      }
      if (finish) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
           roughnessFactor=mix(roughnessFactor,mix(${finish.rough},${finish.smooth},smoothstep(.23,.71,grain)),dry*${timber ? '.38' : '1.'});`,
        );
      }
    };
  });
  return (eye: T.Vector3) => {
    if (requested || Math.hypot(eye.x - 42, eye.z - 91, eye.y - 4) > 129) return;
    requested = true;
    function planks(url: string, relief: boolean) {
      loader.load(url, (map) => {
        map.wrapS = map.wrapT = T.RepeatWrapping;
        map.anisotropy = 8;
        if (!relief) map.colorSpace = T.SRGBColorSpace;
        for (const m of wood) {
          if (relief) m.normalMap = m.roughnessMap = map;
          else m.map = map;
          m.needsUpdate = true;
        }
        refresh();
      });
    }
    planks(new URL('../marina/dock-planks-color.webp', import.meta.url).href, false);
    planks(new URL('../marina/dock-planks-surface.webp', import.meta.url).href, true);
    loader.load(reflectionUrl(), (map) => {
      map.wrapS = T.RepeatWrapping;
      const panes = new T.ShaderMaterial({
        uniforms: { horizon: { value: map } },
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec3 eye;
          void main(){
            vec4 world=modelMatrix*vec4(position,1.);
            eye=cameraPosition-world.xyz;
            gl_Position=projectionMatrix*viewMatrix*world;
          }`,
        fragmentShader: `
          varying vec3 eye;
          uniform sampler2D horizon;
          void main(){
            vec3 v=normalize(eye), n=normalize(cross(dFdx(eye),dFdy(eye)));
            vec3 ray=reflect(-v,n);
            vec2 uv=vec2(atan(ray.z,ray.x)*.159155+.46,asin(clamp(ray.y,-1.,1.))*.225+.565);
            vec3 colour=pow(texture2D(horizon,uv).rgb,vec3(2.2))*vec3(.77,.91,1.07);
            gl_FragColor=vec4(colour,.30+.39*pow(1.-abs(dot(v,n)),3.));
            #include <colorspace_fragment>
          }`,
      });
      panes.forceSinglePass = true;
      for (const pane of glass) {
        if (!Array.isArray(pane.material)) pane.material.dispose();
        pane.material = panes;
      }
      refresh();
    });
  };
}
