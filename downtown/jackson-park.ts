import type { Model } from '../model';
import { broadleaf } from '../planting';

// Michal Klajban, CC BY-SA 4.0, Wikimedia Commons, reference only:
// https://commons.wikimedia.org/wiki/File:A_small_park_on_the_corner_of_McPhillips_-_Jackson_Ave,_Ganges,_British_Columbia,_Canada_10.jpg
// CRD 2025 orthophoto (UTM 10N 463074,5411120 to 463174,5411220) for
// the western tree line. Furniture, crossings and heights are estimates.
export function jacksonLawn(x: number, z: number) {
  return x > -246 && x < -211 && z >= 563 && z <= 598;
}

// Eastern edge of the adjoining parking polygon in ganges-osm.json.
const parkingEdge = (z: number) => -244.6 + (z - 563.7) * 3.5 / 42.9;
const crossings = [571, 589];
const nearCrossing = (z: number, margin: number) => crossings.some(mid => Math.abs(mid - z) < margin);

export function jacksonPark(
  m: Model,
  ground: (x: number, z: number) => number,
  shade: (x: number, z: number, radius: number) => void,
) {
  // Taller trees at the parking edge, with understory between the paths.
  for (const [z, h] of [[564, 12], [568, 9], [574, 13], [578, 10], [585, 14], [592, 12], [598, 15]]) {
    const x = parkingEdge(z) + 0.75 + 0.25 * Math.sin(z);
    const y = ground(x, z);
    shade(x, z, 6);
    m.add(broadleaf.geometry, x, y + h / 2, z, 9, h, 10, '#334d2e', z);
    if (!nearCrossing(z, 4.5)) m.shrub(x, y + 2, z, 4.2, 5.6, 4, '#324e29', z);
  }
  for (let z = 563; z <= 598; z++) {
    if (nearCrossing(z, 3.5)) continue;
    const x = parkingEdge(z) + 1.4 + 0.4 * Math.cos(z);
    m.shrub(x, ground(x, z) + 0.74, z, 3, 2.7 + Math.sin(z), 2.4, '#354827', z);
  }

  // Leave gaps between the hanging branches for the two crossings.
  for (const [x, z, h] of [[-239, 565, 11], [-241, 575.5, 8], [-239.8, 583, 9.5], [-240, 595, 8.5]]) {
    const y = ground(x, z);
    shade(x, z, h * 0.63);
    m.add(broadleaf.geometry, x, y + h / 2, z, h, h, h, '#65783c', z);
    for (let i = 0; i < 23; i++) {
      const a = i * 2.4 + z;
      const r = h * (0.32 + 0.08 * Math.sin(i));
      const length = h * (0.51 + 0.14 * Math.cos(a * 4));
      const branchZ = z + r * Math.sin(a);
      const branchX = x + r * Math.cos(a);
      if (nearCrossing(branchZ, 2.3) || branchX < parkingEdge(branchZ)) continue;
      m.shrub(branchX, y + h * 0.74 - length / 2, branchZ,
        1.55, length, 1.35, i % 2 ? '#859947' : '#647c3c', a, Math.PI);
    }
    for (let i = -3; i <= 3; i++) {
      if (nearCrossing(z + i, 2.5)) continue;
      m.shrub(x + Math.sin(i), y + 0.32, z + i, 2, 0.95 + 0.4 * Math.cos(i), 1.7, '#465926', i);
    }
  }

  const timber = '#886444';
  for (const z of crossings) {
    // Keep both corners on grass where the parking edge slopes.
    const start = parkingEdge(z + 0.925);
    const span = -236.63 - start;
    const boards = Math.round(span / 0.25);
    const step = span / boards;
    const y = ground(-241, z);
    for (let i = 0; i < boards; i++)
      m.box(start + (i + 0.5) * step, y + 0.01, z, step - 0.01, 0.14, 1.85, i % 3 ? timber : '#a47e58');
    for (const edge of [z - 0.87, z + 0.87]) {
      for (let i = 0; i <= 4; i++)
        m.box(start + 0.07 + i * (span - 0.14) / 4, y + 0.52, edge, 0.14, 1.24, 0.14, timber);
      for (const rail of [0.56, 1.05])
        m.box(start + span / 2, y + rail, edge, span, 0.12, 0.14, '#b29270');
    }
    m.post(-236, y + 1.7, z + 1.45, 0.11, 3.6, '#285967');
    m.rock(-236, y + 3.6, z + 1.45, 0.38, 0.42, 0.38, '#fff3cd');
  }
  const sign = ground(-236, 569.6);
  m.post(-236, sign + 0.5, 569.6, 0.08, 1.1, timber);
  m.box(-236, sign + 0.96, 569.6, 0.07, 0.4, 0.54, '#ece5cf');
  m.box(-235.96, sign + 0.96, 569.6, 0.02, 0.28, 0.42, '#447683');

  // Slatted bench facing the lawn.
  const y = ground(-236, 582);
  for (const z of [581.2, 582.8]) {
    m.box(-236.25, y + 0.44, z, 0.11, 1.05, 0.12, '#493b30');
    m.box(-235.8, y + 0.19, z, 0.11, 0.52, 0.12, '#493b30');
  }
  for (let i = 0; i < 4; i++) {
    m.box(-236.17 + i * 0.13, y + 0.46, 582, 0.12, 0.07, 2.1, timber);
    m.box(-236.16, y + 0.61 + i * 0.12, 582, 0.07, 0.1, 2.1, '#a47e58');
  }
}
