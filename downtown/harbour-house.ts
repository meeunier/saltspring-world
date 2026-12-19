import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { Model, bulbs } from '../model';
import { pane } from './mouats-glass';
import { deckBoards, sidingPanel } from './street-materials';
import { yaw } from './hotel-layout';

// Local +Z looks towards the harbour. Wings follow the Ganges OSM outline.
// Entrance, terrace and balcony details from the exterior photo on
// https://www.harbourhousessi.com/ (3494e4_7cff53b68a2f481d848edd66b80f68b2).
// Dimensions, roof construction, rear elevations and planting are estimates.
export function harbourHouse(scene: T.Scene, ground: (x: number, z: number) => number) {
  const root = new T.Group();
  root.name = 'Harbour House Hotel';
  root.rotation.y = yaw;
  root.position.set(-197, ground(-197, -169) + 1.05, -169);
  const m = new Model();
  const cedar = '#b77747',
    timber = '#895536',
    metal = '#363839',
    stone = '#81796e';
  const cladding = '#ad9f8d',
    fascia = '#59493f';
  const box = m.box.bind(m);

  function wing(left: number, right: number, back: number, front: number, h: number, colour: string) {
    const x = (left + right) / 2,
      z = (front + back) / 2,
      w = right - left,
      d = front - back;
    box(x, (h - 4) / 2, z, w, h + 4, d, colour);
    m.add(sidingPanel, x, h / 2, front + .017, w, h - .22, 1, colour);
    m.add(sidingPanel, x, h / 2, back - .017, w, h - .22, 1, colour, Math.PI);
    box(x, h, z, w + 0.94, 0.32, d + 0.94, fascia);
    box(x, h + 0.18, z, w + 0.72, 0.11, d + 0.72, '#656566');
    for (let i = left + 0.5; i < right; i += 0.82) box(i, h + 0.25, z, 0.036, 0.056, d + 0.65, '#555456');
    for (const side of [-1, 1]) {
      const end = x + side * (w / 2 + 0.02);
      m.add(sidingPanel, end, h / 2, z, d, h - .22, 1, colour, side * Math.PI / 2);
      for (let i = back + 2; i < front - 1; i += 3.85)
        for (let y = 1.58; y < h - 1; y += 3.24) {
          box(end, y, i, 0.14, 1.75, 2.15, fascia);
          m.add(pane, end + side * .112, y, i, 1.93, 1.52, 1, metal, side * Math.PI / 2);
          m.light(end + side * 0.06, y, i, 0.09, 1.52, 1.93, '#c1d8de');
          box(end + side * 0.13, y, i + 0.38, 0.05, 1.56, 0.06, metal);
        }
    }
    for (let i = left + 2; i < right - 1; i += 3.9)
      for (let y = 1.55; y < h - 1; y += 3.24) m.light(i, y, back, 2.3, 1.54, 0.16, '#c0d4d6');
  }
  wing(-48, -25, -29, -8, 5.9, '#85989a');
  for (let x = -46; x < -27; x += 3.8)
    for (const y of [1.58, 4.65]) {
      box(x, y, -7.97, 2.54, 1.78, 0.14, fascia);
      m.light(x, y, -7.9, 2.29, 1.56, 0.08, '#b4cdd0');
      box(x, y, -7.83, 0.065, 1.65, 0.055, metal);
    }
  wing(-27, 17, -15, 0, 6.38, '#b0a997');
  wing(-1, 18, -25, -15, 5.8, '#819497');
  box(-5.1, 1.21, 5.5, 41.8, 10.42, 11, cladding);
  wing(-32, -26, 5, 16, 3.48, '#948777');
  for (const x of [-21, -15, 5, 9]) {
    box(x, 6.99, -7, 2.2, 0.77, 1.6, '#999995');
    box(x, 7.39, -7, 2.32, 0.09, 1.72, '#737676');
    for (let j = 0; j < 5; j++) box(x, 6.8 + j * 0.1, -6.19, 1.8, 0.05, 0.04, metal);
  }

  // A single painted reflection across the street elevation. Sample a different
  // strip for each bay and tint it with the map's time-of-day window colour.
  const sky = document.createElement('canvas');
  sky.width = 2048;
  sky.height = 192;
  const pen = sky.getContext('2d')!;
  const fade = pen.createLinearGradient(0, 0, 0, 192);
  for (const [at, colour] of [
    [0, '#436380'],
    [0.48, '#c2d8dd'],
    [0.67, '#9eb6ba'],
    [1, '#273039'],
  ] as const)
    fade.addColorStop(at, colour);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 2048, 192);
  for (let i = 0; i < 320; i++) {
    const x = (i * 113) % 2048,
      h = 43 + 17 * Math.sin(x * 0.021) + 13 * Math.sin(i * 0.51);
    pen.fillStyle = i % 2 ? '#45565958' : '#56626162';
    pen.beginPath();
    pen.moveTo(x, 158 - h);
    for (let branch = 1; branch < 10; branch++) {
      pen.lineTo(x + branch * 1.6, 158 - h + (h * branch) / 10);
      pen.lineTo(x + branch * 0.86, 154 - h + (h * branch) / 10);
    }
    pen.lineTo(x + 13, 161);
    pen.lineTo(x - 13, 161);
    pen.fill();
  }
  pen.fillStyle = '#39424b50';
  pen.fillRect(0, 148, 2048, 44);
  const reflection = new T.CanvasTexture(sky);
  reflection.colorSpace = T.SRGBColorSpace;
  const paneMaterial = new T.MeshBasicMaterial({ map: reflection });
  paneMaterial.onBeforeRender = () => {
    // Preserve the reflection gradient as the scene lights warm up at sunset.
    const tint = paneMaterial.color.copy(bulbs.color).multiplyScalar(3.8).addScalar(0.16);
    tint.setRGB(Math.min(tint.r, 1.35), Math.min(tint.g, 1.1), Math.min(tint.b, 0.9));
  };
  const panes = new T.InstancedMesh(new T.PlaneGeometry(), paneMaterial, 24);
  panes.count = 0;
  finishes.set(paneMaterial, { type: 'hotel' });
  paneMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vMapUv.x = (instanceMatrix[3].x + 32. + position.x * instanceMatrix[0].x) / 49.;
      vMapUv.y = vMapUv.y * .8 + (instanceMatrix[3].y > 3. ? .18 : 0.);
    `,
    );
  };
  root.add(panes);

  // Recessed glazing with separate frames, transoms and curtain folds.
  function windowBay(x: number, floor: number, z: number, w: number, h: number, curtains = false) {
    box(x, floor + h / 2, z + 0.04, w, h, 0.14, metal);
    panes.setMatrixAt(
      panes.count,
      new T.Matrix4().makeScale(w - 0.14, h - 0.15, 1).setPosition(x, floor + h / 2, z + 0.13),
    );
    m.add(pane, x, floor + h / 2, z + .143, w - .04, h - .04, 1, timber);
    panes.setColorAt(
      panes.count++,
      new T.Color(curtains ? '#d9e0e4' : '#ffe4be').multiplyScalar(0.93 + Math.sin(x + floor) * 0.22),
    );
    box(x - w * 0.18, floor + h / 2, z + 0.16, 0.07, h, 0.1, timber);
    box(x, floor + h - 0.48, z + 0.17, w, 0.067, 0.12, metal);
    if (curtains)
      for (const side of [-1, 1])
        for (let i = 0; i < 4 + Math.sin(x + floor + side) * 2; i++)
          box(
            x + side * (w / 2 - 0.14 - i * 0.085),
            floor + h / 2,
            z + 0.15,
            0.09,
            h - 0.19,
            0.035,
            i % 2 ? '#aa9a84' : '#d3c3a7',
          );
  }

  windowBay(-29, 0.12, 16, 5.46, 2.83);
  box(-29, 3.18, 16.45, 6.37, 0.23, 1.19, '#dad5c8');
  for (const x of [-31.77, -26.23]) box(x, 0.43, 16.85, 0.17, 5.34, 0.17, cedar);

  // Continuous metal roof and panel banks visible in InnFocus, Spring 2023, p. 19.
  const trim = '#d8d5cd';
  const pitch = 0.105;
  // Close the wedge beneath the sloping sheet at both ends.
  box(-5.1, 6.42, 5.5, 41.78, 1.05, 11, cladding, 0, pitch);
  box(-5.1, 7.01, 0, 41.78, 1.42, 0.14, fascia);
  box(-5.1, 6.99, 6.3, 43.2, 0.21, 14.4, '#8997a1', 0, pitch);
  box(-5.1, 6.2, 13.41, 43.24, 0.21, 0.15, '#687077');
  for (let i = 0; i < 88; i++) box(-26.42 + i * 0.49, 7.104, 6.3, 0.028, 0.033, 14.4, '#a7b2b6', 0, pitch);
  for (let i = 0; i < 7; i++) {
    const x = -22.8 + i * 5.9;
    box(x, 7.49, 5.17, 5.67, 0.12, 3.14, trim, 0, 0.22);
    for (let j = 0; j < 5; j++) box(x + (j - 2) * 1.12, 7.56, 5.185, 1.09, 0.05, 3.04, '#304761', 0, 0.22);
  }
  const glass = new T.InstancedMesh(
    new T.BoxGeometry(3.74, 0.92, 0.035),
    new T.MeshPhongMaterial({ color: '#99b7bb', transparent: true, opacity: 0.34, depthWrite: false }),
    22,
  );
  glass.count = 0;
  root.add(glass);
  m.add(sidingPanel, -5.1, 3.12, 11.017, 41.78, 6.2, 1, cladding);
  // Two levels of harbour-facing rooms above terraced planting beds.
  for (const y of [0, 3.24]) {
    m.add(deckBoards, -5.1, y + .006, 12.25, 42, 2.63, 1, '#cdb89d', 0, -Math.PI / 2);
    box(-5.1, y - 0.13, 12.25, 42, 0.26, 2.64, trim);
    box(-5.1, y - 0.28, 12.25, 42, 0.06, 2.62, cedar);
    for (let i = 0; i <= 11; i++) {
      const x = -26 + i * 3.8;
      if (y) {
        box(x, 6.14, 12.17, 0.13, 0.29, 2.43, trim, 0, pitch);
        for (let j = 0; j < 16; j++)
          box(x, y + 1.2, 11.23 + j * 0.127, 0.085, 2.4, 0.105, j % 3 ? cedar : timber);
      } else {
        box(x, 1.51, 13.21, 0.18, 3.04, 0.18, cedar);
        box(x, 2.92, 12.18, 0.16, 0.23, 2.48, timber);
      }
      if (i === 11 || (!y && (i === 5 || i === 6))) continue;
      // Low slatted seats, kept clear of the projecting entrance.
      if ((i + (y ? 1 : 0)) % 3 !== 1) {
        const cx = x + .94;
        for (const side of [-1, 1]) box(cx + side * .5, y + .225, 12.16, .07, .45, .52, metal);
        for (let slat = 0; slat < 4; slat++)
          box(cx, y + .47, 11.96 + slat * .14, 1.23, .054, .128, slat % 2 ? cedar : timber);
      }
      windowBay(x + 1.9, y + 0.08, 11, 3.16, 2.57, true);
      m.light(x + 0.23, y + 1.83, 11.24, 0.13, 0.29, 0.15, '#ffd597');
      glass.setMatrixAt(glass.count++, new T.Matrix4().makeTranslation(x + 1.9, y + 0.54, 13.39));
      for (const h of [0.09, 1.03]) box(x + 1.9, y + h, 13.39, 3.8, 0.06, 0.06, metal);
      for (let j = 0; j <= 3; j++) box(x + (j * 3.8) / 3, y + 0.56, 13.39, 0.045, 0.99, 0.045, metal);
    }
  }
  box(-5.1, -2.14, 12.25, 41.8, 3.98, 2.5, stone);

  // Projecting vestibule and timber canopy over the stairs.
  const centre = -3.2;
  box(centre, -0.55, 14.34, 7.52, 6.86, 6.68, '#97816a');
  box(centre, -1.94, 19.33, 7.54, 3.88, 3.38, '#aaa293');
  for (let j = -1; j <= 1; j++) windowBay(centre + j * 2.42, 0.03, 17.68, 2.38, 2.81);
  for (const side of [-1, 1]) {
    box(centre + side * 0.63, 1.13, 17.92, 0.045, 2.22, 0.07, trim);
    box(centre + side * 0.12, 1.08, 18.01, 0.044, 0.58, 0.06, trim);
  }
  box(centre, 3.68, 17.6, 8.46, 0.3, 8.9, trim, 0, -0.125);
  box(centre, 4.24, 22, 8.48, 0.49, 0.15, trim);
  for (let i = 0; i < 52; i++)
    box(centre + (i - 25.5) * 0.16, 3.5, 17.6, 0.155, 0.065, 8.84, i % 4 ? cedar : '#a96a43', 0, -0.125);
  const globe = new T.SphereGeometry(0.24, 16, 10);
  const lamp = new T.MeshBasicMaterial({ color: '#ffe5ad' });
  const sconces = new T.InstancedMesh(new T.BoxGeometry(0.105, 0.22, 0.08), lamp, 22);
  for (let i = 0; i < 11; i++)
    for (let floor = 0; floor < 2; floor++)
      sconces.setMatrixAt(
        i * 2 + floor,
        new T.Matrix4().makeTranslation(-25.77 + i * 3.8, 1.83 + floor * 3.24, 11.33),
      );
  root.add(sconces);
  for (const side of [-1, 1]) {
    const x = centre + side * 3.26;
    box(x, 1.81, 20.6, 0.33, 4.02, 0.33, cedar);
    box(x, 3.28, 17.61, 0.31, 0.46, 8.79, timber, 0, -0.125);
    box(x, -0.95, 20.6, 0.94, 2.56, 0.94, stone);
    box(x, 0.36, 20.6, 1.02, 0.11, 1.02, trim);
    box(x, 2.1, 20.8, 0.16, 0.71, 0.1, metal);
    m.light(x, 2.1, 20.87, 0.115, 0.63, 0.05, '#ffdf9a');
    const light = new T.Mesh(globe, lamp);
    light.position.set(centre + side * 1.82, 2.81, 19.34);
    root.add(light);
    m.post(light.position.x, 3.32, 19.34, 0.032, 0.78, metal);
  }

  const foot = new T.Vector3(centre, 0, 26).applyEuler(root.rotation).add(root.position);
  const drop = foot.y - ground(foot.x, foot.z);
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const y = (-drop * i) / steps,
      z = 21.15 + i * 0.31;
    box(centre, y - 0.35, z, 5.6, 0.7, 0.32, '#b9aa96');
    box(centre, y, z, 5.6, 0.05, 0.35, '#d6cabc');
    for (const side of [-1, 1]) {
      box(centre + side * 2.97, y - 0.65, z, 0.54, 2.69, 0.32, stone);
      for (let j = 0; j < 4; j++)
        box(
          centre + side * 3.25,
          y + 0.51 - j * 0.32,
          z,
          0.06,
          0.3,
          0.3,
          ['#756c63', '#988c7e', '#645e59'][(i + j * 2) % 3],
        );
    }
    if (i % 5 === 0) for (const dx of [-2.62, 0, 2.62]) m.post(centre + dx, y + 0.45, z, 0.052, 0.94, metal);
  }
  const slope = Math.atan2(drop, 4.96),
    run = Math.hypot(drop, 4.96);
  for (const dx of [-2.62, 0, 2.62])
    box(centre + dx, 1.02 - drop / 2, 23.48, 0.06, 0.06, run, metal, 0, slope);
  for (const side of [-1, 1])
    box(centre + side * 2.97, 0.91 - drop / 2, 23.48, 0.68, 0.2, run, '#c8bbaa', 0, slope);

  for (let i = 0; i < 3; i++) {
    const z = 14.2 + i * 1.37,
      y = -0.28 - i * 0.6;
    box(-16.5, y - 1.7, z, 19, 3.4, 1.39, '#726553');
    box(-16.5, y, z, 19.1, 0.12, 1.44, '#544538');
    for (let j = 0; j < 26; j++) {
      const x = -25.6 + j * 0.72,
        h = 0.51 + 0.22 * Math.sin(j * 4 + i);
      m.shrub(x, y + 0.21, z, 0.98, h, 0.86, ['#576033', '#798141', '#394e31'][(i + j) % 3], j);
      if (j % 3 === i) m.flower(x, y + h * 0.7, z, 0.54, 0.29, 0.48, '#df9855', j);
    }
  }
  // Hedge and ornamental grasses along the raised north terrace.
  for (let row = 0; row < 2; row++) {
    const z = 14.36 + row * 1.5,
      y = -1.09 - row * 0.85;
    box(8.38, y - 1.54, z, 15.07, 3.09, 1.54, '#948778');
    box(8.38, y, z, 15.19, 0.12, 1.62, '#b6ad9d');
    for (let i = 0; i < 24; i++) {
      const x = 1.12 + i * 0.63;
      m.shrub(x, y + 0.31, z, 1.05, 0.94 + 0.21 * Math.cos(i), 1.2, row ? '#79753e' : '#394d2c', i);
      m.grass(x, y + 0.08, z + 0.55, 0.91, 0.92, 0.87, '#bda362', i);
    }
  }
  // Freestanding painted sign beside the entrance.
  const board = document.createElement('canvas');
  board.width = 768;
  board.height = 208;
  const ink = board.getContext('2d')!;
  ink.fillStyle = '#e7d9bc';
  ink.fillRect(0, 0, board.width, board.height);
  ink.strokeStyle = '#88714d';
  ink.lineWidth = 5;
  ink.strokeRect(9, 9, 750, 190);
  ink.fillStyle = '#243e58';
  ink.textAlign = 'center';
  ink.font = 'bold 72px Georgia, serif';
  ink.fillText('HARBOUR HOUSE', 384, 89, 710);
  ink.font = 'bold 106px Georgia, serif';
  ink.fillText('H O T E L', 384, 181);
  const lettering = new T.CanvasTexture(board);
  lettering.colorSpace = T.SRGBColorSpace;
  lettering.anisotropy = 4;
  const sign = new T.Mesh(new T.PlaneGeometry(4.8, 1.3), new T.MeshLambertMaterial({ map: lettering }));
  sign.receiveShadow = true;
  sign.position.set(8.5, -0.96, 17.31);
  root.add(sign);
  box(8.5, -0.96, 17.22, 4.85, 1.35, 0.16, timber);
  for (const x of [6.7, 10.3]) box(x, -2.55, 17.2, 0.17, 2.34, 0.17, timber);
  m.bake(root);
  scene.add(root);
}
