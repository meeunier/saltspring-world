import { entrance, gardenPanels } from './thrifty';
import * as T from 'three';
import { Front, silver, white, iron, timber, sphere, cedar } from '../waterfront/front';
import { shops, type Frontage } from './layout';
import { Signs } from './signs';
import {
  BRANCH_GEO,
  CORBEL_GEO,
  GABLE_GEO,
  adirondackChair,
  architecturalGable,
  architecturalPorch,
  gableLouver,
  litTone,
  patioTableSet,
  shadeTone,
  shopShell,
  shopfrontBay,
  signBackingBoard,
  timberLimb,
  upperWindows,
  windowTrim,
} from './architecture';

const spruce = '#1b493f',
  cream = '#fff1d1',
  charcoal = '#314049',
  crimson = '#a12f26',
  brass = '#be965a';
const lantern = new T.CylinderGeometry(0.5, 0.5, 1, 12);
const cap = new T.ConeGeometry(0.5, 1, 12);
const galleryRing = new T.TorusGeometry(2.59, 0.055, 5, 24);

export function storefront(b: Front, signs: Signs, f: Frontage) {
  const { width: w, height: h, depth: d, trim, wall, roof, style } = f;
  const trimLit = litTone(trim, 1.24);
  const trimShade = shadeTone(trim, 0.72);
  const roofLit = litTone(roof, 1.18);
  const roofShade = shadeTone(roof, 0.76);

  const sign = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    text: string,
    bg = trim,
    ink = cream,
    font?: string,
    oval = false,
  ) => signs.add(b.root.matrix, x, y, z, width, height, text, bg, ink, font, oval);

  // Common architectural shell (leaves y = 0.48..h - 0.26, z = 0..0.021 clear for siding layer).
  if (style !== 'tree') {
    const skipCorniceZones: [number, number][] | undefined =
      style === 'centre'
        ? [[-13.2, 1.2]]
        : style === 'moon'
          ? [[-7, -2.4]]
          : style === 'trading'
            ? [[-6.5, 6.5]]
            : style === 'nature'
              ? [[-3.7, 3.7]]
              : f.keys[0] === 'whiskers-pet-store'
                ? [[-3.3, 3.3]]
                : undefined;
    const isKiosk = f.keys[0] === 'the-little-coffee-can' || f.keys[0] === 'pvs-patate';
    shopShell(b, f, {
      skipCorniceZones,
      roofDetails: !isKiosk && style !== 'market',
      noSidewalk: style === 'deck' || style === 'gallery',
    });
  }

  if (style === 'market') {
    // East-facing entrance, darker western wing and rooftop refrigeration plant.
    b.box(-1, 2.2, -24, 31, 6.7, 14.3, '#d1b783');
    for (const i of [-10, 0, 10]) {
      b.box(i, 5.5, -24, 10, 0.25, 15, '#5f5143');
      architecturalGable(b, i, 5.6, -16.6, 10, 2.45, 14.6, wall, '#654e39', {
        seams: true,
        trimColor: spruce,
      });
    }
    // Rooftop refrigeration units with curb bases, louvered grilles & fan cowls.
    for (let i = 0; i < 6; i++) {
      const rx = -9 + 3.45 * i;
      b.box(rx, 5.44, -13, 2.6, 0.16, 2.26, '#757771');
      b.box(rx, 5.82, -13, 2.46, 0.91, 2.13, '#bbbcb2');
      b.box(rx, 5.84, -11.91, 2.1, 0.48, 0.06, '#656c6f');
      b.box(rx, 6.3, -13, 2.54, 0.06, 2.2, '#cfd1c8');
      b.post(rx, 6.34, -13, 1.32, 0.12, '#495156');
      b.post(rx, 6.41, -13, 1.4, 0.04, '#8d9492');
    }
    shopfrontBay(b, 2.72, 0, 19, spruce, trim, 1.22);
    architecturalPorch(b, 2.4, 0, 20.45, 3.49, 1.68, '#59483a', trim, 5, {
      postStyle: 'timber',
      pinstripe: cream,
    });
    entrance(b, signs);

    // The separate, raised flower terrace faces the intersection at the west end.
    const face = b.root.matrix.clone().multiply(new T.Matrix4().makeRotationY(-Math.PI / 2));
    b.box(-15.8, 1.25, -23, 0.88, 5.8, 13.7, wall);
    // Framed terrace windows with sills, drip headers & divided-light mullions.
    for (let i = -2; i <= 2; i++) {
      const wz = -23 + i * 2.32;
      b.box(-16.56, 2.73, wz, 0.14, 2.56, 2.18, spruce);
      b.box(-16.68, 2.71, wz, 0.083, 2.25, 1.95, '#314855');
      b.box(-16.73, 2.71, wz, 0.04, 2.22, 0.055, cream);
      b.box(-16.73, 3.05, wz, 0.04, 0.055, 1.92, cream);
      b.box(-16.71, 1.4, wz, 0.18, 0.08, 2.34, spruce);
      b.box(-16.7, 4.06, wz, 0.16, 0.1, 2.34, spruce);
    }
    // Pitched cedar pergola roof with standing seams, ridge cap, rake bargeboards & gable vent.
    for (const side of [-1, 1]) {
      b.box(-16.6, 5.92, -23 + 3.11 * side, 7.37, 0.24, 7.34, '#604839', 0, side * 0.48);
      b.box(-20.31, 5.86, -23 + 3.11 * side, 0.21, 0.23, 7.4, '#492e20', 0, side * 0.48);
      b.box(-20.38, 5.97, -23 + 3.11 * side, 0.14, 0.055, 7.46, '#7a5941', 0, side * 0.48);
      for (let k = 0; k < 5; k++) {
        b.box(-19.6 + k * 1.45, 6.06, -23 + 3.11 * side, 0.04, 0.036, 7.26, '#4d382c', 0, side * 0.48);
      }
    }
    b.box(-16.6, 7.56, -23, 7.6, 0.12, 0.3, '#4b3629');
    b.box(-16.6, 7.63, -23, 7.66, 0.05, 0.16, '#7b6251');
    b.add(GABLE_GEO, -16.52, 4.18, -23, 12.44, 3.34, 3.45, wall, -Math.PI / 2);
    // Louvered gable vent inside the spruce square frame.
    b.box(-20.04, 6, -23, 0.12, 1.15, 1.19, spruce);
    b.box(-20.107, 6, -23, 0.055, 0.99, 0.98, iron);
    for (let s = 0; s < 5; s++) {
      b.box(-20.13, 5.62 + s * 0.19, -23, 0.04, 0.04, 0.9, litTone(spruce, 1.24));
    }
    b.box(-20.28, 4.83, -23, 0.12, 0.84, 5.84, spruce);
    signs.add(face, -23, 4.83, 20.38, 5.7, 0.73, 'THRIFTY FOODS', spruce, cream);
    for (const z of [-28.86, -17.14]) {
      b.post(-19.72, 3.09, z, 0.24, 3.89, cedar);
      b.box(-19.72, 4.58, z + (z < -23 ? 0.34 : -0.34), 0.12, 0.82, 0.12, cedar, 0, z < -23 ? 0.78 : -0.78);
    }
    // Coursed cut-stone retaining wall (15x3 staggered ashlar blocks + continuous coping cap).
    for (let i = 0; i < 15; i++)
      for (let j = 0; j < 3; j++)
        b.box(
          -20.21,
          0.22 + j * 0.32,
          -29.66 + i * 0.96 + (j % 2 ? 0.18 : 0),
          0.14,
          0.295,
          0.91,
          ['#aaa095', '#d2c09d', '#877661', '#b5a185'][(i * 3 + j * 5) % 4],
        );
    b.box(-20.21, 1.05, -23, 0.24, 0.09, 14.6, '#c8bba0');
    for (let j = 0; j < 6; j++) {
      for (const y of [1.21, 1.61, 2.01]) b.box(-20.32, y, -29 + j * 2.39, 0.062, 0.19, 2.26, '#dbc69d');
      b.box(-20.37, 1.74, -30.1 + j * 2.39, 0.07, 1.58, 0.15, cream);
    }
    signs.add(face, -25.415, 1.72, 20.43, 9.56, 1.21, gardenPanels, cream, iron);
    b.box(-17.99, 0.48, -23, 4.36, 1.56, 14.5, '#897462');
    for (let j = 0; j < 6; j++) {
      b.box(-19.78, 1.75, -29 + j * 2.39, 0.14, 1.32, 2.35, timber);
      b.box(-20.24, 1.72, -29 + j * 2.39, 0.12, 1.24, 2.05, j % 2 ? '#d7c998' : '#ac926d');
      b.post(-19.68, 3.19, -29 + j * 2.4, 0.115, 3.82, cedar);
      b.planter(-19.43, 2.21, -29 + j * 2.4, 0.46);
      b.planter(-19.43, 2.21, -28.08 + j * 2.4, 0.37);
    }
    // Terrace concrete steps with nosings & low cheek wall.
    for (let j = 0; j < 7; j++) {
      b.box(-17.92, 0.083 + j * 0.174, -32 + j * 0.387, 3.1, 0.18, 0.41, '#a39a8a');
      b.box(-17.92, 0.175 + j * 0.174, -32.19 + j * 0.387, 3.14, 0.028, 0.055, '#c4bca9');
    }
    for (const sx of [-19.56, -16.28]) b.box(sx, 0.72, -30.8, 0.16, 1.32, 2.86, '#877f70', 0, -0.41);
    for (const y of [2.42, 2.94]) b.box(-19.7, y, -23, 0.089, 0.07, 13.48, iron);
    for (const y of [0.51, 0.85, 1.07]) b.box(-20.97, y, -24, y < 0.65 ? 0.53 : 0.11, 0.12, 2.52, cedar);
    for (const z of [-25, -23]) {
      b.post(-20.98, 0.21, z, 0.11, 0.48, iron);
      b.box(-20.98, 0.68, z, 0.56, 0.055, 0.07, iron);
    }
    // Nested shopping trolleys beside the glass.
    for (let i = 0; i < 6; i++) {
      const x = 2.02 + i * 0.39;
      for (const side of [-1, 1]) {
        b.post(x, 0.62, 1.4 + 0.3 * side, 0.04, 0.9, silver);
        b.post(x, 0.13, 1.4 + 0.3 * side, 0.14, 0.18, iron);
        for (let j = 0; j < 4; j++)
          b.box(x + 0.34, 0.53 + j * 0.108, 1.4 + 0.3 * side, 0.76, 0.023, 0.025, silver);
      }
      b.box(x, 1.08, 1.4, 0.06, 0.065, 0.67, spruce);
    }
  } else if (style === 'centre') {
    // Iconic Ganges Centre cylindrical lantern tower with pilasters, corbelled balcony & weathervane spire.
    b.add(lantern, 17, 7, -8, 4.85, 9, 4.85, '#f8f5e9');
    b.add(lantern, 17, 2.6, -8, 5.06, 0.52, 5.06, '#7a7265');
    b.add(lantern, 17, 7.1, -8, 5.02, 0.22, 5.02, '#e2dac6');
    for (const [y, diam, height, tint] of [
      [11.6, 5.46, 0.43, white],
      [11.83, 5.56, 0.08, '#d4ccb8'],
      [12.65, 4.15, 1.95, charcoal],
      [13.63, 4.76, 0.23, white],
      [13.78, 4.92, 0.08, '#c8c4b6'],
    ] as const)
      b.add(lantern, 17, y, -8, diam, height, diam, tint);
    b.add(cap, 17, 14.45, -8, 5.1, 1.65, 5.1, '#384751');
    b.post(17, 15.68, -8, 0.11, 1.6, white);
    b.add(sphere, 17, 15.32, -8, 0.34, 0.34, 0.34, brass);
    b.box(17, 16.25, -8, 0.92, 0.045, 0.045, brass);
    b.box(17, 16.25, -8, 0.045, 0.045, 0.92, brass);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      // Drum pilasters (every other step) & radial corbels under the gallery slab.
      if (i % 2 === 0) {
        b.box(17 + ca * 2.43, 7.1, -8 + sa * 2.43, 0.14, 8.6, 0.14, '#e8e0cc', -a);
      }
      b.add(CORBEL_GEO, 17 + ca * 2.52, 11.24, -8 + sa * 2.52, 0.1, 0.32, 0.3, '#dfd7c3', Math.atan2(ca, sa));
      // Lantern window mullions & gallery railing stanchions.
      b.post(17 + ca * 2.05, 12.7, -8 + sa * 2.05, 0.11, 1.97, cream);
      b.post(17 + ca * 2.59, 12.21, -8 + sa * 2.59, 0.056, 0.95, iron);
    }
    b.add(galleryRing, 17, 12.68, -8, 1, 1, 1, iron, 0, Math.PI / 2);

    // Offset heritage gable (vent omitted because GANGES CENTRE BLDG sign sits inside the gable).
    architecturalGable(b, -6, 6.37, 0.56, 14, 2.25, d, wall, roof, {
      seams: true,
      trimColor: spruce,
    });
    signBackingBoard(b, -6, 6.74, 0.62, 8.46, 0.72, spruce);
    sign(-6, 6.74, 0.62, 8.46, 0.72, 'GANGES CENTRE BLDG', spruce);
    upperWindows(b, 0, 5, 0, w - 2, 10, white, { trimColor: trim });
    architecturalPorch(b, 0, 0, w, 3.1, 2.1, '#473a32', trim, 6, {
      postStyle: 'timber',
      pinstripe: cream,
    });
    shopfrontBay(b, 0, 0, w - 0.6, trim, trim, 0);
    for (const sx of [-0.4, 4.4]) b.box(sx, 3.05, 2.26, 0.07, 0.07, 0.28, iron);
    signBackingBoard(b, 2, 3.05, 2.45, 6, 0.74, '#244674');
    sign(2, 3.05, 2.45, 6, 0.74, 'CANADA POST', '#244674');

    // East glazed wing & upper balustraded terrace.
    b.box(16, 1.43, -5, 4.15, 4.38, 10, wall);
    b.glass(16, 1.55, 0.07, 3.74, 2.41, trim, 4);
    windowTrim(b, 16, 1.55, 0.07, 3.74, 2.41, trim, trimLit, trimShade, false);
    b.box(16, 3.73, -4.43, 4.6, 0.19, 10, trim);
    b.box(16, 3.85, -4.43, 4.66, 0.05, 10.06, trimLit);
    b.box(16, 3.92, 0.49, 4.5, 0.07, 0.1, trim);
    for (let j = 0; j < 12; j++) b.box(13.94 + j * 0.39, 4.25, 0.48, 0.08, 0.74, 0.08, trim);
    b.box(16, 4.65, 0.49, 4.54, 0.11, 0.13, trim);
    b.box(16, 4.72, 0.49, 4.6, 0.036, 0.16, trimLit);
    for (const nx of [13.82, 18.18]) {
      b.box(nx, 4.28, 0.49, 0.16, 0.96, 0.16, trim);
      b.box(nx, 4.8, 0.49, 0.2, 0.06, 0.2, trimLit);
    }
  } else if (style === 'clerestory') {
    // 120-124 Lower Ganges Rd: West Coast mid-century clerestory pavilion.
    b.box(0, h + 0.41, -5.4, 11.9, 1.15, 8.64, '#3b4650');
    b.box(0, h + 0.12, -1.03, 12.06, 0.09, 0.18, trimLit);
    for (let i = -4; i <= 4; i++) {
      const cx = i * 1.29;
      b.box(cx, h + 0.53, -1.03, 1.18, 0.74, 0.1, '#77929f');
      b.box(cx, h + 0.53, -0.97, 0.045, 0.72, 0.04, white);
      b.box(cx, h + 0.16, -0.98, 1.22, 0.05, 0.12, white);
    }
    b.box(0, h + 1.11, -5.41, 12.4, 0.16, 9.22, trim, 0, -0.05);
    b.box(0, h + 1.21, -5.41, 12.52, 0.05, 9.3, trimLit, 0, -0.05);
    for (let i = -3; i <= 3; i++) {
      b.box(i * 1.85, h + 1.0, -0.92, 0.08, 0.12, 0.56, trimShade);
    }
    architecturalPorch(b, 0, 0, w + 0.64, 3.04, 1.53, trim, trim, 4, {
      postStyle: 'craftsman',
      pinstripe: white,
    });
    for (const x of [-6, 0, 6]) {
      shopfrontBay(b, x, 0, 5.98, white, trim, x === 6 ? -1.16 : 0);
      // Low cut-stone planter wall with coping cap & lush coastal shrubs.
      // Leave a passage beside the end of the Lower Ganges stone wall.
      const bed = x === 0 ? -1.05 : x;
      const span = x === 0 ? 3.58 : 5.68;
      b.box(bed, 0.44, 3.27, span, 0.84, 1.59, '#797461');
      b.box(bed, 0.89, 3.27, span + 0.12, 0.08, 1.7, '#a8a18b');
      for (let j = 0; j < 11; j++)
        if (Math.abs(x - 2.7 + j * 0.55 - 1.85) > 1.38)
          b.shrub(
            x - 2.7 + j * 0.55,
            1.06 + 0.17 * Math.sin(j),
            3.44,
            1.36,
            1.48,
            1.45,
            ['#526d33', '#78883d', '#637342'][j % 3],
          );
    }
    sign(-6, 3.09, 1.73, 5.28, 0.41, 'SOTHEBY’S REALTY');
    sign(0, 3.07, 1.73, 5.46, 0.51, 'GANGES              YOGA STUDIO');
    sign(-0.64, 3.09, 1.81, 0.79, 0.79, '♧', cream, trim, 'bold 70px Georgia', true);
    sign(6, 3.1, 1.72, 5.36, 0.51, 'S.S.I.                        CURATED GOODS');
    sign(5.25, 3.13, 1.79, 1.29, 1.29, 'FOLK', trim, white, 'bold 40px Arial', true);
    // Four shallow slabs connect the level porch to the street.
    for (let j = 0; j < 4; j++)
      b.box(1.85, -0.045 + j * 0.012, 5.18 - j * 0.83, 1.74, 0.125, 0.82, '#a6a18a');
    for (const s of [-1, 1]) {
      const x = 1.85 + s * 0.82;
      for (const z of [2.55, 4, 5.45]) b.post(x, 0.51, z, 0.045, 1.02, iron);
      b.box(x, 1.02, 4, 0.05, 0.055, 2.94, iron);
    }
  } else if (style === 'tree') {
    // Tree House Café: raised cedar deck (textured via b.deck), warm timber joinery,
    // sculpted live tree growing through the deck, and believable outdoor café furnishings.
    b.deck(0, -0.5, 11, 7.5);
    const barkDark = '#5c3c28',
      barkMid = '#6f4b33',
      barkWarm = '#825a3e',
      rustRoof = '#883e2e',
      rustLit = litTone(rustRoof, 1.18),
      rustShade = shadeTone(rustRoof, 0.74),
      cedarLit = litTone(cedar, 1.18);

    // Timber-framed kitchen & order pavilion at the back of the deck.
    b.box(0, 1.59, -4.1, 10, 3.68, 2.3, cedar);
    b.box(0, 0.2, -4.1, 10.16, 0.36, 2.44, '#594232');
    for (const px of [-4.95, -2.5, 2.5, 4.95]) {
      b.box(px, 1.75, -2.92, 0.19, 3.45, 0.19, barkDark);
      b.box(px, 3.05, -2.62, 0.1, 0.76, 0.1, barkMid, 0, 0.78);
    }
    b.box(0, 3.24, -2.92, 10.2, 0.22, 0.22, barkDark);
    // Standing-seam terracotta roof overhang with exposed timber rafters underneath.
    b.box(0, 3.36, -2.21, 10.4, 0.17, 5.81, rustRoof);
    b.box(0, 3.32, 0.72, 10.48, 0.21, 0.14, barkDark);
    b.box(0, 3.45, 0.74, 10.56, 0.048, 0.18, rustLit);
    for (let i = -5; i <= 5; i++) {
      b.box(i * 0.98, 3.46, -2.21, 0.032, 0.034, 5.74, i % 2 === 0 ? rustLit : rustShade);
      b.box(i * 0.98, 3.22, -1.1, 0.075, 0.11, 3.55, barkMid);
    }
    // Order counter window (b.glass intact) with projecting cedar counter ledge & corbel brackets.
    b.glass(0, 1.63, -2.91, 8.78, 1.74, iron, 8);
    b.box(0, 0.76, -2.52, 8.96, 0.09, 0.62, timber);
    b.box(0, 0.815, -2.5, 9.02, 0.03, 0.66, litTone(timber, 1.15));
    for (const cx of [-3.6, -1.2, 1.2, 3.6]) {
      b.add(CORBEL_GEO, cx, 0.56, -2.68, 0.09, 0.34, 0.34, barkDark);
    }
    b.box(0, 2.6, -2.8, 9.04, 0.13, 0.18, barkDark);
    // Warm pendant lamps glowing over the order counter.
    for (const lx of [-3.1, -1.05, 1.05, 3.1]) {
      b.post(lx, 2.86, -2.42, 0.024, 0.56, iron);
      b.post(lx, 2.54, -2.42, 0.22, 0.08, rustRoof);
      b.light(lx, 2.46, -2.42, 0.09, 0.11, 0.09, '#ffe2a0');
    }

    // Believable café dining tables with cast-iron bases, timber tops, chairs & deck bench.
    for (const [idx, x] of ([-3.45, 1.47, 3.64] as const).entries()) {
      patioTableSet(b, x, 0.006, -0.85, {
        tableRadius: 0.62,
        tableHeight: 0.8,
        topColor: timber,
        chairColor: cedarLit,
        chairs: idx === 0 ? 3 : 2,
        yaw: idx * 0.9 + 0.75,
      });
      b.light(x, 0.89, -0.85, 0.065, 0.1, 0.065, '#ffe19a');
      b.planter(x, 0.11, 1.27, 0.43);
    }
    // Cozy cedar bench along the left deck railing.
    b.box(-4.95, 0.46, -1.1, 0.5, 0.08, 1.9, timber);
    b.box(-5.16, 0.78, -1.1, 0.08, 0.36, 1.9, cedarLit);
    for (const bz of [-1.82, -0.38]) b.box(-4.95, 0.23, bz, 0.46, 0.42, 0.1, barkDark);

    // Hand-crafted rustic branch balustrade framed cleanly between bottom rail & wide cedar drink cap.
    b.box(0, 0.12, 0.22, w - 0.3, 0.12, 0.14, barkDark);
    for (let i = 0; i < 12; i++) {
      const bx = -4.55 + i * 0.825;
      const tilt = Math.sin(i * 8) * 0.34;
      b.add(BRANCH_GEO, bx, 0.58, 0.21, 0.11, 0.96, 0.11, i % 2 ? barkMid : cedar, 0, 0, tilt);
    }
    b.box(0, 1.12, 0.22, w, 0.16, 0.34, timber);
    b.box(0, 1.21, 0.22, w + 0.08, 0.04, 0.38, litTone(timber, 1.14));
    b.box(0, 0.98, 0.22, w - 0.16, 0.12, 0.18, barkDark);

    // Natural tapered cedar arbor posts, double header tie-beam, knee braces & red entry canopy.
    for (const x of [-4.8, -2.9, 1, 3.7, 4.8]) {
      b.box(x, 0.06, 0.33, 0.3, 0.12, 0.3, '#6d665c');
      b.add(BRANCH_GEO, x, 1.69, 0.33, 0.24, 3.36, 0.24, barkMid, 0, 0, 0.06 * Math.sin(x));
      b.box(x, 2.86, 0.33, 0.25, 0.12, 0.25, barkDark);
      // Timber knee braces tucked high under the arbor beam.
      if (x > -4.5) b.box(x - 0.24, 2.74, 0.33, 0.085, 0.62, 0.085, barkWarm, 0, 0, 0.78);
      if (x < 4.5) b.box(x + 0.24, 2.74, 0.33, 0.085, 0.62, 0.085, barkWarm, 0, 0, -0.78);
    }
    b.box(0, 3.04, 0.33, 10.2, 0.2, 0.24, barkDark);
    b.box(0, 3.3, 0.44, 10.6, 0.21, 2.3, '#913623', 0, -0.19);
    b.box(0, 3.52, 1.56, 10.68, 0.16, 0.12, barkDark);
    for (let i = -5; i <= 5; i++) {
      b.box(i * 1.02, 3.42, 0.44, 0.032, 0.032, 2.24, '#702719', 0, -0.19);
    }

    // Framed cedar menu chalkboard, daily-specials plaque & oval Tree House Café sign.
    b.box(-1, 0.99, 0.48, 1.8, 2, 0.13, '#cf914c');
    b.box(-1, 2.04, 0.48, 1.98, 0.12, 0.18, barkDark);
    for (const s of [-1, 1]) b.box(-1 + s * 0.94, 0.99, 0.49, 0.1, 2.08, 0.16, barkDark);
    b.add(sphere, -1, 1.4, 0.54, 0.73, 0.73, 0.06, iron);
    b.add(sphere, -1, 2.22, 0.56, 2.46, 0.72, 0.08, barkDark);
    sign(-1, 2.22, 0.61, 2.35, 0.63, 'Tree House Café', timber, '#301e12', 'italic 65px Georgia', true);

    // Sculpted natural plum/cedar tree rising organically through a timber tree-well in the deck.
    b.box(2.6, 0.12, 1.7, 1.38, 0.24, 1.38, barkDark);
    b.box(2.6, 0.25, 1.7, 1.46, 0.05, 1.46, timber);
    // Flared root buttresses & curving multi-segment trunk.
    timberLimb(b, 2.6, 0.05, 1.7, 2.52, 1.72, 1.66, 0.68, barkDark);
    timberLimb(b, 2.52, 1.62, 1.66, 2.66, 3.25, 1.78, 0.54, barkMid);
    timberLimb(b, 2.66, 3.12, 1.78, 2.56, 4.35, 1.62, 0.39, barkWarm);
    // Six primary ascending boughs forking into spreading secondary limbs & layered broadleaf canopy.
    const boughs: [number, number, number, number, number, number, number][] = [
      // [endX, endY, endZ, fork1X, fork1Y, fork1Z, fork2Angle]
      [0.45, 5.05, 2.65, -0.75, 5.75, 3.15, 0.55],
      [0.65, 5.15, 0.15, -0.65, 5.9, -0.55, -0.5],
      [2.85, 5.55, -0.35, 2.95, 6.4, -1.5, 0.45],
      [4.95, 5.0, 0.75, 6.1, 5.75, 0.25, -0.55],
      [4.85, 4.95, 3.15, 5.85, 5.65, 3.95, 0.5],
      [2.25, 5.85, 3.55, 1.85, 6.65, 4.45, -0.45],
    ];
    const leafTones = ['#4d6734', '#61743e', '#7a8e41', '#95a14e', '#40582d'];
    for (let i = 0; i < boughs.length; i++) {
      const [ex, ey, ez, fx, fy, fz, spread] = boughs[i];
      const startY = i % 2 === 0 ? 3.2 : 3.95;
      const sx = i % 2 === 0 ? 2.64 : 2.58;
      const sz = i % 2 === 0 ? 1.76 : 1.66;
      timberLimb(b, sx, startY, sz, ex, ey, ez, 0.28, i % 2 === 0 ? barkMid : barkWarm);
      timberLimb(b, ex, ey - 0.08, ez, fx, fy, fz, 0.17, barkWarm);
      // Secondary lateral fork limb.
      const lx = ex + (fx - ex) * Math.cos(spread) - (fz - ez) * Math.sin(spread);
      const lz = ez + (fx - ex) * Math.sin(spread) + (fz - ez) * Math.cos(spread);
      const ly = fy - 0.25;
      timberLimb(b, ex, ey - 0.06, ez, lx, ly, lz, 0.14, barkMid);

      // Layered leafy canopy clusters nestled naturally around each bough fork.
      b.shrub(fx, fy + 0.45, fz, 3.4, 2.55, 3.5, leafTones[i % leafTones.length], i * 1.1);
      b.shrub(lx, ly + 0.55, lz, 2.85, 2.25, 2.95, leafTones[(i + 2) % leafTones.length], i * 1.7 + 0.5);
      b.shrub(
        (ex + fx) * 0.5,
        ey + 0.85,
        (ez + fz) * 0.5,
        2.6,
        2.1,
        2.7,
        leafTones[(i + 3) % leafTones.length],
        i * 0.8,
      );
    }
    // Crown apex foliage cluster unifying the canopy silhouette.
    b.shrub(2.55, 6.45, 1.72, 4.1, 2.9, 4.1, '#718540', 0.4);
    b.shrub(2.15, 6.85, 2.1, 2.9, 2.2, 2.9, '#93a04d', 1.3);

    // Warm string lights draped in a gentle festoon arc across the arbor.
    for (let i = 0; i < 19; i++) {
      const lx = -4.5 + i * 0.5;
      const ly = 2.95 + 0.14 * Math.cos(i * 0.8);
      b.post(lx, ly + 0.09, 1, 0.032, 0.06, iron);
      b.light(lx, ly, 1, 0.09, 0.13, 0.09, '#fed28c');
    }
  } else if (style === 'inn' || style === 'nature' || style === 'trading') {
    const inn = style === 'inn';
    const slope = inn ? 0.38 : 0.26;
    const roofDepth = Math.min(10, d);
    const ridgeRise = roofDepth * 0.5 * Math.sin(slope);
    for (const side of [-1, 1]) {
      b.box(
        0,
        h + 0.65,
        -roofDepth * 0.5 + side * roofDepth * 0.25,
        w + 0.76,
        0.18,
        roofDepth * 0.53,
        roof,
        0,
        side * slope,
      );
      // Standing-seam roof ribs along both pitched roof slopes.
      const ribStep = Math.max(1.4, w / Math.min(12, Math.round(w / 1.5)));
      for (let rx = -w / 2 + 0.6; rx <= w / 2 - 0.6; rx += ribStep) {
        b.box(
          rx,
          h + 0.76,
          -roofDepth * 0.5 + side * roofDepth * 0.25,
          0.036,
          0.036,
          roofDepth * 0.52,
          roofShade,
          0,
          side * slope,
        );
      }
    }
    // Continuous metal ridge cap crowning the pitched roof.
    b.box(0, h + 0.65 + ridgeRise * 0.55 + 0.16, -roofDepth * 0.5, w + 0.82, 0.12, 0.3, roofShade);
    b.box(0, h + 0.65 + ridgeRise * 0.55 + 0.23, -roofDepth * 0.5, w + 0.86, 0.048, 0.16, roofLit);

    shopfrontBay(b, 0, 0, w - 0.8, trim, trim, 0, { brass: true });
    architecturalPorch(b, 0, 0, w + 0.4, 3.08, 2.7, roof, trim, 6, {
      postStyle: 'timber',
      pinstripe: cream,
    });

    if (inn) {
      upperWindows(b, 0, 4.92, 0.03, w - 1, 6, white, { trimColor: trim });
      // Twin heritage hotel brick chimneys rising above the pitched roof.
      for (const cx of [-6.8, 6.8]) {
        b.box(cx, h + 1.85, -roofDepth * 0.5, 0.92, 2.2, 0.92, '#8b4a3a');
        b.box(cx, h + 2.98, -roofDepth * 0.5, 1.06, 0.14, 1.06, '#a99e8b');
        b.post(cx, h + 3.22, -roofDepth * 0.5, 0.28, 0.36, '#755342');
      }
      const signY = h + 0.65 + ridgeRise * 0.55 + 0.9;
      for (const sx of [-3.2, 3.2]) b.post(sx, signY - 0.62, -d / 2 - 0.05, 0.07, 0.98, iron);
      signBackingBoard(b, 0, signY, -d / 2, 8.4, 0.72, iron);
      sign(0, signY, -d / 2, 8.4, 0.72, 'HOTEL   RESTAURANT', iron);
      for (const x of [-4, 6]) {
        architecturalGable(b, x, 3.15, 2.87, 4.32, 0.82, 2.87, wall, roof, {
          truss: true,
          trimColor: trim,
        });
      }
      // Freestanding Salt Spring Inn signboard with timber cross-arm & moulded frame.
      b.post(-6.6, 1, 4, 0.17, 2.35, trim);
      b.box(-6.6, 2.22, 3.96, 0.26, 0.09, 0.22, trimLit);
      b.box(-6.6, 1.93, 4.06, 3.12, 1.32, 0.11, trim);
      sign(-6.6, 1.93, 4.13, 3, 1.22, 'Salt Spring Inn', white, '#963b24');
      // Crisp white heritage picket fence with top/bottom rails & capped gate posts.
      for (const [fx, fw] of [
        [-5.45, 7.6],
        [5.45, 7.6],
      ] as const) {
        b.box(fx, 0.24, 3.74, fw, 0.07, 0.06, white);
        b.box(fx, 0.72, 3.74, fw, 0.07, 0.06, white);
      }
      for (const gx of [-9.25, -1.62, 1.62, 9.25]) {
        b.box(gx, 0.52, 3.78, 0.18, 1.04, 0.18, white);
        b.box(gx, 1.07, 3.78, 0.22, 0.065, 0.22, '#e4dec9');
      }
      for (let i = -26; i <= 26; i++)
        if (Math.abs(i) > 4) b.box(i * 0.35, 0.48, 3.78, 0.125, 0.88, 0.065, white);
    } else {
      if (style === 'trading') {
        architecturalGable(b, 0, 6.13, 0.48, 12.75, 2.85, 17, wall, roof, {
          seams: true,
          trimColor: trim,
        });
        signBackingBoard(b, 0, 6.91, 0.91, 7.48, 0.54, '#923e39');
        sign(0, 6.91, 0.91, 7.48, 0.54, 'SALT SPRING ISLAND TRADING COMPANY', '#923e39');
        upperWindows(b, 0, 5.07, 0.12, 9.2, 3, white, { trimColor: trim });
        // Hanging oval TJ Beans sign suspended from iron hanger rods.
        for (const hx of [-2.42, -1.38]) b.post(hx, 3.04, 2.78, 0.025, 0.44, iron);
        sign(
          -1.9,
          2.48,
          2.81,
          1.65,
          1.49,
          'TJ Beans',
          '#3a291e',
          '#edad53',
          'italic bold 28px Georgia',
          true,
        );
        // Raised timber/stone porch platform, rim fascia, steps & flanking step handrails.
        b.box(0.3, 0.29, 1.5, 14, 0.54, 2.84, '#716351');
        b.box(0.3, 0.57, 2.91, 14.08, 0.09, 0.12, timber);
        for (let j = 0; j < 4; j++) {
          b.box(1.22, 0.075 + j * 0.17, 3.98 - j * 0.38, 3.13, 0.158, 0.42, '#9d9282');
          b.box(1.22, 0.16 + j * 0.17, 4.18 - j * 0.38, 3.16, 0.026, 0.05, '#c2b9a5');
        }
        for (const s of [-1, 1]) {
          const rx = 1.22 + s * 1.56;
          b.box(rx, 0.52, 4.02, 0.11, 0.94, 0.11, trim);
          b.box(rx, 0.96, 2.9, 0.11, 0.94, 0.11, trim);
          b.box(rx, 1.18, 3.46, 0.08, 0.075, 1.32, trimLit, 0, -0.4);
        }
        // Five signature crimson Adirondack porch chairs.
        for (let i = 0; i < 5; i++) {
          adirondackChair(b, -6 + i * 2.93, 0.56, 1.68, crimson);
        }
      } else {
        // Natureworks: country store gable, hanging oval sign & wooden produce display crates.
        architecturalGable(b, 0, 4.28, 0.51, 7.1, 2.22, 7.5, wall, roof, {
          truss: true,
          seams: true,
          trimColor: trim,
        });
        upperWindows(b, 0, 4.58, 0.55, 5.02, 3, white, { trimColor: trim });
        b.box(0, 3.1, 2.78, 1.85, 0.05, 0.05, iron);
        for (const hx of [-0.72, 0.72]) b.post(hx, 3.04, 2.78, 0.025, 0.24, iron);
        b.box(0, 2.79, 2.48, 0.03, 0.76, 0.03, iron);
        sign(0, 2.58, 2.81, 2.87, 1.02, 'natureworks', '#413932', white, '48px Georgia', true);
        // Slatted timber produce bins with corner cleats & fruit mounds.
        for (const u of [-4.5, -3.3, 3.3, 4.5]) {
          b.box(u, 0.54, 1.37, 1.15, 0.91, 0.79, timber);
          b.box(u, 0.99, 1.37, 1.21, 0.06, 0.85, litTone(timber, 1.16));
          for (const s of [-1, 1]) b.box(u + s * 0.55, 0.54, 1.75, 0.075, 0.92, 0.075, shadeTone(timber, 0.75));
          for (let j = 0; j < 10; j++)
            b.add(
              sphere,
              u + 0.2 * ((j % 5) - 2),
              1.06,
              1.19 + Math.floor(j / 5) * 0.29,
              0.24,
              0.24,
              0.24,
              j % 2 ? '#de902f' : '#ccbc32',
            );
        }
      }
      for (let j = 0; j < 36; j++) b.light(j * 0.426 - 7.57, 2.99, 2.83, 0.047, 0.063, 0.048, '#ffd89c');
    }
    for (const x of [-7.8, -3.9, 3.9, 7.8]) {
      b.planter(x, 2.04, 2.8, 0.32);
      b.shrub(x, 0.69, 3.29, 3.9, 1.49, 1.86, '#436239');
    }
  } else if (style === 'moon') {
    // West of the Moon (whimsical seafoam cottage west half) & Waterfront Gallery (crisp east half).
    const seafoam = '#91c9ad';
    b.box(-4.7, 1.75, 0.09, 9.34, 3.49, 0.24, seafoam);
    b.box(-4.7, 0.24, 0.2, 9.38, 0.46, 0.1, shadeTone(seafoam, 0.82));
    b.box(-4.7, 0.48, 0.22, 9.42, 0.045, 0.14, trim);
    architecturalGable(b, -4.7, 3.32, 1.4, 4, 1.32, 4.4, seafoam, roof, {
      truss: true,
      trimColor: trim,
    });
    // Deep cobalt-blue cottage entrance door with stepped surround, lintel, brass pull & threshold.
    b.glass(-4.7, 1.31, 0.26, 1.98, 2.53, '#243e76', 1);
    for (const s of [-1, 1]) {
      b.box(-4.7 + s * 1.11, 1.34, 0.32, 0.14, 2.74, 0.14, '#243e76');
      b.box(-4.7 + s * 0.42, 0.18, 0.41, 0.72, 0.2, 0.02, brass);
    }
    b.box(-4.7, 2.68, 0.35, 2.48, 0.14, 0.18, '#243e76');
    b.box(-4.7, 2.77, 0.38, 2.58, 0.05, 0.22, litTone('#243e76', 1.24));
    b.box(-4.12, 1.16, 0.47, 0.036, 0.42, 0.055, brass);
    b.box(-4.7, 0.04, 0.46, 2.24, 0.06, 0.24, '#8a8579');

    // Collared crimson pilasters with plinth footings & cornice corbels.
    for (const x of [-9.33, -6.42, -3, -0.1]) {
      b.box(x, 1.64, 0.45, 0.18, 3.27, 0.19, trim);
      b.box(x, 0.24, 0.46, 0.26, 0.48, 0.24, trimShade);
      b.box(x, 3.16, 0.47, 0.25, 0.14, 0.24, trimLit);
      b.add(CORBEL_GEO, x, 3.0, 0.6, 0.085, 0.24, 0.2, trim);
    }
    for (const [x, t] of [
      [-7.87, 'West'],
      [-1.55, 'Moon'],
    ] as const) {
      b.box(x, 1.86, 0.21, 2.74, 1.28, 0.04, trim);
      sign(x, 1.86, 0.25, 2.65, 1.19, t, seafoam, '#733e2c', 'italic 72px Georgia');
    }
    // Sculpted golden crescent moon emblem & small flanking brass star studs.
    b.add(sphere, -0.98, 2.86, 0.26, 0.64, 0.72, 0.04, '#bb8144');
    b.add(sphere, -1.12, 2.95, 0.29, 0.56, 0.65, 0.04, seafoam);
    for (const [sx, sy] of [
      [-8.5, 2.85],
      [-7.25, 2.95],
      [-2.15, 2.92],
    ] as const) {
      b.add(sphere, sx, sy, 0.25, 0.11, 0.11, 0.04, brass);
    }

    // Waterfront Gallery (east half): sleek charcoal gallery bay, framed signboard & sconces.
    shopfrontBay(b, 4.75, 0, 9, charcoal, charcoal, 0, { brass: true });
    signBackingBoard(b, 4.75, 3.11, 0.37, 7, 0.71, charcoal);
    sign(4.75, 3.11, 0.37, 7, 0.71, 'Waterfront Gallery', charcoal);
    b.box(4.75, 3.55, 0.34, 7.6, 0.1, 0.24, litTone(charcoal, 1.24));
    for (const lx of [0.85, 8.65]) b.lamp(lx, 2.95, 0.14);
    b.planter(-6.46, 0, 1, 0.5);
    b.planter(-2.74, 0, 1, 0.5);
  } else if (f.keys[0] === 'the-little-coffee-can' || f.keys[0] === 'pvs-patate') {
    const coffee = f.keys[0] === 'the-little-coffee-can';
    // Service hatch recess, heavy timber counter with corbels, sloped corrugated awning & tie-rods.
    b.box(0, 1.56, 0.18, 4.95, 1.73, 0.38, iron);
    b.box(0, 2.48, 0.24, 5.18, 0.1, 0.14, trim);
    b.box(0, 0.93, 0.72, 5.21, 0.14, 0.96, timber);
    b.box(0, 1.01, 0.74, 5.26, 0.032, 1.0, litTone(timber, 1.15));
    for (const cx of [-2.1, 0, 2.1]) {
      b.add(CORBEL_GEO, cx, 0.72, 0.62, 0.09, 0.3, 0.42, trimShade);
    }
    b.box(0, 2.46, 0.81, 5.16, 0.08, 1.72, charcoal, 0, -0.08);
    b.box(0, 2.54, 1.62, 5.22, 0.09, 0.08, trimLit);
    for (let i = -3; i <= 3; i++) b.box(i * 0.74, 2.51, 0.81, 0.032, 0.03, 1.68, litTone(charcoal, 1.22), 0, -0.08);
    for (const side of [-1, 1]) {
      b.box(side * 2.42, 2.1, 0.87, 0.049, 1.49, 0.05, silver, 0, -1.04);
      b.box(side * 2.77, 1.42, 0.09, 0.13, 2.82, 0.14, trim);
    }
    // Interior service shelves & jars/cups.
    for (let j = 0; j < 3; j++) {
      const y = 1.02 + j * 0.42;
      b.box(1.47, y, 0.57, 1.54, 0.068, 0.46, timber);
      for (let i = 0; i < 5; i++)
        b.box(1 + i * 0.245, y + 0.159, 0.62, 0.184, 0.24, 0.125, [cream, '#dc9e42', '#548385'][i % 3]);
    }
    if (coffee) {
      // Brass/chrome espresso machine with group head, hopper & stacked cups.
      b.box(-1.29, 1.31, 0.56, 1.24, 0.58, 0.35, '#c1a066');
      b.box(-1.29, 1.61, 0.56, 1.28, 0.045, 0.38, silver);
      b.post(-1.29, 1.76, 0.56, 0.24, 0.26, iron);
      for (let i = 0; i < 6; i++) b.post(-1.75 + i * 0.17, 1.69, 0.56, 0.133, 0.18, cream);
      // Flanking outdoor café bistro tables with chairs.
      for (const x of [-3.64, 3.64]) {
        patioTableSet(b, x, 0.032, 1.1, {
          tableRadius: 0.46,
          tableHeight: 0.8,
          topColor: cedar,
          chairColor: timber,
          chairs: 2,
          yaw: Math.PI / 2,
        });
      }
    } else {
      // PV's Patate food trailer: wheels, fenders, hitch tongue & roof exhaust hood.
      for (const x of [-1.71, 1.71]) {
        b.add(lantern, x, 0.37, 0.09, 0.87, 0.28, 0.87, iron, 0, Math.PI / 2);
        b.add(lantern, x, 0.37, 0.13, 0.49, 0.26, 0.49, silver, 0, Math.PI / 2);
        b.box(x, 0.84, 0.12, 1.02, 0.08, 0.34, trim);
      }
      // Tow-hitch A-frame tongue on the west end & stainless kitchen exhaust hood on roof.
      b.box(-3.42, 0.34, -1.25, 0.95, 0.09, 0.12, iron, 0.26);
      b.box(-3.42, 0.34, -1.55, 0.95, 0.09, 0.12, iron, -0.26);
      b.post(-3.84, 0.22, -1.4, 0.07, 0.44, silver);
      b.box(0, h + 0.32, -1.25, 1.45, 0.4, 0.95, silver);
      b.box(0, h + 0.54, -1.25, 1.56, 0.06, 1.06, '#8d9492');
    }
    sign(0, 2.66, 1.69, coffee ? 4.73 : 3.43, 0.58, f.name.toUpperCase(), trim, cream, 'bold 60px Arial');
  } else {
    const square = style === 'square',
      deck = style === 'deck',
      gallery = style === 'gallery';
    if (deck || gallery) b.deck(0, 1.66, w, 4);
    const units = shops.filter((s) => s.f === f);
    const fascia = square ? 3.43 : Math.min(h - 0.26, 3.08);
    if (h > 5.7) upperWindows(b, 0, 5.46, 0, w, Math.round(w / 3.6), white, { trimColor: trim });
    architecturalPorch(b, 0, 0, w, fascia, 1.92, deck ? iron : roof, trim, units.length + 1, {
      postStyle: square ? 'craftsman' : deck || gallery ? 'timber' : 'stone',
      pinstripe: square ? white : cream,
    });
    // Waterside timber-and-cable deck rail along outer edge of boardwalk dining decks.
    if (deck) {
      b.rail(0, 3.56, Math.max(2, w - 1.2));
    }
    for (const { offset: x, width, entry, key } of units) {
      shopfrontBay(b, x, 0, width - 0.19, trim, trim, 0, { brass: square || gallery, floor: deck || gallery ? 0.006 : 0.032 });
      if (square) {
        // Grace Point Square Craftsman entablature fascia & 2nd-floor balcony balustrade.
        b.box(x, 3.41, 1.87, width, 0.9, 0.34, wall);
        b.box(x, 2.94, 1.96, width + 0.04, 0.085, 0.2, trim);
        b.box(x, 3.88, 1.98, width + 0.06, 0.095, 0.24, trimLit);
        if (h > 5) {
          b.box(x, 4.09, 1.96, width, 0.21, 0.14, trim);
          b.box(x, 4.18, 1.98, width + 0.04, 0.045, 0.18, trimLit);
          b.box(x, 4.94, 1.96, width, 0.1, 0.1, trim);
          b.box(x, 5.0, 1.97, width + 0.04, 0.036, 0.14, trimLit);
          for (let j = -2; j < 3; j++) b.box(x + (width * j) / 5, 4.54, 1.96, 0.058, 0.84, 0.07, trim);
          for (const s of [-1, 1]) {
            const nx = x + s * (width * 0.5 - 0.1);
            b.box(nx, 4.58, 1.96, 0.15, 1.0, 0.15, trim);
            b.box(nx, 5.11, 1.96, 0.19, 0.06, 0.19, trimLit);
          }
        }
      }
      const bg =
        key === 'harbour-air'
          ? '#204e81'
          : key === 'cibc'
            ? '#972339'
            : key === 'bmo-bank-of-montreal'
              ? '#0060a9'
              : key === 'salt-spring-pharmacy'
                ? '#51761d'
                : trim;
      if (key !== 'cassette-cafe-dive-bar') {
        const sw = Math.min(width - 0.48, gallery ? 7.1 : 9.1, Math.max(4, entry.name.length * 0.385));
        const sh = square ? 0.68 : 0.79;
        if (!square) {
          for (const s of [-1, 1]) b.box(x + s * (sw * 0.36), fascia, 2.16, 0.065, 0.065, 0.36, iron);
          signBackingBoard(b, x, fascia, 2.38, sw, sh, bg);
        }
        sign(x, fascia, 2.38, sw, sh, entry.name.toUpperCase(), bg, white, 'bold 57px Arial', square);
      }
      b.lamp(x - width * 0.37, 2.74, 0.15);
      if (gallery) b.lamp(x + width * 0.37, 2.74, 0.15);
      if (key === 'cassette-cafe-dive-bar') {
        const board = width - 0.3;
        for (const s of [-1, 1]) b.box(s * width * 0.36, 2.93, 2.1, 0.07, 0.07, 0.34, iron);
        b.box(0, 2.95, 2.29, board, 1.02, 0.08, '#2b2228');
        b.box(0, 3.49, 2.31, board + 0.16, 0.07, 0.12, '#4d3a46');
        b.box(0, 2.41, 2.31, board + 0.16, 0.07, 0.12, '#4d3a46');
        sign(0, 3.04, 2.36, 4, 0.82, 'Cassette', '#2b2228', '#fb83b6', 'italic bold 75px Georgia');
        for (let i = 0; i < 24; i++) {
          const lx = ((i + 0.5) / 24 - 0.5) * width;
          const ly = 3.58 + 0.42 * Math.cos(i * 0.27);
          b.post(lx, ly + 0.09, 3.68, 0.028, 0.055, iron);
          b.light(lx, ly, 3.68, 0.094, 0.139, 0.094, '#ffbe79');
        }
      }
      if (width > 6) b.planter(x + width * 0.37, 0, 1, 0.43);
      // The other end of the gallery bay is under the Harbour Building stairs.
      if (deck) {
        // Waterside dining sets with timber tables, cafe chairs & 12-panel peaked parasols.
        for (const side of [-1, 1]) {
          const a = x + side * width * 0.29;
          patioTableSet(b, a, 0.006, 2.49, {
            tableRadius: 0.52,
            tableHeight: 0.88,
            topColor: timber,
            chairColor: cedar,
            chairs: 2,
            umbrellaColor: charcoal,
          });
        }
      }
    }
    if (f.keys[0] === 'whiskers-pet-store') {
      architecturalGable(b, 0, 3.8, 0.23, 6.25, 1.72, 6, wall, roof, {
        vent: true,
        truss: true,
        trimColor: trim,
      });
    }
  }
}
