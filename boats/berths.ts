import { graceBerths } from './grace-point.ts';
import type { Design } from '@boat-catalog/map-fleet';
import type { Float } from './salt-spring.ts';
import { colours } from './field.ts';
import {
  berthAt,
  gangesMidPier,
  gangesNorth,
  gangesOuter,
  gangesWestPier,
  governmentOuter,
  rainbowMain,
  rainbowNorth,
  townMid,
  townNorth,
  townSouth,
} from './harbour-floats.ts';

export type SideTieSpec = readonly [
  float: Float,
  station: number,
  side: 1 | -1,
  facing: 1 | -1,
  key: Design,
];

// Dock-relative side-tie berths outside Salt Spring Marina.
export const sideTieBerths: readonly SideTieSpec[] = [
  // Ganges Marina outer floats
  [gangesOuter, 58, 1, -1, 'b5788'],
  [gangesOuter, 15, 1, -1, 'so45'],
  [gangesMidPier, 115, 1, -1, 'b4788'],
  [gangesNorth, 24.4, -1, -1, 'banks'],
  // Town floats
  [rainbowMain, 41, -1, 1, 'banks'],
  [rainbowNorth, 12, -1, 1, 'b4788'],
  [rainbowMain, 58, 1, 1, 'at365'],
  [townNorth, 45, 1, -1, 'oceanis50'],
  [townNorth, 24, 1, -1, 'b4788'],
  [townMid, 37, 1, -1, 'moody'],
  [townMid, 19, 1, -1, 'nt37'],
  [townSouth, 25, 1, -1, 't37'],
  [townSouth, 15, -1, -1, 'c27'],
  // Government dock and Rainbow Road
  [governmentOuter, 50.814, 1, 1, 'oceanis38'],
  [rainbowMain, 40, 1, 1, 'm411'],
  [townMid, 18, -1, -1, 'nt32'],
];

// Illustrative berths. Coordinates are hull centres in east/south metres,
// followed by the angle of the bow in radians and the catalog design.
// Keep berth occupancy independent of the scenery random sequence.
const berths: [number, number, number, Design][] = [
  // Ganges Marina west
  [-31.7151, 139.4554, -1.4925, 'nt37'],
  [-29.7459, 150.7045, -1.4925, 'c27'],
  [-28.8999, 156.3396, -1.4925, 'dory'],
  [-29.2524, 162.0684, -1.4925, 'b3288'],
  [-27.8809, 167.6628, -1.4925, 'c22'],
  [-28.4882, 173.4119, -1.4925, 'c320'],
  [-27.8497, 179.0634, 1.6491, 'c30'],
  [-26.7279, 184.6769, -1.4925, 'c25'],
  [-26.8596, 190.3888, -1.4925, 'saturna'],
  [-25.8668, 201.714, -1.4925, 'c27'],
  [-24.8272, 213.0355, 1.6491, 'c25'],
  [-23.999, 230.0751, -1.4925, 'hunter'],
  [-22.8386, 235.6856, 1.6491, 'c27'],
  // Ganges Marina east
  [-17.4764, 138.3391, 4.7907, 'c25'],
  [-16.2465, 143.9442, 1.6491, 'nt32'],
  [-15.2211, 149.7162, 4.7907, 'b3988'],
  [-14.9676, 155.2469, 4.7907, 'saturna'],
  [-14.9346, 160.9458, 4.7907, 'nt32'],
  [-14.8295, 166.6391, 4.7907, 'c27'],
  [-14.5659, 172.32, 1.6491, 'dory'],
  [-12.8098, 189.2868, 1.6491, 'c25'],
  [-11.8976, 194.9168, 4.7907, 'hunter'],
  [-11.2212, 200.5653, 1.6491, 'oceanis35'],
  [-10.9885, 206.2486, 4.7907, 'cw28'],
  [-11.1732, 211.9646, 1.6491, 'b3288'],
  [-10.0088, 217.5748, 4.7907, 'c30'],
  [-10.3124, 223.3001, 1.6491, 'nt32'],
  [-9.9955, 228.9768, 1.6491, 'c27'],
  berthAt(gangesWestPier, 9.4, 1, -1, 'c22', { sideTie: false }),
  // Ganges Marina middle
  [13.012, 166.5132, 1.2151, 'b4087'],
  [14.54, 173.7843, 1.2151, 'oceanis35'],
  [15.2441, 201.3142, -1.9265, 'banks'],
  [16.9298, 215.6946, -1.9265, 'sr340'],
  [19.4456, 223.5064, -1.9265, 'hunter'],
  [20.1387, 230.6414, -1.9265, 'saturna'],
  // Ganges Marina outer
  [40.6306, 138.4814, 1.2699, 'moody'],
  [45.0601, 154.3969, -1.8717, 'moody'],
  [47.6201, 163.0119, 1.2699, 'oceanis41'],
  [47.1984, 170.7009, 1.2699, 'b4788'],
  [54.1884, 204.3545, -1.8717, 'm411'],
  [55.689, 212.6001, 1.2699, 'moody'],
  [57.0119, 220.6675, 1.2699, 'moody'],
  [58.2075, 229.2245, 1.2699, 'b4788'],
  [59.2081, 236.9896, 1.2699, 'oceanis41'],
  [61.1618, 245.4162, 1.2699, 'm411'],
  ...sideTieBerths.map((spec) => berthAt(...spec)),
  ...graceBerths,
];

