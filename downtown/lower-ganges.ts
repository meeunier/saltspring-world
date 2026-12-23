import { closeGround, closeGroundShader, pourConcrete, reliefShader, sheenShader } from '../street/ground.ts';
import * as T from 'three';
import type { Model } from '../model';
import { brush } from '../pigment.ts';
import { car } from './car.ts';
import type { Signs } from './signs';

// CRD 2025 orthophoto, EPSG:3157, 463240 E / 5411380 N at the
// upper left. One pixel is 0.2 m. Curbs obscured by trees are estimates.
// Clockwise, starting at the north end of the Thrifty Foods frontage.
const centre = new T.Vector2(-30, 452);
function curbs() {
  return [
    new T.Path()
      .moveTo(-36.6, 415)
      .lineTo(-29.1, 438)
      .quadraticCurveTo(-26.3, 448.5, -16, 448.6)
      .lineTo(12, 448.8),
    new T.Path()
      .moveTo(12, 457.7)
      .lineTo(-13, 457.8)
      .quadraticCurveTo(-21.2, 457.8, -18.6, 466.4)
      .lineTo(-12.6, 491),
    new T.Path()
      .moveTo(-26.8, 491)
      .lineTo(-33.4, 466.1)
      .quadraticCurveTo(-34.6, 462, -39, 462)
      .lineTo(-72, 462),
    new T.Path()
      .moveTo(-72, 447.8)
      .lineTo(-46.5, 447.8)
      .quadraticCurveTo(-40.3, 447.8, -42.9, 441.5)
      .lineTo(-51, 415),
  ];
}

// The north approach has a turn lane, with no fourth marked crossing.
const crossings = [
  [-41.3, 447.3, -36.3, 462],
  [-19.9, 448, -18.5, 459.7],
  [-34.2, 464.8, -19.3, 461.9],
];
const endpoints = crossings.flatMap(([x, z, u, v]) => [new T.Vector2(x, z), new T.Vector2(u, v)]);

function markings(ctx: CanvasRenderingContext2D, buildings: Model, height: number) {
  const white = '#d1cdb8',
    yellow = '#cca65e';
  function line(x: number, z: number, u: number, v: number, width: number, colour = white) {
    ctx.beginPath();
    ctx.moveTo(x, z);
    ctx.lineTo(u, v);
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.stroke();
  }
  // Slight differences between resurfaced strips and the older pavement.
  for (const [x, z, u, v] of [
    [-48, 415, -37.8, 446],
    [-40, 415, -30.1, 445],
    [-30, 464, -23, 491],
    [-23, 464, -16, 491],
    [-17, 450.8, 12, 451],
    [-17, 455.5, 12, 455.7],
  ]) {
    line(x, z, u, v, 3.65, '#362e2610');
    line(x, z, u, v, 0.06, '#433d3626');
  }
  for (const [x, z, u, v] of crossings) {
    const count = Math.round(Math.hypot(u - x, v - z) / 1.1);
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(Math.atan2(v - z, u - x));
    const step = Math.hypot(u - x, v - z) / count;
    for (let i = 1; i < count; i++) {
      ctx.fillStyle = i % 4 === 0 ? '#bbb9aa' : white;
      ctx.fillRect(step * i - 0.23, -1.38, 0.46, 2.76);
    }
    ctx.restore();
  }
  // The centre line and white lane divider separate southbound through
  // traffic from the left turn into Purvis, as seen outside the inn.
  line(-42.6, 415, -32.5, 445, 0.11, yellow);
  line(-42.34, 415, -32.24, 445, 0.11, yellow);
  line(-46.4, 415, -36.1, 445, 0.13);
  for (const [x, z] of [
    [-43.35, 420],
    [-37.25, 438],
  ]) {
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-0.33);
    line(0, -2, 0, 0.35, 0.22);
    line(0, 0.35, 1.15, 1.4, 0.24);
    ctx.fillStyle = white;
    ctx.beginPath();
    ctx.moveTo(0.25, 1.36);
    ctx.lineTo(1.46, 1.77);
    ctx.lineTo(1.15, 0.41);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  line(-26.3, 465.4, -19.7, 491, 0.14, yellow);
  line(-16.5, 453.2, 12, 453.3, 0.13, yellow);
  line(-16.4, 449.3, -16.4, 453.2, 0.32);
  herefordParking(buildings, height, line);
}

