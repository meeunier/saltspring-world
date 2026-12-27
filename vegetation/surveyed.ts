import { evergreens, type Model } from '../model';
import { fir, maple } from '../foliage';
import { habitat } from './habitat.ts';
import { alder, broadleaf, cedar, oak, redcedar } from '../planting';
import type { Survey } from '../downtown/structures';

// Every tree here was measured. survey.py finds the crowns in LidarBC's 2024
// flight. The area matches the village canvas in town.ts.
export const surveyed = (x: number, z: number) => x > -680 && x < 1020 && z > -830 && z < 870;

export function plantSurvey(
  model: Model,
  { trees, palette: { leaves, turning } }: Survey,
  ground: (x: number, z: number) => number,
  blocked: (x: number, z: number) => boolean,
  shade: (x: number, z: number, radius: number) => void,
  aerial: boolean,
) {
  for (let i = 0; i < trees.length; i += 5) {
    const x = trees[i] / 10, z = trees[i + 1] / 10, height = trees[i + 2] / 10, radius = trees[i + 3] / 10;
    const y = ground(x, z);
    if (y < 1.7 || blocked(x, z)) continue;
    const seed = Math.abs(trees[i] * 31 + trees[i + 1] * 17);
    const conifer = trees[i + 4] === 1;
    // The crowns meet in a stand. An open tree reaches past its measured disc.
    const width = Math.min(height * (conifer ? 0.62 : 1.15), Math.max(height * (conifer ? 0.27 : 0.5), radius * 2.35));
    let tint = conifer ? evergreens[seed % evergreens.length] : seed % 29 === 0 ? turning[seed % 2] : leaves[seed % leaves.length];
    // The same paths continue past the village. Model.bake selects the
    // distant crown by camera distance across the entire survey.
    // Keep the original batch order for the opening baker's strided sample.
    const village = x > -330 && x < 240 && z > -440 && z < 760;
    const close = !aerial || village;
    const crown = conifer ? (close ? cedar : fir) : close ? broadleaf : maple;
    const yaw = seed % 628 / 100;
    shade(x, z, Math.max(1.6, width * 0.62));
    let shape = crown.geometry;
    // Keep managed village plantings and the opening bake unchanged.
    if (!aerial && !village) {
      const site = habitat(x, z, ground);
      if (site === 'rock' && !conifer && seed % 3) {
        model.specimen('arbutus', x, y - 0.25, z, height, width, yaw);
        continue;
      }
      if (site === 'damp' && seed % 3) {
        if (conifer) {
          shape = redcedar;
          tint = '#35604a';
        } else if (width < height * 0.85) {
          shape = alder;
          tint = '#739052';
        }
      }
      if (site === 'open' && !conifer && width > height * 0.75 && seed % 4 === 0) {
        shape = oak;
        tint = '#7b823a';
      }
    }
    model.add(shape, x, y - 0.25 + height / 2, z, width, height, width, tint, yaw);
  }
}
