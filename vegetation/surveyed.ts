import { evergreens, type Model } from '../model';
import { broadleaf, cedar } from '../planting';
import { fir, maple } from '../foliage';

// Every tree here was measured. survey.py finds the crowns in LidarBC's 2024
// flight. The area matches the village canvas in town.ts.
export const surveyed = (x: number, z: number) => x > -680 && x < 1020 && z > -830 && z < 870;

const leaves = ['#4d7040', '#587a45', '#476a3e', '#5f7c47', '#517546', '#42633a', '#67804a'];
const turning = ['#8f8a46', '#a07c3c'];

export function plantSurvey(
  model: Model,
  trees: number[],
  ground: (x: number, z: number) => number,
  blocked: (x: number, z: number) => boolean,
  shade: (x: number, z: number, radius: number) => void,
) {
  for (let i = 0; i < trees.length; i += 5) {
    const x = trees[i] / 10, z = trees[i + 1] / 10, height = trees[i + 2] / 10, radius = trees[i + 3] / 10;
    const y = ground(x, z);
    if (y < 1.7 || blocked(x, z)) continue;
    const seed = Math.abs(trees[i] * 31 + trees[i + 1] * 17);
    const conifer = trees[i + 4] === 1;
    // The crowns meet in a stand. An open tree reaches past its measured disc.
    const width = Math.min(height * (conifer ? 0.62 : 1.15), Math.max(height * (conifer ? 0.27 : 0.5), radius * 2.35));
    const tint = conifer ? evergreens[seed % evergreens.length] : seed % 29 === 0 ? turning[seed % 2] : leaves[seed % leaves.length];
    const close = x > -330 && x < 240 && z > -440 && z < 760;
    const crown = conifer ? (close ? cedar : fir) : close ? broadleaf : maple;
    model.add(crown.geometry, x, y - 0.25 + height / 2, z, width, height, width, tint, seed % 628 / 100);
    shade(x, z, Math.max(1.6, width * 0.62));
  }
}