export function herefordParking(
  buildings: Model,
  height: number,
  line: (x: number, z: number, u: number, v: number, width: number) => void,
) {
  // Hereford runs west. The stalls follow the diagonal paint on the
  // south edge. Vehicle colours and occupied spaces are illustrative.
  const dx = -5.3,
    dz = 5.9,
    pitch = 3.65;
  // A model faces +X. Positive Y rotation turns its nose toward -Z.
  const yaw = Math.atan2(-dz, dx);
  for (let i = 0; i < 7; i++) {
    const x = -43.8 - pitch * i;
    line(x, 454.05, x + dx, 454.05 + dz, 0.13);
    if (i === 0 || i === 2 || i === 4)
      car(
        buildings,
        x + (dx - pitch) / 2,
        height + 0.02,
        454.05 + dz / 2,
        ['#f1eee1', '#41556b', '#923b34'][i % 3],
        yaw,
        { noseIn: true },
      );
  }
}

// The 2023 CRD plan (p.59) shows the Whiskers steps and signpost.
// The inn photographs show a low block wall below the planted terrace.
function gardens(m: Model, y: number) {
  function wall(points: number[][], flowers: boolean) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i];
      const length = Math.hypot(u - x, v - z),
        angle = Math.atan2(u - x, v - z);
      const n = Math.ceil(length / 0.8);
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n,
          a = x + t * (u - x),
          b = z + t * (v - z);
        m.box(a, y + 0.45, b, 0.405, 0.87, length / n, '#47463c', angle);
        for (let row = 0; row < 3; row++) {
          const stone = ['#827861', '#706a59', '#91846a', '#645f51', '#827e69'][(i + j * 3 + row * 2) % 5];
          const depth = 0.5 + 0.065 * Math.sin(row * 4 + j);
          const split = (row + j) % 3 === 1 ? 2 : 1;
          for (let k = 0; k < split; k++) {
            const offset = (((k + 0.5) / split - 0.5) * length) / n;
            m.box(
              a + offset * Math.sin(angle),
              y + 0.16 + row * 0.295,
              b + offset * Math.cos(angle),
              depth,
              0.269,
              length / n / split - 0.027,
              stone,
              angle,
              0.014 * Math.sin(j),
              0.025 * Math.cos(i + j),
            );
          }
        }

        const cx = a - 0.52 * Math.cos(angle),
          cz = b + 0.52 * Math.sin(angle);
        m.shrub(
          cx,
          y + 1.02,
          cz,
          1.62,
          flowers ? 1.07 + 0.32 * Math.sin(j * 4) : 1.54,
          1.55,
          j % 3 ? '#53642e' : '#74823b',
          j,
        );
        if (flowers)
          for (let k = 0; k < 4; k++)
            m.flower(
              cx + 0.45 * Math.cos(k * 4),
              y + 1.43 + 0.16 * Math.sin(j + k),
              cz + 0.42 * Math.sin(k * 4),
              0.31,
              0.32,
              0.34,
              ['#e8bb69', '#c44b64', '#f0ddba'][(k + j) % 3],
            );
      }
    }
  }
  wall(
    [
      [-51.9, 425],
      [-50.6, 429],
    ],
    true,
  );
  wall(
    [
      [-49.4, 432.3],
      [-46.2, 442],
      [-46.3, 444],
      [-47.8, 445.6],
      [-51, 445.8],
      [-57, 445.8],
    ],
    true,
  );
  wall(
    [
      [-45, 464.1],
      [-39.3, 464.1],
      [-36.9, 464.9],
      [-36, 466.6],
      [-35.3, 469],
    ],
    false,
  );
  wall(
    [
      [-34.7, 471],
      [-32.1, 482],
      [-30.3, 490],
    ],
    false,
  );
  // Access from the inn porch to the opening in the garden wall.
  m.box(-51.5, y + 0.03, 430.3, 5.1, 0.06, 2.2, '#a39781', -0.04);
  for (let i = 0; i < 4; i++)
    m.box(-35.1 - i * 0.38, y + 0.1 + i * 0.17, 470 + i * 0.1, 0.43, 0.19, 1.88, '#908777', 0.25);
  m.box(-35.66, y + 1.07, 469.36, 1.99, 0.1, 0.11, '#814331', 0.25, 0, -0.41);
  for (const [x, z, h] of [
    [-34.94, 469.18, 0.88],
    [-36.38, 469.56, 1.37],
  ])
    m.post(x, y + h / 2, z, 0.065, h, '#504b40');
}

