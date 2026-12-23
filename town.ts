import { readMap } from './network/read.ts';
import { finishes } from './gpu/bindings.ts';
import { yieldToInput } from './refine';
import { crossings, drives, network, type Road } from './roads/network';
import { roadGrid, roadShader, roadTexture } from './roads/surface';
import { closeGround, closeGroundShader, reliefShader, sheenShader } from './street/ground';
import { harbourHouse } from './downtown/harbour-house';
import { hotelFootprint } from './downtown/hotel-layout';
import type { Obstacles } from './obstacles';
import { car } from './downtown/car';
import { marinersLoft } from './downtown/loft';
import { finishSashes, sash, shadeShops } from './downtown/background';
import { downtown } from './downtown/buildings';
import { insideFront } from './downtown/layout';
import { coastGuard } from './waterfront/wharf';
import { turf } from './turf';
import { estateRoads } from './hastings/drive';
import { estateClearing, estatePaths } from './hastings/layout';
import { brush } from './pigment';
import * as T from 'three';
import { Model, pick, random, type Point } from './model';

type Building = { rings: Point[][]; height: number; base: number };
type Streets = { buildings: Building[]; roads: Road[]; parking?: Point[][] };
type Ground = (x: number, z: number) => number;

const mapUrl = new URL('./ganges-osm.json', import.meta.url).href;
export async function streets(): Promise<Streets> {
  const town = await readMap(mapUrl, response => response.json());
  if (!town?.buildings?.length || !town.roads?.length) throw Error('Incomplete town data');
  document.querySelector<HTMLAnchorElement>('#town-data')!.href = mapUrl;
  return town;
}

