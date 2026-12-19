import { readMap } from '../network/read.ts';
import { decodeTerrain } from './codec.ts';
import { terrainCompressed, terrainUrl } from './source.ts';
import type { Grid } from './grid.ts';

export async function loadTerrain(): Promise<Grid> {
  return readMap(terrainUrl, async response => decodeTerrain(await response.arrayBuffer(), terrainCompressed));
}
