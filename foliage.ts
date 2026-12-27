import { pigment } from './pigment';
import * as T from 'three';

// Draw individual boughs once. Every stand uses the same cutouts, with its own
// scale, bearing and colour. The crossed boughs stay fixed when the camera moves.
export function paintTree(broad: boolean, spray = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = spray ? 256 : 768;
  const c = canvas.getContext('2d')!;
  // Fill the smaller branch atlas without painting a second trunk.
  c.scale(canvas.width / 384, canvas.height / (spray ? 337 : 384));
  let state = broad ? 591 : 377;
  function rnd() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  function ink(v: number) {
    const k = Math.min(255, Math.floor(v));
    c.fillStyle = 'rgb(' + k + ',' + k + ',' + Math.min(255, k + 5) + ')';
  }
  function dab(x: number, y: number, w: number, h: number, tilt: number) {
    c.beginPath();
    c.ellipse(x, y, w, h, tilt, 0, Math.PI * 2);
    c.fill();
  }
  ink(85);
  if (!spray) c.fillRect(188, 50, 8, 331);
  if (broad) {
    for (let i = 0; i < 89; i++) {
      const a = rnd() * Math.PI * 2,
        d = Math.sqrt(rnd()),
        x = 192 + Math.cos(a) * d * 134,
        y = 164 + Math.sin(a) * d * 113;
      const r = 12 + rnd() * 30;
      const tone = 77 + 134 * rnd() + 43 * (1 - y / 280);
      ink(tone * 0.66);
      dab(x, y, r * 0.76, r * 0.73, 0);
      for (let j = 0; j < 110; j++) {
        const a = rnd() * Math.PI * 2,
          d = Math.sqrt(rnd());
        const dy = Math.sin(a) * d;
        ink(tone * (0.76 - dy * 0.28 + rnd() * 0.27));
        dab(x + Math.cos(a) * r * d, y + dy * r, 0.7 + rnd() * 4.7, 0.6 + rnd() * 2.55, a);
      }
    }
  } else {
    for (let i = 0; i < 42; i++) {
      const t = 1 - i / 42,
        y = 8 + 324 * t;
      const extent = (5 + 166 * Math.pow(t, 0.78)) * (0.43 + 0.57 * rnd());
      ink(103);
      dab(192, y, extent * 0.24, 9, 0);
      for (const side of [-1, 1]) {
        const end = extent * (0.6 + 0.4 * rnd()),
          sag = rnd() * 30 - 15;
        const light = 83 + rnd() * 134 + 34 * (1 - t);
        for (let j = 0; j < end; j += 2) {
          const f = j / end;
          const x = 192 + j * side,
            b = y + f * sag + 10 * Math.sin(f * 3.1);
          const width = 0.7 + (1 - f) * 5.9;
          ink(light * 0.65);
          dab(x, b, width * 0.54, width, side * 0.4);
          for (let k = 0; k < 4; k++) {
            const v = rnd() * 2 - 1;
            ink(light * (0.77 + 0.34 * rnd() - 0.2 * v));
            dab(
              x + side * rnd() * 7,
              b + v * width,
              1.6 + rnd() * 5.3,
              0.5 + rnd() * 1.55,
              -side * (0.3 + rnd() * 0.65),
            );
          }
        }
      }
    }
  }
  if (spray) {
    ink(189);
    c.fillRect(184, 160, 16, 16);
  }
  return new T.CanvasTexture(canvas);
}

function crown(broad: boolean) {
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  // Two side views and a shallow canopy visible from above. These distant
  // trees use eight triangles apiece, including the top.
  for (let j = 0; j < 2; j++) {
    const b = positions.length / 3;
    for (const h of [0, 1]) {
      for (const s of [-0.5, 0.5]) {
        positions.push(j ? 0 : s, h - 0.5, j ? s : 0);
        normals.push(j ? 0 : s, 0.19 + h * 0.58, j ? s : 0);
        uv.push(s + 0.5, h);
      }
    }
    indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const r = broad ? 0.68 : 0.59;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const u = Math.cos(a),
      v = Math.sin(a);
    positions.push(u * r, broad ? 0.1 : -0.14, v * r);
    normals.push(u, 0.32, v);
    uv.push(0.5 + u * 0.65, (broad ? 0.64 : 0.37) + v * 0.5);
    indices.push(8 + i, 8 + ((i + 1) % 4), 12);
  }
  positions.push(0, broad ? 0.27 : -0.018, 0);
  normals.push(0, 1, 0);
  uv.push(0.5, broad ? 0.68 : 0.54);
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  // A single camera-facing spray replaces the three crossed planes on
  // distant hills. A negative U offset selects it in the shared shader.
  const distant = new T.PlaneGeometry();
  distant.userData.treeBillboard = true;
  const normal = distant.getAttribute('normal');
  for (let i = 0; i < 4; i++) normal.setXYZ(i, 0, 1, 0);
  const coords = distant.getAttribute('uv');
  for (let i = 0; i < coords.count; i++) coords.setX(i, coords.getX(i) - 2);
  const material = new T.MeshLambertMaterial({ map: paintTree(broad), alphaTest: 0.32, side: T.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `
      #include <color_vertex>
      vColor.rgb*=mix(vec3(.33,.42,.4),vec3(1.36,1.27,.98),smoothstep(.04,.94,uv.y));
    `,
    );
    // A horizontal canopy only contributes from above. Ease it in as
    // the camera rises so it never protrudes from a side silhouette.
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      if (uv.x < 0.) {
        vMapUv.x += 2.;
        vec3 centre = (modelMatrix * instanceMatrix[3]).xyz;
        vec3 axis = normalize(cameraPosition - centre);
        vec3 right = normalize(vec3(axis.z,0.,-axis.x)+vec3(.00001,0.,0.));
        vec3 up = cross(axis,right);
        vec3 localX = normalize(instanceMatrix[0].xyz);
        vec3 localZ = normalize(instanceMatrix[2].xyz);
        vec3 spread = right*position.x + up*position.y;
        transformed = vec3(dot(spread,localX),spread.y,dot(spread,localZ));
      } else if (gl_VertexID >= 8) {
        vec3 toEye = cameraPosition - (modelMatrix * instanceMatrix[3]).xyz;
        transformed.xz *= smoothstep(.18,.65,normalize(toEye).y);
      }
    `,
    );
    shader.uniforms.fleck = { value: pigment() };
    shader.fragmentShader =
      'uniform sampler2D fleck;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 brush=texture2D(fleck,vMapUv*vec2(.84,1.38)).rgb;
      float dappling=dot(brush,vec3(.32,.54,.14));
      outgoingLight*=mix(vec3(.46,.58,.56),vec3(1.5,1.41,1.06),dappling);
      outgoingLight+=vec3(.16,.104,.023)*smoothstep(.63,.8,brush.y*.7+brush.z*.3)*length(outgoingLight);
      #include <opaque_fragment>
    `,
      );
    // Two-sided foliage scatters light through both sides of a bough.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `,
    );
  };
  return { geometry, material, distant };
}
export const fir = crown(false),
  maple = crown(true);