function roadSigns(m: Model, signs: Signs, y: number) {
  const ink = '#262b2a',
    white = '#f2f0df';
  function post(x: number, z: number, angle: number, kind: 'way' | 'walk') {
    const frame = new T.Matrix4().makeRotationY(angle).setPosition(x, y, z);
    m.post(x, y + 1.56, z, 0.069, 3.12, '#88877b');
    const h = kind === 'way' ? 0.76 : 0.79;
    m.box(x, y + 2.67, z, 0.66, h, 0.045, '#858579', angle);
    signs.add(
      frame,
      0,
      2.67,
      0.026,
      0.65,
      h,
      (c) => {
        c.fillStyle = white;
        c.fillRect(-256, -48, 512, 96);
        c.scale(5.333, 1);
        c.fillStyle = ink;
        c.strokeStyle = ink;
        c.lineWidth = 2;
        c.strokeRect(-45, -45, 90, 90);
        if (kind === 'way') {
          c.textAlign = 'center';
          c.font = 'bold 26px sans-serif';
          c.fillText('ONE', 0, -16);
          c.fillText('WAY', 0, 9);
          c.scale(angle === 0 ? -1 : 1, 1);
          c.fillRect(-33, 22, 50, 9);
          c.beginPath();
          c.moveTo(12, 13);
          c.lineTo(36, 26);
          c.lineTo(12, 40);
          c.fill();
        } else {
          c.beginPath();
          c.arc(5, -29, 8, 0, Math.PI * 2);
          c.fill();
          c.lineWidth = 8;
          c.lineJoin = 'round';
          c.beginPath();
          for (const [a, b, d, e] of [
            [4, -17, -4, 6],
            [-4, 6, -21, 31],
            [-4, 6, 15, 31],
            [-1, -10, -21, 2],
            [1, -12, 21, 4],
            [-33, 36, 33, 36],
          ]) {
            c.moveTo(a, b);
            c.lineTo(d, e);
          }
          c.stroke();
        }
      },
      white,
      ink,
      undefined,
      false,
      kind === 'walk' ? 'crossing' : 'one-way-' + angle,
    );
    if (kind === 'walk') {
      // A crossing plate faces traffic from the other direction as well.
      const back = new T.Matrix4().makeRotationY(angle + Math.PI).setPosition(x, y, z);
      signs.add(back, 0, 2.67, 0.026, 0.65, h, '', white, ink, undefined, false, 'crossing');
    }
    if (kind === 'way')
      signs.add(frame, 0, 3.22, 0, 1.22, 0.27, 'Hereford Ave', white, ink, 'bold 68px sans-serif');
  }
  post(-45.5, 447.22, 0, 'way');
  post(-39.4, 462.65, Math.PI, 'way');
  post(-35.2, 462.38, Math.PI - 0.24, 'walk');
  post(-18.86, 464.5, 0.24, 'walk');
}

