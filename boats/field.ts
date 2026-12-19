import { fleet, type Design } from '@boat-catalog/map-fleet';
import { colours } from './colours.ts';
import { moorings } from '../moorings.ts';
export { colours };

// Illustrative moorings in east/south metres. Assignments stay at their
// coordinates even if the order of the mooring list changes.
const positions: Partial<Record<Design, [number, number][]>> = {
  moody: [[204, 65], [394, 228], [402, 1125]],
  c30: [[219, 115], [328, 174], [356, 272], [447, 287], [300, 304], [685, 459], [319, 708], [485, 769], [307, 925], [407, 979], [297, 1004]],
  c25: [[229, 153], [473, 230], [303, 874], [466, 963], [228, 968], [326, 985], [517, 1080]],
  hunter: [[243, 180], [238, 283], [392, 280], [533, 315], [280, 459], [423, 744], [252, 807], [440, 894], [218, 903], [359, 910], [285, 911]],
  oceanis41: [[196, 256], [399, 315], [261, 197], [312, 254], [256, 433], [371, 861], [263, 864], [544, 879], [313, 1063], [497, 1130]],
  b4087: [[225, 260], [368, 952], [439, 996]],
  c27: [[257, 125], [436, 220], [520, 248], [359, 557], [359, 700], [272, 827], [311, 897], [620, 977], [247, 981], [445, 1033], [303, 1091]],
  dory: [[261, 159], [486, 284], [660, 350], [340, 960], [235, 1003], [552, 1103], [466, 1104], [327, 1113]],
  oceanis35: [[356, 183], [414, 252], [523, 379], [306, 741], [252, 909]],
  nt37: [[305, 215], [275, 290], [381, 774], [397, 1008]],
  banks: [[257, 228], [402, 718], [327, 763], [524, 941], [407, 948]],
  saturna: [[368, 243], [257, 267], [472, 336], [586, 355], [392, 554], [322, 856], [237, 890], [399, 905], [544, 984], [378, 1074]],
  r27: [[483, 307], [252, 1024], [342, 1088]],
  oceanis38: [[331, 326], [617, 287], [667, 411], [377, 744], [246, 843], [308, 949], [502, 967], [375, 1028], [362, 1110]],
  c22: [[545, 278], [228, 925], [331, 1017]],
  b3288: [[405, 800], [276, 959]],
  nt32: [[239, 866], [444, 1131]],
  lagoon: [[478, 1004]],
};

const assignments = new Map<string, Design>();
for (const key of Object.keys(positions) as Design[])
  for (const point of positions[key]!) assignments.set(point.join(','), key);

export const field = moorings.map(([x, z]) => {
  const point = x + ',' + z;
  const key = assignments.get(point);
  if (!key) throw Error('Missing mooring design at ' + point);
  const { length, beam, stem, sail } = fleet[key];
  // A common northwest heading, with a local shift and a little individual swing.
  const yaw = (-133 + 5 * Math.sin((x + z) / 75)) * Math.PI / 180 + 0.1176 * Math.sin(13 * x + z);
  return { key, x, z, yaw, length, beam, stem, sail, ...colours(x, z) };
});
export type Mooring = (typeof field)[number];
