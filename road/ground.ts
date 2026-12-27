import * as T from 'three';
import { coarseTile } from '../detail.ts';
import { brush } from '../pigment.ts';
import type { Network } from '../roads/network.ts';
import { roadGrid, roadShader } from '../roads/surface.ts';
import { canopyShader } from '../street/canopy.ts';
import { closeGround, closeGroundShader, reliefShader, sheenShader } from '../street/ground.ts';
import { turf } from '../turf.ts';
import { cell, Cover, side, type Corridor } from './corridor.ts';

// Woodland, gravel, paving and bare earth at each vertex. Grass is the rest.
const lays: Record<number, [number, number, number, number]> = {
  [Cover.woods]: [255, 0, 0, 0],
  [Cover.gravel]: [0, 255, 0, 0],
  [Cover.paved]: [0, 0, 255, 0],
  [Cover.bed]: [0, 0, 0, 255],
};

// The same asphalt, turf and leaf litter as the village streets, laid by the
// measured cover instead of a painted canvas.
export function roadSurface(streets: Network) {
  const material = new T.MeshLambertMaterial();
  const lawn = turf(), maps = roadGrid(streets);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, closeGround, {
      roadIndex: { value: maps.roadIndex }, roadSpans: { value: maps.roadSpans }, turf: { value: lawn },
    });
    shader.vertexShader = 'attribute vec4 lay; varying vec4 cover;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncover=lay;');
    shader.fragmentShader = closeGroundShader + canopyShader + roadShader(streets, maps.longest) +
      'uniform sampler2D turf; varying vec4 cover;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      vec2 ground=surfacePos.xz;
      vec3 tufts=texture2D(marks,ground*.052).rgb-.5;
      vec3 fine=texture2D(marks,ground*.31).rgb-.5;
      vec3 fields=texture2D(marks,ground*.0047).rgb-.5;
      float away=length(vViewPosition);
      float near=closeUp*(1.-smoothstep(70.,240.,away));
      Road road=findRoad(ground,tufts,fine);
      footprint=mat2(dFdx(ground),dFdy(ground));
      vec2 bladeAt=ground*.32+tufts.r*.16;
      mat2 bladeSize=mat2(dFdx(bladeAt),dFdy(bladeAt));
      // Break the 4 m steps of the survey into ragged margins.
      vec4 lie=smoothstep(.34,.66,cover+.55*tufts.g+.3*fine.r);
      lie*=smoothstep(.01,.1,cover);
      float aloft=smoothstep(260.,620.,away)*lie.r;
      if(road.tar<1.||near>0.&&near<1.){
        vec3 blade=textureGrad(turf,bladeAt,bladeSize[0],bladeSize[1]).rgb;
        // Hay, clover and rushes drift across the open fields.
        vec3 grass=mix(vec3(.150,.225,.052),vec3(.315,.300,.112),smoothstep(-.28,.34,fields.r+.6*fields.g+.35*tufts.r));
        grass*=1.+.34*tufts.g+.3*fine.g+.8*(blade.r-.47);
        vec3 floorColour=vec3(.030,.066,.030)*(1.+.7*tufts.g+.4*fine.g);
        if(near>0.){
          if(lie.r<1.)grass=mix(grass,turfColour(ground,tufts,fine)*mix(vec3(1.),vec3(1.22,1.1,.9),smoothstep(-.1,.3,fields.r)),near);
          if(lie.r>0.)floorColour=mix(floorColour,woodsColour(ground,tufts,fine),near);
        }
        diffuseColor.rgb=mix(grass,floorColour,lie.r);
        groundRelief=near*dot(diffuseColor.rgb,vec3(.05));
        vec3 stones=vec3(.346,.316,.250)*(1.+.6*fine.r+.5*tufts.g);
        float grain=1.;
        if(near>0.&&lie.g+lie.b>0.){
          vec3 litter=untiled(litterMap,ground,1.7,.5+fine.r);
          grain=asphaltGrain(ground,.5+tufts.b*1.7);
          stones=mix(stones,vec3(.300,.280,.232)*(.35+1.3*dot(litter,vec3(.6,.6,.3))+.35*grain),near);
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,stones,lie.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.20,.192)*(.6+.4*grain)*(1.+.3*tufts.r),lie.b);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.150,.125,.082)*(1.+.8*tufts.g),lie.a);
      }
      if(aloft>0.&&road.tar<1.)diffuseColor.rgb=mix(diffuseColor.rgb,
        canopyColour(ground,max(length(footprint[0]),length(footprint[1])),texture2D(marks,ground*.0017).rgb),aloft);
      diffuseColor.rgb=streetColour(road,ground,diffuseColor.rgb,tufts,fine,near);
      #define receiveShadow (receiveShadow&&aloft<.98)
    `)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + reliefShader)
        .replace('#include <opaque_fragment>', sheenShader + '#include <opaque_fragment>');
  };
  brush(material, 'land');
  material.customProgramCacheKey = () => 'land-between';
  return material;
}

export function layGround(parent: T.Object3D, land: Corridor, material: T.Material) {
  const size = side * side;
  const up = new T.Vector3();
  const at = (x: number, z: number, otherwise: number) => land.height(x, z) ?? otherwise;
  for (const tile of land.tiles) {
    if (!tile.drawn.includes(1)) continue;
    const position = new Float32Array(size * 3), normal = new Int8Array(size * 4), lay = new Uint8Array(size * 4);
    const fine: number[] = [], levels = new Int16Array(size).fill(-99);
    const { heights: h, drawn } = tile;
    for (let i = 0; i < size; i++) {
      const p = i % side, q = Math.floor(i / side), x = tile.x + p * cell, z = tile.z + q * cell;
      position.set([x, h[i], z], i * 3);
      // Neighbouring tiles agree on the slope along their shared edge.
      const e = 0.01, inside = p > 0 && q > 0 && p < side - 1 && q < side - 1;
      const west = inside ? h[i - 1] : at(x - cell + e, z + (q ? -e : e), h[i]), eastward = inside ? h[i + 1] : at(x + cell - e, z + (q ? -e : e), h[i]);
      const north = inside ? h[i - side] : at(x + (p ? -e : e), z - cell + e, h[i]), below = inside ? h[i + side] : at(x + (p ? -e : e), z + cell - e, h[i]);
      up.set(west - eastward, 2 * cell, north - below).normalize().multiplyScalar(127);
      normal.set([up.x, up.y, up.z, 0], i * 4);
      const c = tile.cover[i] === 255 ? Cover.woods : tile.cover[i] & 15;
      lay.set(lays[c] ?? [0, 0, 0, 0], i * 4);
      if (drawn[i]) {
        for (const k of [i, i + 1, i + side, i + side + 1]) levels[k] = 0;
        fine.push(i, i + side, i + 1, i + side, i + side + 1, i + 1);
      }
    }
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.BufferAttribute(position, 3));
    shape.setAttribute('normal', new T.BufferAttribute(normal, 4, true));
    shape.setAttribute('lay', new T.BufferAttribute(lay, 4, true));
    shape.setIndex(fine);
    shape.computeBoundingBox();
    shape.boundingSphere = shape.boundingBox!.getBoundingSphere(new T.Sphere());
    const mesh = new T.Mesh(shape, material);
    mesh.receiveShadow = true;
    mesh.userData.coarse = coarseTile(shape, 0, 0, side, levels);
    mesh.userData.switchAt = 420;
    parent.add(mesh);
  }
}

// Ponds and the lake lie still, so a sky tint and a few ripples are enough.
export function ponds(parent: T.Object3D, land: Corridor) {
  const material = brush(new T.MeshLambertMaterial({ color: '#2c3d38' }), 'detail');
  const paint = material.onBeforeCompile.bind(material);
  material.customProgramCacheKey = () => 'pond';
  material.onBeforeCompile = (shader, renderer) => {
    paint(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 sway=texture2D(marks,surfacePos.xz*.11).rgb-.5, small=texture2D(marks,surfacePos.xz*.63).rgb-.5;
      vec3 calm=normalize(vec3(.05*sway.r+.05*small.r,1.,.05*sway.g+.05*small.g));
      vec3 toEye=normalize(cameraPosition-surfacePos);
      float graze=.05+.95*pow(1.-max(0.,dot(calm,toEye)),4.);
      #ifdef USE_FOG
        outgoingLight=mix(outgoingLight,fogColor*mix(vec3(.62,.78,.95),vec3(1.),graze),graze);
      #endif
      #include <opaque_fragment>
    `);
  };
  for (const { ring, level } of land.header.water) {
    const shape = new T.ShapeGeometry(new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    const mesh = new T.Mesh(shape, material);
    mesh.position.y = level - 0.12;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}
