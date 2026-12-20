import { dampBoards } from './fuel-reflection';
import { fittings, lamps, dockLine } from './fuel-fittings';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Illustrative finishes. Keep the dock's original structure for distant views and collisions.
export class DockDetail extends T.LOD {
  private mirror?: ReturnType<typeof dampBoards>;
  private previousLook?: object;
  private previousClose = false;

  constructor(private panorama: T.CubeTexture) {
    super();
    // Keep the shader light count constant when crossing the detail boundary.
    const taskLight = new T.PointLight(0xffebc9, 1.85, 3.9);
    taskLight.position.set(0, 2.13, 1.24);
    this.add(taskLight);
    this.addLevel(new T.Group(), 0);
    this.addLevel(new T.Group(), 48, 0.12);
  }

  // Select once from the visitor's camera, before either renderer bakes shadows.
  // A secondary view (water, shadow or deck) must not switch the level back.
  prepare(camera: T.Camera, look: object | undefined, close: boolean) {
    const near = this.levels[0].object;
    const wasActive = near.visible && !!this.mirror;
    camera.updateWorldMatrix(true, false);
    this.updateWorldMatrix(true, false);
    super.update(camera);
    if (near.visible && !near.children.length) {
      this.mirror = decking(near);
      hardware(near, this.panorama);
      counter(near);
      fittings(near, this.panorama);
      lamps(near);
      dockLine(near);
      near.updateMatrixWorld(true);
    }
    if (this.mirror && (look !== this.previousLook || close !== this.previousClose))
      this.mirror.forceUpdate = true;
    this.previousLook = look;
    this.previousClose = close;
    return near.visible !== wasActive;
  }

  override update(camera: T.Camera) {
    // Three's Reflector requires WebGL. Keep the textured timber on WebGPU.
    if (this.mirror) this.mirror.visible = camera.coordinateSystem === T.WebGLCoordinateSystem;
  }
}