// Fictional scenery. Each row gives a centre in metres, a heading and a catalog design.
const marinaScene: [number, number, number, Design][] = [
  [44.771906, 57.057351, 1.599091, 'f55'],
  [85.171678, 29.813953, -0.442374, 'b5788'],
  [-13.013963, 44.405984, 0.404892, 'oceanis35'],
  [-62.428627, -81.501900, -2.471071, 'c27'],
  [-67.949449, -78.163525, -2.471071, 'dory'],
  [-73.726934, -73.217628, 0.670522, 'c22'],
  [-76.078778, -71.033291, -2.471071, 'c25'],
  [-81.778480, -66.311177, 0.670522, 'dory'],
  [-51.238148, -92.782177, 0.694738, 'dory'],
  [-40.020837, -101.971128, -2.446854, 'c27'],
  [-32.800837, -108.146603, 0.694738, 'dory'],
  [-44.711522, -56.334126, -2.432966, 'c30'],
  [-57.721276, -60.756036, 0.708626, 'c25'],
  [-52.922774, -49.011421, -2.432966, 'c320'],
  [-58.418924, -45.435757, 0.708626, 'c27'],
  [-67.626103, -38.506672, -2.432966, 'c22'],
  [-29.603007, -64.890180, 0.682317, 'cw28'],
  [-23.794764, -69.635147, 0.682317, 'saturna'],
  [-28.083521, -82.842667, 0.682317, 'c30'],
  [-23.129713, -29.439043, -2.451793, 'oceanis38'],
  [-29.077291, -24.862871, -2.451793, 'sr340'],
  [-38.867772, -16.302170, 0.689800, 't37'],
  [-44.143850, -13.269131, 0.689800, 'hunter'],
  [-53.056123, -3.643935, 0.689800, 'b3988'],
  [-15.442136, -42.712606, -2.452421, 'moody'],
  [-0.490787, -32.107104, 0.682317, 'at365'],
  [-3.717045, -47.971456, 0.682317, 'saturna'],
  [9.976032, -40.633298, 0.682317, 'oceanis38'],
  [21.497687, -49.447043, 0.682317, 'oceanis41'],
  [-5.128741, 4.581384, 0.694738, 'so45'],
  [-21.367019, 15.555425, 0.694738, 'c30'],
  [34.916618, 8.456261, 0.716542, 'hunter'],
  [31.274233, -7.906361, 0.716542, 'oceanis41'],
  [46.884525, 0.881098, 0.716542, 'banks'],
  [41.227137, -17.795046, -2.425051, 'oceanis50'],
  [55.936277, -9.280954, -2.425051, 'oceanis35'],
];
export const marinaBoats = marinaScene.map(([x, z, yaw, key]) => ({ x, z, yaw, key, ...colours(x, z) }));

export const docked = [...marinaBoats, ...berths.map(([x, z, yaw, key]) => ({ x, z, yaw, key, ...colours(x, z) }))];