// Draw the street surfaces onto the same terrain mesh as the forest floor.
export async function village(scene: T.Scene, town: Streets, ground: Ground, obstacles: Obstacles, aerial = false) {
  const paint = document.createElement('canvas');
  const size = 2048,
    span = 1700;
  paint.width = paint.height = size;
  const ctx = paint.getContext('2d')!;
  ctx.scale(size / span, size / span);
  ctx.translate(680, 830);
  ctx.lineJoin = ctx.lineCap = 'round';
  const buildings = new Model();
  const roofMesh = new Architecture(buildings, ground, obstacles);
  function path(points: Point[]) {
    ctx.beginPath();
    points.forEach(([x, z]) => ctx.lineTo(x, z));
  }
  function lot(points: Point[], color = '#989895') {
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
  lot(
    [
      [-439, 176],
      [-369, 173],
      [-280, 284],
      [-293, 340],
      [-371, 343],
      [-420, 245],
    ],
    '#79984f',
  );
  lot(
    [
      [-254, 306],
      [-151, 306],
      [-144, 349],
      [-254, 349],
    ],
    '#82a653',
  );
  lot(
    [
      [11, 634],
      [90, 557],
      [137, 586],
      [104, 660],
      [78, 678],
    ],
    '#86a256',
  );
  lot(
    [
      [-130, -238],
      [-113, -237],
      [-88, -203],
      [-65, -184],
      [-69, -168],
      [-86, -158],
      [-98, -146],
      [-111, -142],
      [-129, -152],
      [-129, -169],
      [-135, -173],
      [-135, -184],
      [-129, -187],
    ],
    '#96958f',
  );
  lot(
    [
      [-126, -155],
      [-102, -155],
      [-99, -167],
      [-86, -160],
      [-98, -146],
      [-110, -138],
      [-123, -132],
      [-124, -141],
    ],
    '#898c8c',
  );
  lot([
    [-43, 395],
    [12, 392],
    [35, 406],
    [61, 406],
    [65, 452],
    [-22, 451],
  ]);
  lot([
    [-42, 464],
    [45, 462],
    [41, 491],
    [8, 491],
    [6, 510],
    [-20, 509],
  ]);
  lot([
    [5, 552],
    [90, 446],
    [118, 464],
    [18, 569],
  ]);
  lot([
    [82, 558],
    [135, 495],
    [171, 524],
    [134, 570],
  ]);
  lot([
    [-35, 653],
    [3, 613],
    [78, 670],
    [47, 707],
  ]);
  lot([
    [-254, 367],
    [-82, 366],
    [-81, 409],
    [-238, 409],
  ]);
  lot([
    [-55, 278],
    [-38, 273],
    [-25, 352],
    [-45, 357],
  ]);
  // Playing fields west of Lower Ganges Road.
  for (const [x, z, angle, w, h] of [
    [-361, 261, -0.5, 63, 111],
    [-203, 328, 0, 82, 36],
  ]) {
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(angle);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#889938' : '#7a8e37';
      ctx.fillRect(-w / 2, -h / 2 + (i * h) / 10, w, h / 10 + 0.3);
    }
    ctx.lineWidth = 0.48;
    ctx.strokeStyle = '#dce1ad';
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    line(
      [
        [-w / 2, 0],
        [w / 2, 0],
      ],
      '#dce1ad',
      0.42,
    );
    for (const side of [-1, 1]) ctx.strokeRect(-w * 0.25, side * h * 0.5, w * 0.5, -side * h * 0.12);
    ctx.restore();
  }
  lot(
    [
      [77, 527],
      [135, 481],
      [181, 517],
      [134, 578],
      [108, 563],
    ],
    '#90877b',
  );
  lot(
    [
      [-105, 553],
      [-55, 548],
      [-43, 606],
      [-112, 604],
    ],
    '#938574',
  );
  // Court, pavement and the shop terraces on both sides of Purvis.
  lot([
    [-30, 410],
    [43, 406],
    [72, 409],
    [100, 440],
    [85, 490],
    [50, 532],
    [7, 551],
    [-15, 508],
  ]);
  lot([
    [74, 524],
    [129, 473],
    [177, 513],
    [143, 565],
    [114, 558],
  ]);
  lot([
    [-69, 458],
    [-39, 460],
    [-18, 538],
    [-60, 541],
  ]);
  lot([
    [-133, 554],
    [-12, 554],
    [-12, 597],
    [-133, 597],
  ]);
  for (const area of town.parking ?? []) lot(area);
  // Rainbow Road school, hall forecourt and the two driveways uphill
  // from Lower Ganges Road, aligned with the CRD shoreline orthophoto.
  lot([
    [-133, 340],
    [-131, 316],
    [-106, 303],
    [-83, 307],
    [-67, 324],
    [-72, 347],
    [-91, 329],
  ]);
  lot([
    [-200, 230],
    [-186, 185],
    [-157, 188],
    [-178, 231],
  ]);
  lot([
    [-216, -115],
    [-159, -121],
    [-156, -100],
    [-170, -58],
    [-206, -50],
  ]);
  const roads = town.roads;
  const streets = network([...estateRoads(roads), ...drives], crossings);
  // Footpaths retain their original paint. Vehicle lanes use metre-scale
  // distances on the terrain, independent of the village canvas resolution.
  for (const r of roads) if (r.kind === 'path') line(r.path, '#b3a586', 3.5);
  for (const r of roads) if (r.kind === 'path') line(r.path, '#c1b397', 1.6);
  estatePaths(ctx);
  const occupancy = document.createElement('canvas');
  occupancy.width = occupancy.height = size;
  const mask = occupancy.getContext('2d')!;
  mask.drawImage(paint, 0, 0);
  // Paint after copying the forest mask to preserve the shared random sequence.
  lot([[-191, -138], [-172, -130], [-159, -155], [-161, -172],
    [-169, -184], [-179, -182], [-183, -160]], '#878684');
  mask.setTransform(ctx.getTransform());
  // Allow for the width of each crown along streets and around roofs.
  // Retain the original round end caps for the seeded tree exclusion mask.
  mask.save();
  mask.lineCap = mask.lineJoin = 'round';
  for (const road of [...roads, ...drives]) {
    mask.beginPath();
    for (const [x, z] of road.path) mask.lineTo(x, z);
    mask.lineWidth = { path: 3.5, service: 6.3, secondary: 12.9, drive: 5 }[road.kind] ?? 9.4;
    mask.stroke();
  }
  mask.restore();
  for (const road of roads) {
    mask.beginPath();
    for (const [x, z] of road.path) mask.lineTo(x, z);
    mask.lineWidth = { path: 4.6, service: 13.4, secondary: 20, drive: 5 }[road.kind] ?? 16.5;
    mask.stroke();
  }
  mask.lineWidth = 15;
  let slice = performance.now();
  for (const b of town.buildings) {
    if (performance.now() - slice > 12) {
      await yieldToInput();
      slice = performance.now();
    }
    mask.beginPath();
    for (const [x, z] of b.rings[0]) mask.lineTo(x, z);
    mask.fill();
    mask.stroke();
    roofMesh.build(b, aerial);
    // Soft contact shadow down the edge of each wall.
    path(b.rings[0]);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(17,32,44,.24)';
    for (const stroke of [8, 4, 2]) {
      ctx.lineWidth = stroke;
      ctx.stroke();
    }
  }
  await yieldToInput();
  roofMesh.finish(scene);
  harbourHouse(scene, ground);
  coastGuard(buildings);
  const noTrees = mask.getImageData(0, 0, size, size).data;
  function clear(x: number, z: number) {
    const i = Math.floor(((x + 680) * size) / span),
      j = Math.floor(((z + 830) * size) / span);
    if (z > 280 && z < 750 && x > -250 && x < 200 && insideFront(x, z, 19)) return true;
    return i >= 0 && j >= 0 && i < size && j < size && noTrees[(j * size + i) * 4 + 3] > 0;
  }
  for (const [x, z, count, angle] of [
    [26, 412, 9, 0],
    [38, 414, 9, 0],
    [21, 412, 7, 0],
    [23, 461, 9, 0],
    [30, 461, 9, 0],
    [53, 462, 8, 0],
    [59, 462, 8, 0],
    [-8, 461, 11, 1.57],
    [106, 522, 8, -0.68],
    [-86, 382, 17, -1.57],
    [6, 639, 12, 0.65],

    [118, 542, 10, -0.7],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = x + Math.sin(angle) * i * 3.2,
        b = z + Math.cos(angle) * i * 3.2;
      if (clear(a, b) && ground(a, b) > 2 && !insideFront(a, b, 5)) {
        const u = Math.cos(angle) * 2.8,
          v = -Math.sin(angle) * 2.8;
        line(
          [
            [a - u, b - v],
            [a + u, b + v],
          ],
          '#d8d4c5',
          0.32,
        );
        if (random() < 0.23) continue;
        const cx = a + Math.sin(angle) * 1.6,
          cz = b + Math.cos(angle) * 1.6,
          y = ground(cx, cz);
        const color = pick(['#e7e7dd', '#a4a9aa', '#aa3d34', '#354155', '#eff1ed', '#537886']);
        car(buildings, cx, y, cz, color, angle);
      }
    }
  }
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
  for (const [x, z, height] of [
    [19, 404],
    [38, 445],
    [34, 449],
    [-14, 462.5],
    [59, 488],
    [-50, 444.5, 9.7],
    [5, 392],
    [67, 477],
  ]) {
    buildings.tree(x, ground(x, z), z, height ?? 6.8 + Math.sin(x), true, true,
      [19, 34, -50, 67].includes(x) ? 'arbutus' : undefined);
  }
  for (const [x, z] of [
    [145, 486],
    [121, 492],
    [90, 526],
    [156, 567],
    [108, 580],
    [174, 556],
    [161, 536],
    [126, 587],
    [54, 561],
    [78, 551],
    [78, 540],
    [87, 597],
    [30, 593],
    [99, 626],
    [43, 668],
    [0, 489],
    [-28, 507],
    [-29, 481],
    [-40, 404],
    [-23, 370],
    [12, 388],
    [22, 457],
    [-93, 428],
    [-90, 448],
    [-95, 479],
    [-109, 561],
    [-145, 593],
    [-130, 553],
    [-64, -171],

    [-88, -209],
    [-101, -216],
    [-53, -195],
    [36, 403],
    [40, 442],
    [14, 481],
    [72, 567],
    [82, 576],
    [86, 601],
    [83, 637],
    [55, 633],
    [7, 669],
    [-46, 461],
    [-50, 443],
    [-61, 425],
    [-66, 390],
    [-70, 369],
    [-7, 557],
    [-41, 585],
    [-20, 600],
    [11, 585],
    [68, 535],
    [7, 512],
  ]) {
    if (insideFront(x, z, 16)) continue;
    const y = ground(x, z);
    buildings.tree(
      x,
      y,
      z,
      8 + random() * 7,
      true,
      true,
      z === -171 ? 'arbutus' : z < 0 ? 'douglas' : undefined,
    );
  }
  for (const [cx, cz, r, count] of [
    [75, 626, 31, 18],
    [232, 539, 39, 25],
    [30, 383, 16, 8],
    [-136, 489, 40, 20],
    [-3, 668, 28, 15],
    [-57, 303, 17, 9],
    [205, 587, 30, 10],
  ]) {
    for (let i = 0; i < count; i++) {
      const x = cx + (random() - 0.5) * r * 2,
        z = cz + (random() - 0.5) * r * 2,
        y = ground(x, z);
      if (y < 2 || insideFront(x, z, 17) || (cx === 30 && Math.abs(x - 21.75 + (z - 391.3) * 0.76) < 4))
        continue;
      const size = 5 + random() * 7;
      buildings.tree(x, y, z, size * 1.34, true, true);
    }
  }
  for (const [x, z, count, dx, dz] of [
    [-128, 324, 7, 2.97, -1.71],
    [-189, 216, 8, 0.8, -3.2],
    [-187, -109, 7, 3.1, 0],
    [120, 514, 8, 2.55, 1.94],
    [107, 528, 8, 2.55, 1.94],
    [96, 546, 6, 2.4, 1.8],
    [77, 491, 7, 1.96, -2.35],
    [-96, 583, 10, 3.1, 0],
    [-7, 402, 9, 4, 0],

    [-105, 371, 20, -4, 0],
    [-116, 396, 25, -4, 0],
    [-16, 472, 9, 3.6, 0],

    [4, 655, 16, 3, 2.4],
    [6, 647, 15, 3, 2.4],
    [-38, 317, 7, 0, 3.4],
  ]) {
    for (let i = 0; i < count; i++) {
      if (random() < 0.22) continue;
      const a = x + i * dx,
        b = z + i * dz,
        y = ground(a, b),
        angle = Math.atan2(dx, dz);
      if (insideFront(a, b, 4)) continue;
      const colour = pick(['#e3e6e5', '#aa3826', '#596473', '#fcfaf7', '#46638a']);
      // The former end space overlaps the Lower Ganges sidewalk. Keep the
      // original random draw and park beside the Purvis Lane entrance.
      if (a === -16 && b === 472) car(buildings, -3.2, ground(-3.2, 462.6), 462.6, colour, angle);
      else car(buildings, a, y, b, colour, angle);
    }
  }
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
    shader.uniforms.contacts = surface.userData.contacts;
    shader.uniforms.soil = surface.userData.soil;
    shader.uniforms.pasture = surface.userData.pasture;
    roadMaps ??= roadGrid(streets);
    shader.uniforms.roadIndex = { value: roadMaps.roadIndex };
    shader.uniforms.roadSpans = { value: roadMaps.roadSpans };
    shader.uniforms.turf = { value: lawnDetail };
    Object.assign(shader.uniforms, closeGround);
    shader.fragmentShader =
      closeGroundShader + roadShader(streets, roadMaps.longest) +
      'uniform sampler2D turf, soil, contacts, pasture;\n' +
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
          float court=length(ground-vec2(12.,-240.));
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
    clear,
    shadeTree,
    uv: (x: number, z: number) => [(x + 680) / span, 1 - (z + 830) / span],
  };
}