function randomSequence() {
  let seed = 1963;
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function texture(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  paint(sheet.getContext('2d')!);
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function decking(group: T.Object3D) {
  const random = randomSequence();
  // Eight weathered boards share a sheet. Match the actual plank pitch and gaps.
  const map = texture(768, 1536, (c) => {
    for (let i = 0; i < 8; i++) {
      c.save();
      c.translate(i * 96, 0);
      c.beginPath();
      c.rect(0, 0, 96, 1536);
      c.clip();
      c.fillStyle = ['#b49c83', '#ae9681', '#b8a18a', '#ac9682', '#c3ab90'][i % 5];
      c.fillRect(0, 0, 96, 1536);
      const x = 18 + random() * 60,
        y = random() * 1536;
      for (let j = 0; j < 680; j++) {
        const u = random() * 96,
          v = random() * 1700 - 160;
        c.strokeStyle = random() < 0.5 ? '#49332224' : '#fff5df38';
        c.lineWidth = 0.3 + random() ** 4 * 4;
        c.beginPath();
        const end = v + 20 + random() ** 2 * 400;
        for (let t = v; t < end; t += 8) {
          const bend = (u - x) * Math.exp(-(((t - y) / 59) ** 2 + ((u - x) / 21) ** 2));
          c.lineTo(u + bend + Math.sin(t / 80 + i) * 2 + random(), t);
        }
        c.stroke();
      }
      c.fillStyle = '#573b2770';
      c.beginPath();
      c.ellipse(x, y, 5, 16, 0, 0, Math.PI * 2);
      c.fill();
      for (const v of [32, 520, 1016, 1504])
        for (const u of [16, 80]) {
          const px = u + random() * 4 - 2;
          for (const [r, colour] of [
            [5, '#59402e88'],
            [3.5, '#a39984'],
            [1.7, '#392f28'],
          ] as const) {
            c.fillStyle = colour;
            c.beginPath();
            c.arc(px, v, r, 0, 2 * Math.PI);
            c.fill();
          }
        }
      c.fillStyle = '#493827';
      c.fillRect(0, 0, 4, 1536);
      c.fillStyle = '#fae9c988';
      c.fillRect(4, 0, 2, 1536);
      c.restore();
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const panels: T.BufferGeometry[] = [];
  for (const [a, b, back, front] of [
    [-43, 14.46, -1.95, 2.15],
    [-7.8, 12.85, -10.5, -1.95],
    [-23, -18.8, -4.5, -1.95],
  ]) {
    const plane = new T.PlaneGeometry(b - a, front - back);
    const uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        (uv.getX(i) * Math.ceil((b - a) / 0.205)) / 8,
        uv.getY(i) * Math.round((front - back) / 4.1),
      );
    panels.push(plane.rotateX(-Math.PI / 2).translate((a + b) / 2, 0.705, (front + back) / 2));
  }
  const deck = new T.Mesh(
    mergeGeometries(panels),
    new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.007, roughness: 0.46, color: 0xaea699 }),
  );
  deck.material.polygonOffset = true;
  deck.material.polygonOffsetUnits = -1;
  deck.receiveShadow = true;
  group.add(deck);
  const mirror = dampBoards(group, deck, map);

  // Soft occlusion beneath the tray, bollards and office, in the floating dock frame.
  const shade = texture(1024, 1024, (c) => {
    c.scale(64, 64);
    c.translate(5, 12);
    c.strokeStyle = '#2618068c';
    c.lineWidth = 0.213;
    c.beginPath();
    c.arc(-2.39, 0.78, 0.2, 0, Math.PI * 2);
    c.stroke();
    for (const [x, z, w, d] of [
      [0, 0, 2.73, 1.03],
      [-1.955, 0.08, 0.2, 0.2],
      [1.955, 0.08, 0.2, 0.2],
      [4.74, -6.47, 10.45, 4.96],
      [-2.71, -0.97, 0.22, 0.22],
    ]) {
      for (let i = 1; i <= 24; i++) {
        const r = i * i * 0.00063;
        c.fillStyle = '#2918060e';
        c.beginPath();
        c.roundRect(x - w / 2 - r, z - d / 2 - r, w + 2 * r, d + 2 * r, r);
        c.fill();
      }
    }
  });
  const ao = new T.Mesh(
    new T.PlaneGeometry(16, 16),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.set(3, 0.707, -4);
  ao.userData.ignorePick = true;
  ao.material.polygonOffset = true;
  ao.material.polygonOffsetUnits = -3;
  group.add(ao);
  return mirror;
}

function hardware(group: T.Object3D, panorama: T.CubeTexture) {
  const parts: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, x: number, y: number, z: number, color: string) {
    const tint = new T.Color(color);
    const colors = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    parts.push(g.setAttribute('color', colors).translate(x, y, z));
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, r = 0.006) {
    add(new RoundedBoxGeometry(w, h, d, 1, r), x, y, z, color);
  }
  const dark = '#17232a',
    steel = '#9ca7a7',
    edge = '#e3e4d9';
  function screw(x: number, y: number, z: number) {
    add(new T.CylinderGeometry(0.014, 0.014, 0.009, 6).rotateX(Math.PI / 2).toNonIndexed(), x, y, z, steel);
    add(new T.BoxGeometry(0.017, 0.003, 0.002).toNonIndexed(), x, y, z + 0.005, dark);
  }
  box(0, 0.884, 0, 2.76, 0.038, 1.06, steel);
  box(0, 0.723, 0.517, 2.74, 0.026, 0.018, dark);
  for (const s of [-1, 1]) {
    const x = s * 0.553,
      paint = s < 0 ? '#eea616' : '#bd3223';
    box(x, 1.396, 0.34, 0.912, 0.675, 0.022, '#39291d');
    box(x, 1.399, 0.354, 0.893, 0.655, 0.023, paint, 0.01);
    box(x, 1.202, 0.368, 0.615, 0.172, 0.012, '#251c19');
    for (let i = 0; i < 5; i++) box(x, 1.142 + i * 0.032, 0.381, 0.595, 0.018, 0.032, paint);
    box(x, 2.058, 0.38, 0.957, 0.449, 0.045, dark, 0.022);
    box(x, 2.058, 0.403, 0.9, 0.39, 0.018, steel);
    box(x, 2.433, 0, 1.077, 0.082, 0.817, paint, 0.025);
    box(x, 2.306, 0.39, 1.033, 0.028, 0.062, dark);
    box(x, 2.287, 0.397, 0.953, 0.012, 0.038, edge);
    box(x, 1.799, 0.37, 0.988, 0.033, 0.038, steel);
    for (const dx of [-0.412, 0.412]) {
      for (const y of [1.1, 1.69]) screw(x + dx, y, 0.368);
      for (const y of [1.878, 2.24]) screw(x + dx, y, 0.418);
    }
    for (const dx of [-0.4, 0.4]) {
      box(x + dx, 0.953, 0.369, 0.072, 0.087, 0.017, steel);
      screw(x + dx, 0.955, 0.382);
    }
    for (const dx of [0.83, 1.18]) screw(s * dx, 0.808, 0.518);
    const side = s * 1.113;
    for (let i = 0; i < 9; i++) {
      add(
        new T.CylinderGeometry(0.038, 0.038, 0.011, 16).toNonIndexed(),
        side + s * 0.162,
        1.293 + i * 0.021,
        0.277 + i * 0.002,
        dark,
      );
    }
    for (const y of [1.466, 1.51, 1.615])
      add(new T.CylinderGeometry(0.046, 0.046, 0.016, 8).toNonIndexed(), side + s * 0.162, y, 0.263, steel);
    screw(side + s * 0.04, 1.89, 0.28);
    for (const [r, y, h, col] of [
      [0.122, 0.72, 0.03, steel],
      [0.081, 0.754, 0.048, dark],
      [0.062, 1.464, 0.023, paint],
    ] as const)
      add(new T.CylinderGeometry(r, r, h, 24).toNonIndexed(), s * 1.955, y, 0.08, col);
  }
  // Grab line through the four reflective bands of the lifebuoy.
  const line = Array.from({ length: 32 }, (_, i) => {
    const a = (i * Math.PI) / 16,
      r = 0.377 + 0.071 * Math.sin(a * 2) ** 2;
    return new T.Vector3(-2.71 + r * Math.cos(a), 1.438 + r * Math.sin(a), -0.956);
  });
  add(
    new T.TubeGeometry(new T.CatmullRomCurve3(line, true), 96, 0.012, 6, true).toNonIndexed(),
    0,
    0,
    0,
    '#e9dac0',
  );
  for (const s of [-1, 1]) {
    const side = s * 1.113;
    box(side + s * 0.041, 1.888, 0.2, 0.164, 0.155, 0.178, s < 0 ? '#f2ad20' : '#c83528', 0.033);
    box(side + s * 0.04, 1.89, 0.296, 0.089, 0.04, 0.012, dark);
    for (let j = 0; j < 5; j++) {
      const grip = new RoundedBoxGeometry(0.128, 0.012, 0.112, 1, 0.005).rotateZ(0.36 * s);
      add(grip, side + s * (0.126 - j * 0.012), 1.646 + j * 0.032, 0.252, '#101c1d');
    }
    add(
      new RoundedBoxGeometry(0.024, 0.123, 0.024, 1, 0.005).rotateZ(-0.39 * s),
      side + s * 0.184,
      1.768,
      0.247,
      steel,
    );
    const x = 0.553 * s;
    box(x, 2.267, 0.402, 0.81, 0.011, 0.019, edge);
    box(x, 1.707, 0.372, 0.484, 0.016, 0.013, dark);
    for (const dx of [-0.32, 0.32]) {
      box(x + dx, 1.715, 0.375, 0.09, 0.031, 0.019, steel);
      box(x + dx, 1.717, 0.387, 0.064, 0.006, 0.006, dark);
    }
    for (const dx of [-0.066, 0.066])
      for (const dz of [-0.066, 0.066])
        add(
          new T.CylinderGeometry(0.014, 0.014, 0.014, 6).toNonIndexed(),
          s * 1.955 + dx,
          0.742,
          0.08 + dz,
          steel,
        );
  }
  const finish = texture(512, 512, (c) => {
    const random = randomSequence();
    c.fillStyle = '#f9f8f5';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) {
      c.fillStyle = i % 2 ? '#40271410' : '#ffffff58';
      c.fillRect(random() * 512, random() * 512, random() ** 5 * 72 + 1, random() * 1.6);
    }
    // Accumulated dirt on the folded edges and fine runoff streaks.
    const edge = c.createLinearGradient(0, 0, 0, 512);
    edge.addColorStop(0, '#28180899');
    edge.addColorStop(0.065, '#28180813');
    edge.addColorStop(0.58, '#28180800');
    edge.addColorStop(0.93, '#331a0a18');
    edge.addColorStop(1, '#381e0ebe');
    c.fillStyle = edge;
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 190; i++) {
      const x = random() * 512;
      const streak = c.createLinearGradient(0, 0, 0, 16 + random() ** 3 * 200);
      streak.addColorStop(0, '#57422524');
      streak.addColorStop(1, '#57422500');
      c.fillStyle = streak;
      c.fillRect(x, 0, 1 + random() * 4, 220);
    }
    for (let i = 0; i < 420; i++) {
      const x = random() * 512,
        y = random() ** 5 * 34;
      c.fillStyle = '#4a372787';
      c.fillRect(x, i % 2 ? y : 512 - y, random() * 6, random() * 3);
    }
  });
  const metal = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({
      map: finish,
      bumpMap: finish,
      bumpScale: 0.002,
      vertexColors: true,
      roughness: 0.33,
      envMap: panorama,
      envMapIntensity: 0.72,
      metalness: 0.28,
    }),
  );
  metal.receiveShadow = true;
  metal.castShadow = true;
  group.add(metal);
}