export function lowerGanges(
  scene: T.Scene,
  buildings: Model,
  signs: Signs,
  ground: (x: number, z: number) => number,
) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  const span = 88;
  ctx.scale(canvas.width / span, canvas.height / span);
  ctx.translate(span / 2 - centre.x, span / 2 - centre.y);
  ctx.fillStyle = '#696967';
  ctx.fillRect(centre.x - span / 2, centre.y - span / 2, span, span);
  const boundary: T.Vector2[] = [];
  const positions: number[] = [],
    colors: number[] = [];
  const color = new T.Color();
  const height = ground(centre.x, centre.y);
  function strip(
    a: T.Vector2,
    b: T.Vector2,
    c: T.Vector2,
    d: T.Vector2,
    low: number,
    high: number,
    tint: string,
  ) {
    color.set(tint);
    for (const [p, h] of [
      [a, low],
      [b, low],
      [c, high],
      [c, high],
      [b, low],
      [d, high],
    ] as const) {
      // Lower both edges of the walk through the crossings and at the study limits.
      const rise = T.MathUtils.smoothstep(Math.min(...endpoints.map((end) => end.distanceTo(p))), 1.4, 3.0);
      const ramp = rise * T.MathUtils.smoothstep(Math.min(p.y - 415, 491 - p.y, p.x + 72, 12 - p.x), 0, 2.5);
      positions.push(p.x, height + Math.min(0.026, h) + Math.max(0, h - 0.026) * ramp, p.y);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (const path of curbs()) {
    const count = Math.ceil(path.getLength() / 1.55);
    function sample(t: number) {
      const p = path.getPoint(t);
      const tangent = path.getTangent(t);
      return (offset: number) => p.clone().addScaledVector(new T.Vector2(tangent.y, -tangent.x), offset);
    }
    ctx.beginPath();
    for (let j = 0; j <= count; j++) {
      const a = sample(j / count),
        p = a(0);
      boundary.push(p);
      ctx.lineTo(p.x, p.y);
      if (j === count) break;
      const b = sample((j + 1) / count);
      // Gutter, curb face, cap and scored concrete slabs.
      strip(a(-0.32), b(-0.32), a(0), b(0), 0.025, 0.025, '#928c81');
      strip(a(0), b(0), a(0), b(0), 0, 0.15, '#776e60');
      strip(a(0), b(0), a(0.19), b(0.19), 0.15, 0.15, p.x < -39 && p.y < 449 ? '#d6af51' : '#c8beaa');
      strip(a(0.19), b(0.19), a(0.23), b(0.23), 0.15, 0.15, '#827a6e');
      const seam = sample((j + 0.975) / count);
      strip(
        a(0.23),
        seam(0.23),
        a(1.63),
        seam(1.63),
        0.15,
        0.15,
        ['#a09b90', '#a6a297', '#a7a399', '#a5a095'][j % 4],
      );
      strip(seam(0.23), b(0.23), seam(1.63), b(1.63), 0.15, 0.15, '#887f72');
      strip(a(1.63), b(1.63), a(1.63), b(1.63), 0, 0.15, '#887f72');
    }
    ctx.strokeStyle = '#494743';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  markings(ctx, buildings, height);
  gardens(buildings, height);
  roadSigns(buildings, signs, height);
  const texture = new T.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = T.SRGBColorSpace;
  const pavement = new T.BufferGeometry();
  pavement.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      boundary.flatMap((p) => [p.x, height + 0.016, p.y]),
      3,
    ),
  );
  pavement.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      boundary.flatMap((p) => [0.5 + (p.x - centre.x) / span, 0.5 - (p.y - centre.y) / span]),
      2,
    ),
  );
  pavement.setIndex(T.ShapeUtils.triangulateShape(boundary, []).flatMap(([a, b, c]) => [c, b, a]));
  const walk = new T.BufferGeometry();
  walk.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  walk.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  for (const [geometry, material] of [
    [pavement, new T.MeshLambertMaterial({ map: texture })],
    [walk, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })],
  ] as const) {
    geometry.computeVertexNormals();
    brush(material, 'detail');
    if (geometry === walk) {
      const compile = material.onBeforeCompile.bind(material);
      material.customProgramCacheKey = () => 'ganges-concrete';
      material.onBeforeCompile = (shader, renderer) => {
        compile(shader, renderer);
        pourConcrete(shader);
      };
    }
    if (geometry === pavement) {
      const compile = material.onBeforeCompile.bind(material);
      material.customProgramCacheKey = () => 'ganges-asphalt';
      material.onBeforeCompile = (shader, renderer) => {
        compile(shader, renderer);
        Object.assign(shader.uniforms, closeGround);
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', closeGroundShader + 'float near=0.;\nvoid main() {').replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          near=closeUp*(1.-smoothstep(70.,240.,length(vViewPosition)));
          vec2 site=surfacePos.xz;
          footprint=mat2(dFdx(site),dFdy(site));
          if(near>0.){
            vec3 tone=texture2D(marks,site*.052).rgb-.5,speck=texture2D(marks,site*.31).rgb-.5;
            float stone=asphaltGrain(site,.5+tone.b*1.7);
            // Lane paint is brighter than the asphalt and wears off its stones.
            float painted=smoothstep(.2,.42,max(diffuseColor.r,diffuseColor.g))*smoothstep(.34,.8,stone+.5*speck.g+.5*tone.b);
            vec3 worn=vec3(.130,.131,.129)*(1.+.42*tone.r+.24*tone.g+.14*speck.g)*(.6+.4*pow(stone,1.35));
            diffuseColor.rgb=mix(diffuseColor.rgb,mix(worn,diffuseColor.rgb*(.8+.2*stone),painted),near);
            groundRelief=near*stone*.0042;
            tarSheen=near*(1.-painted);
          }`,
        ).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + reliefShader).replace(
          '#include <opaque_fragment>',
          `${sheenShader}
          vec3 grit=texture2D(marks,surfacePos.xz*.41).rgb-.5;
          float wear=(1.-near)*smoothstep(.10,.38,grit.r+grain.g*.8);
          outgoingLight=mix(outgoingLight,vec3(.145,.14,.134),wear*.61);
          outgoingLight*=1.+(1.-near)*(.38*grit.g+.43*grit.b+.32*grain.r);
          #include <opaque_fragment>
        `,
        );
      };
    }
    const mesh = new T.Mesh(geometry, material);
    // Keep the thin overlay clear of the terrain at distant camera angles.
    material.polygonOffset = true;
    material.polygonOffsetFactor = -1;
    material.polygonOffsetUnits = geometry === pavement ? -1 : -2;
    mesh.receiveShadow = true;
    mesh.userData.sidewalk = geometry === walk;
    mesh.name = 'Lower Ganges Road';
    scene.add(mesh);
  }
}