class Architecture {
  vertices: number[] = [];
  colors: number[] = [];
  constructor(
    private details: Model,
    private ground: Ground,
    private obstacles: Obstacles,
  ) {}
  face(a: Point, b: Point, c: Point, ya: number, yb: number, yc: number, color: T.Color) {
    this.vertices.push(a[0], ya, a[1], b[0], yb, b[1], c[0], yc, c[1]);
    for (let j = 0; j < 3; j++) this.colors.push(color.r, color.g, color.b);
  }
  build({ rings, height, base }: Building, aerial: boolean) {
    const outer = rings[0];
    const xs = outer.map((p) => p[0]),
      zs = outer.map((p) => p[1]);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2,
      z = (Math.min(...zs) + Math.max(...zs)) / 2;
    const near = (a: number, b: number) => Math.hypot(x - a, z - b) < 9;
    if (
      insideFront(x, z, 3) ||
      near(152, 428) || // Both wharf buildings are modelled together.
      near(-120, 220) ||
      near(-5, 428) ||
      near(42, 513) ||
      near(153, 510) ||
      near(145, 554) ||
      near(108, 528) ||
      near(-45, 645) ||
      near(-6, 603) ||
      near(-120, 668) ||
      near(-72, 675) ||
      near(82, 479) ||
      near(77, 500) ||
      near(-86, 377)
    )
      return;
    if (near(-81, -175) || near(-114, -162) || near(-114, -198) || estateClearing(x, z)) return;
    const ground = this.ground(x, z);
    if (ground < 0) return;
    const y = Math.max(2.8, ground);
    const top = y + Math.max(4.5, height),
      bottom = base ? y + base : y - 6;
    const ringPoints = rings.map((r) => r.slice(0, -1).map(([a, b]) => new T.Vector2(a, b)));
    const triangles = T.ShapeUtils.triangulateShape(ringPoints[0], ringPoints.slice(1));
    const pts = ringPoints.flat().map((p) => p.toArray() as Point);
    const roof = new T.Color(
      pick(['#754e37', '#605452', '#916349', '#515561', '#a49a84', '#677784', '#813f2c', '#446966', '#b6b2a9']),
    );
    const wall = new T.Color(pick(['#eedec2', '#e4dac9', '#eeeae4', '#b5bbb7', '#b69273', '#c6beaa']));
    // Keep the two palette draws above so later scenery stays unchanged.
    if (hotelFootprint(x, z)) return;
    // Follow the longest wall for the ridge. Split crossing triangles at the peak.
    let angle = 0,
      length = 0;
    for (let i = 1; i < outer.length; i++) {
      const dx = outer[i][0] - outer[i - 1][0],
        dz = outer[i][1] - outer[i - 1][1];
      if (Math.hypot(dx, dz) > length) {
        angle = Math.atan2(dz, dx);
        length = Math.hypot(dx, dz);
      }
    }
    // Outside the central waterfront, an oriented wall and roof pair is
    // enough for the opening view. Keep the usual exclusions and colours.
    if (aerial && Math.hypot(x - 95, z - 420) > 100) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const u = outer.map(([a, b]) => c * a + s * b);
      const v = outer.map(([a, b]) => c * b - s * a);
      const centreU = (Math.min(...u) + Math.max(...u)) / 2;
      const centreV = (Math.min(...v) + Math.max(...v)) / 2;
      const cx = centreU * c - centreV * s, cz = centreU * s + centreV * c;
      const length = Math.max(...u) - Math.min(...u), span = Math.max(...v) - Math.min(...v);
      this.details.box(cx, (bottom + top) / 2 - 0.5, cz, length, top - bottom - 1, span, '#' + wall.getHexString(), -angle);
      this.details.box(cx, top - 0.55, cz, length + 0.5, 0.9, span + 0.5, '#' + roof.getHexString(), -angle);
      return;
    }
    const offset = ([a, b]: Point) => (b - z) * Math.cos(angle) - (a - x) * Math.sin(angle);
    const width = Math.max(1, ...outer.map((p) => Math.abs(offset(p))));
    const rise = Math.min(width * 0.49, Math.max(1.95, height * 0.42), 4.3);
    const ridge = (p: Point) => top - (rise * Math.abs(offset(p))) / width;
    function intersect(a: Point, b: Point): Point {
      const t = offset(a) / (offset(a) - offset(b));
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    function clip(poly: Point[], side: number) {
      const result: Point[] = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length],
          u = side * offset(a),
          v = side * offset(b);
        if (u >= 0) result.push(a);
        if (u * v < 0) result.push(intersect(a, b));
      });
      return result;
    }
    for (const tri of triangles) {
      this.obstacles.roof(pts[tri[0]], pts[tri[1]], pts[tri[2]], top);
      for (const side of [1, -1]) {
        const poly = clip(
          tri.map((i) => pts[i]),
          side,
        );
        for (let j = 2; j < poly.length; j++) {
          const [a, b, c] = [poly[0], poly[j - 1], poly[j]];
          this.face(c, b, a, ridge(c), ridge(b), ridge(a), roof);
        }
      }
    }
    if (x > -360 && x < 300 && z > -320 && z < 690 && width > 5) {
      const tri = triangles.reduce((best, next) => {
        function area(ids: number[]) {
          const [a, b, c] = ids.map((i) => pts[i]);
          return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
        }
        return area(next) > area(best) ? next : best;
      }, triangles[0]);
      if (tri) {
        const cx = tri.reduce((v, i) => v + pts[i][0] / 3, 0),
          cz = tri.reduce((v, i) => v + pts[i][1] / 3, 0);
        const h = ridge([cx, cz]);
        this.details.box(cx, h + 0.18, cz, 1.45, 1.63, 1.04, '#95755d', -angle);
        this.details.box(cx, h + 1.06, cz, 1.64, 0.18, 1.26, '#52433c', -angle);
      }
    }
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1],
          b = ring[i];
        const pieces = offset(a) * offset(b) < 0 ? [a, intersect(a, b), b] : [a, b];
        for (let j = 1; j < pieces.length; j++) {
          const s = pieces[j - 1],
            e = pieces[j];
          this.face(s, e, s, bottom, bottom, ridge(s), wall);
          this.face(s, e, e, ridge(s), bottom, ridge(e), wall);
        }
        if (x < -330 || z < -305 || z > 710 || x > 320) continue;
        const dx = b[0] - a[0],
          dz = b[1] - a[1],
          d = Math.hypot(dx, dz);
        const yaw = -Math.atan2(dz, dx);
        if (d > 2.3) {
          for (let j = 1; j < pieces.length; j++) {
            const c = pieces[j - 1],
              e = pieces[j],
              h0 = ridge(c),
              h1 = ridge(e);
            const span = Math.hypot(c[0] - e[0], c[1] - e[1]);
            this.details.box(
              (c[0] + e[0]) / 2,
              (h0 + h1) / 2 - 0.09,
              (c[1] + e[1]) / 2,
              Math.hypot(span, h1 - h0) + 0.5,
              0.28,
              0.68,
              '#fff3dd',
              yaw,
              0,
              Math.atan2(h1 - h0, span),
            );
          }
          if (d > 13 && z > 350 && z < 595 && x > -130 && x < 167) {
            const glass = Math.min(ridge(a), ridge(b)) - y;
            if (glass > 3)
              this.details.box(
                (a[0] + b[0]) / 2,
                y + 2.74,
                (a[1] + b[1]) / 2,
                d * 0.85,
                0.25,
                2.2,
                pick(['#286758', '#245064', '#922f1c', '#c78942']),
                yaw,
              );
          }
        }
        const count = Math.floor(d / 3.65);
        for (let j = 0; j < count; j++) {
          const t = (j + 0.5) / count;
          for (let level = y + 1.32 + base; level < Math.min(ridge(a), ridge(b)) - 0.45; level += 2.95) {
            const cx = a[0] + dx * t, cz = a[1] + dz * t;
            if (z >= 100 && z <= 710 && x > -270 && x < 210)
              this.details.add(sash, cx, level, cz, 2.05, 1.22, .19, '#e9e0ce', yaw);
            else this.details.light(cx, level, cz, 1.94, 1.06, .16, '#fff0c5', yaw);
          }
        }
      }
  }
  finish(scene: T.Scene) {
    if (!this.vertices.length) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    const block = new T.Mesh(
      geometry,
      brush(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'facade'),
    );
    block.castShadow = block.receiveShadow = true;
    scene.add(block);
  }
}