// An idle meter, with no posted price or transaction.
export function meter(c: CanvasRenderingContext2D) {
  c.fillStyle = '#17232a';
  c.fillRect(0, 0, 600, 200);
  c.fillStyle = '#445052';
  c.fillRect(24, 12, 552, 135);
  const lcd = c.createLinearGradient(0, 16, 0, 141);
  lcd.addColorStop(0, '#789990');
  lcd.addColorStop(0.18, '#badac3');
  lcd.addColorStop(1, '#dbedd0');
  c.fillStyle = lcd;
  c.fillRect(29, 16, 542, 126);
  c.fillStyle = '#384945';
  c.fillRect(30, 78, 540, 1);
  for (const [i, caption] of ['SALE  $', 'LITRES'].entries()) {
    const y = 26 + i * 62;
    c.fillStyle = '#203937';
    c.font = 'bold 25px Arial';
    c.fillText(caption, 53, y + 30);
    for (let j = 0; j < 6; j++) {
      const x = 224 + j * 54 + (j > 3 ? 10 : 0);
      c.fillStyle = j < 3 ? '#4866521c' : '#142f29';
      for (const dy of [0, 38]) c.fillRect(x + 4, y + dy, 29, 5);
      for (const dx of [0, 32]) for (const dy of [4, 23]) c.fillRect(x + dx, y + dy, 5, 16);
      if (j === 3) c.fillRect(x + 41, y + 37, 6, 6);
      c.fillStyle = '#4866521c';
      c.fillRect(x + 4, y + 19, 29, 5);
    }
  }
  c.fillStyle = '#eff3dc';
  c.font = 'bold 26px Arial';
  c.textAlign = 'center';
  c.fillText('G A N G E S   M A R I N A', 300, 184);
  c.fillStyle = '#ffffff20';
  c.fill(new Path2D('M30 16H255L149 142H30Z M273 16H302L196 142H167Z'));
}

