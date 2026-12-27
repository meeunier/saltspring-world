import { readMap } from './network/read.ts';
import { finishes, waterline } from './gpu/bindings.ts';
import { yieldToInput } from './refine';
import { crossings, drives, network, projection, type Road } from './roads/network';
import { roadGrid, roadShader, roadTexture } from './roads/surface';
import { canopyShader } from './street/canopy';
import { closeGround, closeGroundShader, reliefShader, sheenShader } from './street/ground';
import { harbourHouse } from './downtown/harbour-house';
import { hotelFootprint } from './downtown/hotel-layout';
import { asphalt, grounds, layParking, parkedCars, stalls, surfaces, type Parking } from './downtown/parking';
import { Structures, type Measured, type Survey } from './downtown/structures';
import type { Obstacles } from './obstacles';
import { car } from './downtown/car';
import { marinersLoft } from './downtown/loft';
import { finishSashes, shadeShops } from './downtown/background';
import { downtown } from './downtown/buildings';
import { coastGuard } from './waterfront/wharf';
import { turf } from './turf';
import { estateRoads } from './hastings/drive';
import { estateClearing, estatePaths } from './hastings/layout';
import { brush } from './pigment';
import * as T from 'three';
import { Model, pick, random, type Point } from './model';

type Building = { rings: Point[][]; height: number; base: number };
type Streets = { buildings: Building[]; roads: Road[]; parking?: Point[][]; survey: Survey; stalls: Parking };
type Ground = (x: number, z: number) => number;

const mapUrl = new URL('./ganges-osm.json', import.meta.url).href;
const surveyUrl = new URL('./ganges-survey.json', import.meta.url).href;
const stallsUrl = new URL('./ganges-parking.json', import.meta.url).href;
export async function streets(): Promise<Streets> {
  const [town, survey, stalls] = await Promise.all([mapUrl, surveyUrl, stallsUrl].map(url => readMap(url, response => response.json())));
  if (!town?.buildings?.length || !town.roads?.length || !stalls?.rows || survey?.buildings?.length !== town.buildings.length) throw Error('Incomplete town data');
  document.querySelector<HTMLAnchorElement>('#town-data')!.href = mapUrl;
  return { ...town, survey, stalls };
}

