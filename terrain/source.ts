// Development default: fetch the source terrain.bin directly.
// Production builds replace this module in vite.config.mjs with a build-time
// lossless delta + gzip compressed asset so the raw 1.12 MB grid stays out of
// the production bundle and eager download path.
export const terrainUrl = new URL('../terrain.bin', import.meta.url).href;
export const terrainCompressed = false;