// Painted harbour panorama for the meter covers. The reflection moves as the
// camera orbits, without rendering a second view of the whole island.
export function meterGlass() {
  const random = randomSequence();
  const faces = Array.from(
    { length: 6 },
    (_, i) =>
      texture(256, 256, (c) => {
        const sky = c.createLinearGradient(0, 0, 0, 256);
        sky.addColorStop(0, '#426888');
        sky.addColorStop(0.49, '#faf8e7');
        sky.addColorStop(0.52, '#698797');
        sky.addColorStop(1, '#263942');
        c.fillStyle = i === 2 ? '#426888' : i === 3 ? '#263942' : sky;
        c.fillRect(0, 0, 256, 256);
        if (i === 2 || i === 3) return;
        c.fillStyle = '#1a3035';
        for (let x = 0; x < 256; x++) c.fillRect(x, 134, 1, -14 - 8 * Math.sin(x * 0.05) - random() * 7);
        for (let j = 0; j < 10; j++) {
          const x = random() * 256;
          c.fillRect(x, 144, 1, -30 - random() * 70);
          c.fillRect(x - 9, 139, 19, 6);
        }
        c.fillStyle = '#fff6';
        for (let j = 0; j < 240; j++) c.fillRect(random() * 256, 145 + random() * 110, random() * 14, 1);
      }).image,
  );
  const envMap = new T.CubeTexture(faces);
  envMap.colorSpace = T.SRGBColorSpace;
  envMap.needsUpdate = true;
  return envMap;
}