// Draw the street surfaces onto the same terrain mesh as the forest floor.
export async function village(scene: T.Scene, town: Streets, ground: Ground, obstacles: Obstacles, detail = Infinity) {
  layParking(town.stalls);
  const paint = document.createElement('canvas');
  const size = 2048,
    span = 1700;
  paint.width = paint.height = size;
  const ctx = paint.getContext('2d')!;
  ctx.scale(size / span, size / span);
  ctx.translate(680, 830);
  ctx.lineJoin = ctx.lineCap = 'round';
  const buildings = new Model();
  function path(points: Point[]) {
    ctx.beginPath();
    points.forEach(([x, z]) => ctx.lineTo(x, z));
  }
  function lot(points: Point[], color = asphalt) {
    path(points);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function line(points: Point[], color: string, width: number) {
    path(points);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (const [colour, area] of grounds) lot(area, colour);
  // Playing fields west of Lower Ganges Road.
  for (const [x, z, angle, w, h] of [
    [-361, 261, -0.5, 63, 111],
    [-203, 328, 0, 82, 36],
  ]) {
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(angle);
    // Mown in broad passes, bare in front of each goal.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#77934a' : '#728e46';
      ctx.fillRect(-w / 2, -h / 2 + (i * h) / 10, w, h / 10 + 0.3);
    }
    ctx.lineWidth = 0.48;
    ctx.strokeStyle = '#c9d2a6';
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    line(
      [
        [-w / 2, 0],
        [w / 2, 0],
      ],
      '#c9d2a6',
      0.42,
    );
    for (const side of [-1, 1]) ctx.strokeRect(-w * 0.25, side * h * 0.5, w * 0.5, -side * h * 0.12);
    ctx.restore();
  }
  for (const area of town.parking ?? []) lot(area);
  for (const { corners } of stalls) lot(corners);
  for (const [colour, area] of surfaces) lot(area, colour);
  const roads = town.roads;
  const streets = network([...estateRoads(roads), ...drives], crossings);
  const structures = new Structures(buildings, ground, obstacles, town.survey.palette, (x, z) =>
    streets.nearby(x, z).some((s) => s[6] > 0 && projection(s, x, z) < 0));
  // Footpaths retain their original paint. Vehicle lanes use metre-scale
  // distances on the terrain, independent of the village canvas resolution.
  for (const r of roads) if (r.kind === 'path') line(r.path, '#b3a586', 3.5);
  for (const r of roads) if (r.kind === 'path') line(r.path, '#c1b397', 1.6);
  estatePaths(ctx);
  let slice = performance.now();
  const handBuilt = ({ at: [x, z], modelled }: Measured) =>
    modelled || estateClearing(x, z) || hotelFootprint(x, z) || ground(x, z) < 0;
  const { buildings: measured, extra } = town.survey;
  for (const [rings, roofs] of [
    ...town.buildings.map((b, i) => [b.rings, measured[i]] as const),
    ...extra.map((e): readonly [Point[][], Measured] => [[e.ring], e]),
  ]) {
    if (performance.now() - slice > 12) {
      await yieldToInput();
      slice = performance.now();
    }
    if (!handBuilt(roofs)) structures.build(rings, roofs, detail);
    // Soft contact shadow down the edge of each wall.
    path(rings[0]);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(17,32,44,.24)';
    for (const stroke of [8, 4, 2]) {
      ctx.lineWidth = stroke;
      ctx.stroke();
    }
  }
  await yieldToInput();
  structures.finish(scene);
  harbourHouse(scene, ground);
  coastGuard(buildings);
  for (const { x, z, yaw, colour } of parkedCars(streets)) car(buildings, x, ground(x, z), z, colour, yaw);
  downtown(scene, ground);
  marinersLoft(scene, ground);
  for (let j = 0; j < 32; j++) {
    const x = -106 + Math.sin(j * 5.7) * 3,
      z = 209 + j * 0.77;
    buildings.shrub(
      x,
      ground(x, z) + 0.48,
      z,
      2.28,
      1.83,
      2.53,
      ['#6c832e', '#60763e', '#99592e', '#7d913e'][j % 4],
      j,
    );
  }
  // The arbutus and firs on the bank above the boatyard.
  for (const [x, z] of [[-64, -171], [-88, -209], [-101, -216], [-53, -195]])
    buildings.tree(x, ground(x, z), z, 8 + random() * 7, true, true, z === -171 ? 'arbutus' : 'douglas');
  // The low stone edge along Grace Point continues past the floatplane pier.
  for (let i = 0; i < 140; i++) {
    const x = 160 + i * 1.12,
      z = 451 + (x - 160) * 0.67 + Math.sin(i * 1.7) * 1.3;
    const size = 3.8 + random() * 3;
    buildings.rock(x, 0.5, z, size, size * 0.82, size, pick(['#a49a85', '#9a8e77', '#746b5b', '#938472']), i);
  }
  // Low planting along the park and rocky point, with gaps at wharves.
  for (let i = 0; i < 150; i++) {
    const x = 164 + random() * 151,
      z = 453 + (x - 160) * 0.68 + random() * 6;
    const size = 1 + random() * 4;
    buildings.shrub(
      x,
      ground(x, z) + 0.7,
      z,
      size * 1.35,
      size,
      size,
      pick(['#718226', '#456938', '#aca12f', '#355232']),
      x,
    );
  }
  await yieldToInput();
  buildings.bake(scene);
  finishSashes(scene);
  shadeShops(ctx);
  const map = new T.CanvasTexture(paint);
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  const lawnDetail = turf();
  let roadMaps: ReturnType<typeof roadGrid> | undefined, roadsMap: T.Texture | undefined;
  const surface = new T.MeshLambertMaterial({ vertexColors: true, map });
  surface.userData.contacts = { value: null };
  surface.userData.soil = { value: null };
  surface.userData.pasture = { value: null };
  finishes.set(surface, { type: 'road', index: () => (roadsMap ??= roadTexture(streets)), streets, turf: lawnDetail });
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.tide = waterline;
    shader.uniforms.contacts = surface.userData.contacts;
    shader.uniforms.soil = surface.userData.soil;
    shader.uniforms.pasture = surface.userData.pasture;
    roadMaps ??= roadGrid(streets);
    shader.uniforms.roadIndex = { value: roadMaps.roadIndex };
    shader.uniforms.roadSpans = { value: roadMaps.roadSpans };
    shader.uniforms.turf = { value: lawnDetail };
    Object.assign(shader.uniforms, closeGround);
    shader.fragmentShader =
      closeGroundShader + canopyShader + roadShader(streets, roadMaps.longest) +
      'uniform float tide;\nuniform sampler2D turf, soil, contacts, pasture;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '').replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      // Vary the lawn in world metres. Keep the field boundaries and paths
      // on the survey grid, allowing small irregularities along the edges.
      vec2 ground=surfacePos.xz;
      vec3 tufts=texture2D(marks,ground*.052).rgb-.5;
      vec3 fine=texture2D(marks,ground*.31).rgb-.5;
      float grass=smoothstep(.015,.07,diffuseColor.g-diffuseColor.r);
      vec4 street=texture2D(map,vMapUv+grass*(.17*tufts.gb+.11*fine.rg)/1700.);
      // The canvas ends at the village. Past it the sampler repeats the last texel.
      vec2 rim=abs(vMapUv-.5);
      street.a*=1.-smoothstep(.485,.499,max(rim.x,rim.y));
      float path=mix(street.a,smoothstep(.20,.76,street.a+fine.g*.23+fine.b*.11),grass);
      float near=closeUp*(1.-smoothstep(70.,240.,length(vViewPosition)));
      // Solid asphalt hides everything painted below it.
      Road road=findRoad(ground,tufts,fine);
      // Measure every footprint before the branches, where GPUs still agree on it.
      footprint=mat2(dFdx(ground),dFdy(ground));
      vec2 bladeAt=ground*.32+tufts.r*.16, strawAt=ground*.49+tufts.gb*.13;
      mat2 bladeSize=mat2(dFdx(bladeAt),dFdy(bladeAt)), strawSize=mat2(dFdx(strawAt),dFdy(strawAt));
      if(road.tar<1. || near>0.&&near<1.){
      vec3 blade=textureGrad(turf,bladeAt,bladeSize[0],bladeSize[1]).rgb;
      float hue=tufts.r*.72+tufts.b*.36+fine.r*.26;
      vec3 lawn=mix(vec3(.72,.91,.77),vec3(1.33,1.07,1.),.5+hue);
      lawn*=1.+.36*tufts.g+.32*fine.g+.32*fine.b+.93*(blade.r-.47);
      lawn+=vec3(.65,.37,.11)*blade.b;
      diffuseColor.rgb*=mix(vec3(1.),lawn,grass);
      diffuseColor.rgb=mix(diffuseColor.rgb,street.rgb*(1.+.25*fine.g+.4*(blade.g-.5)),path);
      // Keep the trampled grass below the stems, clear of paths and crop rows.
      float field = length((ground + vec2(92.,373.)) * vec2(1.12,.88));
      if (field < 34. && vViewPosition.z < 65.) {
        vec3 litter = textureGrad(pasture,strawAt,strawSize[0],strawSize[1]).rgb;
        if (litter.g > 0.) {
          float cover = (1.-smoothstep(19.,34.,field)) * (1.-smoothstep(30.,65.,vViewPosition.z));
          vec3 sod = litter * vec3(.26,.49,.32);
          sod *= .88 + .72*tufts.g + .33*tufts.r + .32*fine.r;
          diffuseColor.rgb = mix(diffuseColor.rgb,sod,cover*grass*(1.-path)*.84);
        }
      }
      // Replace the painted ground with photographed turf, leaf litter and
      // asphalt around the visitor. The aerial colours fade in beyond it.
      if(near>0.){
        float woods=1.-smoothstep(.05,.13,dot(vColor.rgb,vec3(.3,.6,.1)));
        // Tree and wall shadows share the canvas as translucent paint.
        float laid=smoothstep(.8,.97,street.a);
        float living=near*grass*(1.-laid);
        if(living>0.){
          float litter=max(woods,smoothstep(.24,.5,tufts.g+.4*fine.g)*.7);
          vec3 floorColour=vec3(0.);
          if(litter<1.)floorColour=turfColour(ground,tufts,fine)*(1.-litter);
          if(litter>0.)floorColour+=woodsColour(ground,tufts,fine)*litter;
          floorColour*=1.-.5*street.a*(1.-laid);
          diffuseColor.rgb=mix(diffuseColor.rgb,floorColour,living);
          groundRelief=living*dot(floorColour,vec3(.05));
        }
        // The lots are painted in greys and the footpaths in warmer tones.
        float lot=near*laid*(1.-smoothstep(.02,.075,street.r-street.b));
        if(lot>0.){
        float stone=asphaltGrain(ground,.5+tufts.b*1.7);
        vec3 worn=vec3(.176,.173,.165)*(1.+.5*tufts.r+.3*tufts.g+.16*fine.g)*(.6+.4*pow(stone,1.35));
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(street.rgb*(.55+.45*stone),worn,.72),lot*step(dot(street.rgb,vec3(.333)),.5));
        groundRelief=mix(groundRelief,stone*.0042,lot);
        tarSheen=lot;
        }
      }
      }
      float aloft=smoothstep(260.,620.,length(vViewPosition))*(1.-path)*(1.-smoothstep(.045,.11,dot(vColor.rgb,vec3(.3,.6,.1))));
      if(aloft>0.&&road.tar<1.)diffuseColor.rgb=mix(diffuseColor.rgb,
        canopyColour(ground,max(length(footprint[0]),length(footprint[1])),texture2D(marks,ground*.0017).rgb),aloft);
      diffuseColor.rgb=streetColour(road,ground,diffuseColor.rgb,tufts,fine,near);
      vec2 patchUv=(ground+vec2(150.,340.))/256.;
      if(all(greaterThan(patchUv,vec2(0.))) && all(lessThan(patchUv,vec2(1.)))){
        float shadow=texture2D(contacts,patchUv).r;
        diffuseColor.rgb*=.32+.68*shadow;
        vec3 soilSample=texture2D(soil,ground*.22+tufts.gb*.079).rgb;
        if(soilSample.r+soilSample.g+soilSample.b>.0){
          float green=grass*(1.-path);
          float bank=(1.-smoothstep(2.5,4.,surfacePos.y));
          float grain=mix(mix(soilSample.g,soilSample.r,green),soilSample.b,bank);
          // Fine crushed stone along the guest lane. Fade into the
          // broad gravel sample before the pebbles become subpixel.
          float court=min(length(ground-vec2(12.,-240.)),length(ground-vec2(-112.,-146.))+9.);
          if(court<34. && vViewPosition.z<28.){
            float chips=texture2D(soil,ground*.83+fine.gb*.033).g;
            float weight=path*(1.-smoothstep(19.,34.,court))*(1.-smoothstep(10.,28.,vViewPosition.z));
            grain+=weight*(chips-.5)*1.64;
          }
          diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.82,.86),green);
          // Irregular moss and dry tips at the margin of the garden paths.
          float edge = 4. * path * green;
          diffuseColor.rgb *= mix(vec3(1.),vec3(.67,.69,.53),edge);
          diffuseColor.rgb *= 1.+green*(.45*tufts.b + .39*(soilSample.r-.5));
          diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.69,.75),bank);
          diffuseColor.rgb*=max(.29,1.+(grain-.5)*1.13+fine.g*.13);
        }
      }
      float dry=smoothstep(.04,.83,surfacePos.y-tide+.26*tufts.r+.16*fine.g);
      diffuseColor.rgb*=mix(vec3(.48,.57,.59),vec3(1.),dry);
      // The canopy has its own shade. The sun's map would end in a hard edge across it.
      #define receiveShadow (receiveShadow&&aloft<.98)
    `,
      ).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + reliefShader)
        .replace('#include <opaque_fragment>', sheenShader + '#include <opaque_fragment>');
  };
  brush(surface, 'land');
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const pen = shade.getContext('2d')!;
  const gradient = pen.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, '#081b2a9c');
  gradient.addColorStop(0.6, '#0b202b55');
  gradient.addColorStop(1, '#0b202b00');
  pen.fillStyle = gradient;
  pen.fillRect(0, 0, 64, 64);
  const shadeTree = (x: number, z: number, r: number) => ctx.drawImage(shade, x - r, z - r, r * 2, r * 2);
  return {
    streets,
    surface,
    shadeTree,
    uv: (x: number, z: number) => [(x + 680) / span, 1 - (z + 830) / span],
  };
}
