import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { berths, pontoon, floatRadius, rubRail } from './boats/floatplane-dock';
export { dockCentre, otterCentre } from './boats/floatplane-dock';
import { yaw } from './boats/government-dock';
import { Model } from './model';

// Side elevations use Harbour Air's 756 × 278 fleet profile as a drawing grid.
// In the aircraft frame +X runs from spinner to tail, +Z points to port.
const scale = 13.78 / (664 - 85);
const x = (u: number) => (u - 85) * scale;
const y = (v: number) => (244 - v) * scale;
const blue = '#002d62',
  ivory = '#e8ebec',
  silver = '#b2bec3',
  rubber = '#26313b';
const span = 17.44;

function livery(logo: HTMLImageElement | undefined, registration: string, number: string) {
  const sheet = document.createElement('canvas');
  sheet.width = 2048;
  sheet.height = 1536;
  const c = sheet.getContext('2d')!;
  // Use the airline's own lettering as a stencil, with the blue keyline
  // around the white letters where they cross the painted sweep.
  const lettering = document.createElement('canvas');
  lettering.width = 840;
  lettering.height = 160;
  const ink = lettering.getContext('2d')!;
  if (logo) ink.drawImage(logo, 440, 70, 840, 160, 0, 0, 840, 160);
  else {
    ink.font = 'bold 134px Arial';
    ink.fillText('HARBOUR AIR', 0, 130, 840);
  }
  const fill = (colour: string) => {
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = colour;
    ink.fillRect(0, 0, 840, 160);
  };
  for (const side of [0, 1]) {
    c.setTransform(2048 / 600, 0, 0, 768 / 225, (-70 * 2048) / 600, side * 768);
    c.fillStyle = ivory;
    c.fillRect(70, 0, 600, 225);
    function patch(path: string, colour: string) {
      c.fillStyle = colour;
      c.fill(new Path2D(path));
    }
    patch('M425 180 Q540 126 605 22 L670 0 V220 H425Z', '#ffda00');
    patch('M425 185 Q543 132 600 24 L600 0 H670 V220 H425Z', blue);
    patch('M111 115 H223 L226 121 L137 134 L111 142Z', rubber);
    c.lineWidth = 0.7;
    c.strokeStyle = '#76818a';
    c.stroke(
      new Path2D(
        'M132 125L139 175 M175 120L176 182 M207 113L210 188 M350 99L348 188 M421 99L420 185 M627 29V155 M607 29H627',
      ),
    );
    function panel(u: number, v: number, w: number, h: number, r: number, glass = false) {
      c.beginPath();
      c.roundRect(u, v, w, h, r);
      if (glass) {
        const sky = c.createLinearGradient(0, v, 0, v + h);
        sky.addColorStop(0, '#102639');
        sky.addColorStop(0.78, '#396078');
        sky.addColorStop(1, '#8babb1');
        c.fillStyle = sky;
        c.fill();
      }
      c.strokeStyle = glass ? '#1c2932' : '#79848c';
      c.stroke();
    }
    panel(228, 107, 27, 54, 5);
    panel(359, 111, 53, 53, 4);
    for (const [u, w] of [
      [269, 33],
      [310, 33],
      [367, 15],
      [391, 15],
      [426, 15],
    ])
      panel(u, 115, w, 18, 3, true);
    panel(233, 110, 18, 21, 3, true);
    patch('M210 112 L237 94 L244 104 L224 122Z', '#193449');
    patch('M221 111 L237 99 L241 103 L225 118Z', '#588299');
    patch('M245 135h8v2h-8z M360 145h7v2h-7z M184 165h14v10h-14z', rubber);
    c.strokeStyle = '#98a2ae';
    c.lineWidth = 0.42;
    for (let i = 33; i < 141; i += 3) c.stroke(new Path2D('M630 ' + i + 'h34'));
    function readable(u: number, draw: () => void) {
      c.save();
      if (side) {
        c.translate(2 * u, 0);
        c.scale(-1, 1);
      }
      draw();
      c.restore();
    }
    if (logo) readable(615, () => c.drawImage(logo, 76, 58, 337, 184, 582, 43, 66, 46));
    readable(525, () => {
      fill(blue);
      for (let i = 0; i < 12; i++)
        c.drawImage(
          lettering,
          451 + 2 * Math.sin((i * Math.PI) / 6),
          111 + 2 * Math.cos((i * Math.PI) / 6),
          148,
          26,
        );
      fill('#ffffff');
      c.drawImage(lettering, 451, 111, 148, 26);
    });
    readable(500, () => {
      c.font = 'bold 8px Arial';
      c.fillStyle = blue;
      c.fillText(registration, 486, 113);
      c.fillStyle = '#d72527';
      c.fillRect(474, 104, 2.4, 7);
      c.fillRect(482, 104, 2.4, 7);
      patch('M477 107l2 -3 2 3 -2 3Z', '#d72527');
    });
    readable(223, () => {
      c.fillStyle = blue;
      c.font = 'bold 11px Arial';
      c.fillText(number, 214, 177);
    });
  }
  const map = new T.CanvasTexture(sheet);
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshLambertMaterial({ map, side: T.DoubleSide });
}

