// Illustrative site classes based on the Islands Trust Salt Spring central
// and south map legends (DA, DO, DS, DG, RF and RK). These are terrain
// estimates, not mapped polygons or observations of individual species.
type Height = (x: number, z: number) => number;

export function habitat(x: number, z: number, ground: Height) {
  const h = ground(x, z);
  const east = ground(x + 18, z), west = ground(x - 18, z);
  const north = ground(x, z - 18), south = ground(x, z + 18);
  // Positive Z points south. A downhill southern or western exposure dries
  // sooner. Concave ground is a proxy for drainage into a hollow.
  const slope = Math.hypot(east - west, north - south) / 36;
  const sun = (north - south + 0.45 * (east - west)) / 36;
  const hollow = (east + west + north + south) / 4 - h;
  if (h < 16 && slope > 0.13 && Math.min(east, west, north, south) < 1.7) return 'rock';
  if (sun > 0.15 && hollow < 0.25) return 'open';
  if (hollow > 0.7 || (sun < -0.11 && hollow > -0.3)) return 'damp';
  return 'upland';
}