export function servicePlate(c: CanvasRenderingContext2D) {
  c.fillStyle = '#deddd0';
  c.fillRect(0, 0, 600, 200);
  c.fillStyle = '#253038';
  c.fillRect(5, 5, 590, 55);
  c.fillStyle = '#fcf8e5';
  c.font = 'bold 39px Arial';
  c.fillText('GANGES MARINA', 17, 47);
  c.fillStyle = '#253038';
  for (let i = 0; i < 4; i++) c.fillRect(18, 79 + i * 30, 280 - (i % 2) * 40, 9);
  for (let i = 0; i < 45; i++) c.fillRect(320 + i * 5.8, 77, 1 + ((i * 7) % 5), 101);
}

function counter(group: T.Object3D) {
  const random = randomSequence();
  const grain = texture(1536, 384, (c) => {
    c.fillStyle = '#aa6940';
    c.fillRect(0, 0, 1536, 384);
    for (let i = 0; i < 5600; i++) {
      c.strokeStyle = i % 2 ? '#f7d29233' : '#57281a40';
      const x = random() * 1900 - 380,
        y = random() * 384;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 160, y + Math.sin(y / 30) * 11, x + random() * 420, y + random() * 4);
      c.stroke();
    }
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#3b221a77';
      c.fillRect(0, i * 96, 1536, 2);
      c.fillStyle = '#ffc58377';
      c.fillRect(0, i * 96 + 2, 1536, 1);
    }
  });
  const slab = new T.Mesh(
    new RoundedBoxGeometry(4.03, 0.078, 0.94, 2, 0.022),
    new T.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.002, roughness: 0.46 }),
  );
  slab.position.set(4.08, 1.832, -3.49);
  slab.receiveShadow = true;
  group.add(slab);

  // One sheet for the tins and local pamphlets, with separate UVs for each cover.
  const sheet = texture(1536, 512, (c) => {
    for (let i = 0; i < 15; i++) {
      const booklet = i >= 12;
      c.save();
      c.translate((i % 12) * 128, booklet ? 256 : 0);
      c.fillStyle = ['#ebe2c5', '#418689', '#d68339', '#943d27', '#eee4ca'][i % 5];
      c.fillRect(0, 0, 128, 256);
      c.fillStyle = '#193f41';
      c.fillRect(0, 14, 128, 72);
      c.textAlign = 'center';
      c.fillStyle = '#fff5d9';
      c.font = 'bold 27px Arial';
      c.fillText(
        booklet ? ['ISLAND', 'GANGES', 'TRAILS'][i - 12] : ['MARINE', 'TEAK', 'MARINE', 'BOAT'][i % 4],
        64,
        46,
        116,
      );
      c.font = 'bold 20px Arial';
      c.fillText(booklet ? 'GUIDE' : ['WAX', 'OIL', 'POLISH', 'SOAP'][i % 4], 64, 72);
      c.fillStyle = '#fdf1d2';
      c.fill(new Path2D('M61 98L61 173H15Z M69 114V173H104Z'));
      c.fillStyle = '#203c42';
      c.fill(new Path2D('M8 178H119L94 195H29Z'));
      for (let j = 0; j < 3; j++) c.fillRect(15, 211 + j * 9, 96 - j * 8, 4);
      if (!booklet) {
        const shade = c.createLinearGradient(0, 0, 128, 0);
        shade.addColorStop(0, '#231507a8');
        shade.addColorStop(0.31, '#fffae438');
        shade.addColorStop(0.8, '#351a1055');
        shade.addColorStop(1, '#1d1918aa');
        c.fillStyle = shade;
        c.fillRect(0, 0, 128, 256);
      }
      c.restore();
    }
  });
  const covers: T.BufferGeometry[] = [];
  for (let i = 0; i < 15; i++) {
    const booklet = i >= 12;
    const face = new T.PlaneGeometry(booklet ? 0.192 : 0.18, booklet ? 0.364 : 0.255);
    const uv = face.getAttribute('uv');
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, ((i % 12) + uv.getX(j)) / 12, (uv.getY(j) + (booklet ? 0 : 1)) / 2);
    if (booklet) face.rotateX(-0.16).translate(2.87 + (i - 12) * 0.21, 2.04, -3.526);
    else face.translate(2.8 + i * 0.23, 2.715, -3.658);
    covers.push(face);
  }
  group.add(
    new T.Mesh(
      mergeGeometries(covers),
      new T.MeshLambertMaterial({ map: sheet, emissiveMap: sheet, emissive: 0x666666 }),
    ),
  );
}