// Each station gives longitudinal position, upper and lower profile and
// half-width. A rounded rectangular cross-section leaves broad cabin sides.
type Station = [number, number, number, number];
function shell(stations: Station[], power: number) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const steps = 16;
  const curve = (f: number) => Math.sign(f) * Math.pow(Math.abs(f), power);
  for (const side of [0, 1]) {
    for (const [i, [u, top, bottom, r]] of stations.entries()) {
      for (let j = 0; j <= steps; j++) {
        const a = (j * Math.PI) / steps;
        const v = (top + bottom - (bottom - top) * curve(Math.cos(a))) / 2;
        const n = positions.length / 3;
        positions.push(x(u), y(v), (side ? -1 : 1) * r * curve(Math.sin(a)));
        uv.push((u - 70) / 600, 1 - (v / 225 + side) / 2);
        if (i && j) {
          const k = n - steps - 1;
          if (side) indices.push(k - 1, k, n, n, n - 1, k - 1);
          else indices.push(k - 1, n - 1, n, n, k, k - 1);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const airframe = mergeGeometries([
  shell(
    [
      [106, 147, 148, 0],
      [107, 136, 159, 0.32],
      [130, 132, 169, 0.445],
      [176, 126, 178, 0.54],
      [208, 122, 185, 0.68],
      [219, 119, 185, 0.74],
      [238, 99, 185, 0.82],
      [252, 97, 185, 0.85],
      [342, 98, 185, 0.85],
      [398, 100, 182, 0.8],
      [424, 102, 180, 0.75],
      [491, 105, 173, 0.57],
      [570, 101, 164, 0.335],
      [630, 103, 152, 0.2],
      [658, 114, 142, 0.055],
      [662, 120, 136, 0],
    ],
    0.68,
  ),
  shell(
    [
      [504, 105, 110, 0.02],
      [533, 96, 113, 0.085],
      [555, 85, 126, 0.1],
      [578, 66, 147, 0.118],
      [597, 39, 163, 0.132],
      [607, 22, 170, 0.135],
      [619, 15, 175, 0.137],
      [630, 15, 174, 0.13],
      [641, 20, 169, 0.12],
      [650, 33, 162, 0.105],
      [658, 55, 152, 0.086],
      [663, 86, 138, 0.048],
      [664, 115, 124, 0],
    ],
    0.36,
  ),
]);

// A cambered wing with rounded tips and a slight rise outward from the cabin.
function wing(half: number, chord: number, leading: number, height: number, rise: number) {
  const positions: number[] = [],
    indices: number[] = [];
  const sections = [-1, -0.995, -0.983, -0.964, -0.92, -0.65, 0, 0.65, 0.92, 0.964, 0.983, 0.995, 1];
  const slices = 32;
  for (const [i, t] of sections.entries()) {
    const f = Math.abs(t);
    const width = Math.sqrt(Math.max(0, 1 - (Math.max(0, f - 0.95) / 0.05) ** 2)) * (1 - 0.1 * f);
    for (let j = 0; j < slices; j++) {
      const a = (2 * Math.PI * j) / slices;
      const u = 0.5 - 0.5 * Math.cos(a);
      const thickness = chord * (0.057 * Math.sin(a) * (1.38 - u) + 0.014 * Math.sin(Math.PI * u));
      const k = positions.length / 3,
        next = k + ((j + 1) % slices) - j;
      positions.push(
        leading + chord * (0.5 + width * (u - 0.5)),
        height + f * rise + thickness * width,
        half * t,
      );
      if (i) indices.push(k - slices, next - slices, next, k - slices, next, k);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

type XYZ = [number, number, number];
function fittings() {
  const parts: T.BufferGeometry[] = [];
  // Colour whole strips between adjacent cross-sections so the trim
  // follows the surface at the nose and at the rounded wing tips.
  function add(
    geometry: T.BufferGeometry,
    colour: string,
    at: XYZ = [0, 0, 0],
    trim?: (strip: number) => boolean,
  ) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    g.translate(...at);
    const rgb = new T.Color(colour);
    const colors = new Float32Array(g.getAttribute('position').count * 3);
    const accent = new T.Color(blue);
    for (let i = 0; i < colors.length; i += 3) {
      (trim?.(Math.floor(i / 18)) ? accent : rgb).toArray(colors, i);
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function rod(a: XYZ, b: XYZ, r: number, colour: string) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a));
    const g = new T.CylinderGeometry(r, r, v.length(), 8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()));
    add(g, colour, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }
  function oval(at: XYZ, radii: XYZ, colour: string) {
    add(new T.SphereGeometry(1, 18, 10).scale(...radii), colour, at);
  }
  add(wing(span / 2, 2.42, 4.1, 3.48, 0.29), '#d9e1e6', [0, 0, 0], (i) => i % 32 < 2 || i % 32 >= 30);
  add(wing(3.22, 1.52, 11.66, 3.44, 0.045), ivory);
  for (const s of [-1, 1]) {
    const z = s * pontoon;
    // Two separate sections form the step under each float.
    add(
      shell(
        [
          [118, 227, 230, 0.025],
          [126, 219, 240, 0.21],
          [155, 215, 252, 0.4],
          [205, 214, 259, 0.49],
          [260, 214, 263, floatRadius],
          [310, 214, 263, floatRadius],
        ],
        0.64,
      ),
      ivory,
      [0, 0, z],
      (i) => i % 16 === 4,
    );
    add(
      shell(
        [
          [310, 214, 257, floatRadius],
          [365, 215, 250, 0.48],
          [456, 218, 240, 0.29],
          [465, 221, 235, 0.22],
          [465, 221, 235, 0],
        ],
        0.62,
      ),
      ivory,
      [0, 0, z],
      (i) => i % 16 === 4,
    );
    for (const [u, v] of [
      [185, 214.5],
      [223, 214],
      [328, 214.3],
      [374, 215.4],
      [416, 216.8],
    ])
      add(new T.BoxGeometry(0.47, 0.03, 0.46), silver, [x(u), y(v), z]);
    rod([x(460), 0.44, z], [x(478), 0.75, z], 0.033, rubber);
    oval([x(478), 0.75, z], [0.275, 0.29, 0.04], silver);
    for (const u of [245, 324]) {
      rod([x(u), 0.66, z], [x(u), 1.87, 0.61 * s], 0.081, silver);
      rod([x(u), 0.66, z], [x(u), 0.66, 0], 0.052, silver);
      rod([x(u), 0.66, z], [x(u), 1.59, -0.38 * s], 0.012, rubber);
    }
    rod([x(245), 1.78, 0.62 * s], [x(324), 0.66, z], 0.053, silver);
    rod([4.04, 1.78, 0.65 * s], [4.73, 3.62, 5.18 * s], 0.067, ivory);
    rod([4.04, 1.78, 0.65 * s], [5.96, 3.62, 5.18 * s], 0.045, ivory);
    for (const u of [365, 385]) rod([x(u), 0.68, z], [x(u), 1.85, 0.686 * s], 0.026, rubber);
    for (let j = 0; j <= 4; j++)
      add(new T.BoxGeometry(0.54, 0.042, 0.17), silver, [x(375), 0.72 + j * 0.267, (1.52 - j * 0.205) * s]);

    rod([5.99, 3.54, 0.86 * s], [5.96, 3.82, 8.1 * s], 0.015, silver);

    oval([5.08, 3.78, 8.69 * s], [0.132, 0.06, 0.045], s > 0 ? '#c43629' : '#2d9564');
    rod([1.1, 2.27, 0.29 * s], [1.28, 2.21, 0.61 * s], 0.121, '#73635a');
    rod([1.28, 2.21, 0.61 * s], [1.32, 2.2, 0.65 * s], 0.099, rubber);
  }
  rod([3.16, 2.94, 0], [3.64, 3.49, 0], 0.023, ivory);
  rod([7.57, 3.27, 0], [7.53, 3.72, 0], 0.028, rubber);
  oval([7.53, 3.72, 0], [0.065, 0.055, 0.045], '#ce3d26');
  add(new T.ConeGeometry(0.223, 0.54, 24).rotateZ(Math.PI / 2), silver, [0.27, 2.3, 0]);
  for (let blade = 0; blade < 3; blade++) {
    const a = (blade * 2 * Math.PI) / 3 + 0.17;
    const point = (r: number): XYZ => [0.4, 2.3 + r * Math.cos(a), r * Math.sin(a)];
    const bladeShape = (r: number, w: number) =>
      new T.SphereGeometry(1, 12, 12).scale(0.042, r, w).rotateX(a);
    add(bladeShape(0.67, 0.108), rubber, point(0.727));
    add(bladeShape(0.084, 0.06), '#ffce28', point(1.35));
  }
  return new T.Mesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
  );
}

export async function floatplanes(floats: T.Group) {
  const details = fittings();
  const rope = new T.MeshLambertMaterial({ color: '#87603a' });
  for (const { origin, width, edge, reach, number, registration } of berths) {
    const group = new T.Group();
    group.name = 'Harbour Air ' + registration;
    group.position.copy(origin);
    group.rotation.y = yaw;
    const aircraft = new T.Mesh(airframe, livery(undefined, registration, number));
    const metal = details.clone();
    aircraft.castShadow = metal.castShadow = true;
    group.add(aircraft, metal);
    const dock = new Model();
    const length = reach - 2.56,
      mid = -edge - width / 2;
    dock.box(length / 2, 0.22, mid, length, 0.65, width, '#485259');
    dock.box(length / 2, 0.59, mid, length, 0.22, width, '#c2aa88');
    for (let i = 0.22; i < length; i += 0.24) dock.box(i, 0.702, mid, 0.012, 0.008, width, '#917b60');
    for (const z of [-edge, -edge - width]) dock.box(length / 2, 0.405, z, length, 0.46, rubRail * 2, rubber);
    for (const [cleat, tie] of [
      [1.75, 3.05],
      [9.2, 7.22],
    ]) {
      const z = -edge - 0.22;
      dock.post(cleat, 0.785, z, 0.097, 0.17, rubber);
      dock.box(cleat, 0.87, z, 0.46, 0.065, 0.068, silver);
      dock.post(tie, 0.735, -pontoon, 0.07, 0.22, silver);
      const line = new T.QuadraticBezierCurve3(
        new T.Vector3(tie, 0.81, -pontoon),
        new T.Vector3((cleat + tie) / 2, 0.73, (z - pontoon) / 2),
        new T.Vector3(cleat, 0.83, z),
      );
      group.add(new T.Mesh(new T.TubeGeometry(line, 8, 0.022, 6), rope));
    }
    dock.bake(group);
    floats.add(group);
  }
}
