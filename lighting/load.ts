import { localUrl, islandUrl } from './source';

// Decode while the detailed scene is being assembled. The first frame never
// waits on the network. Release decoded images once the textures own the pixels.
function load(url: string) {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  return image;
}
let pending: ReturnType<typeof start> | undefined;
function start() {
  return { harbour: load(localUrl), island: load(islandUrl) };
}
export function warmLighting() {
  pending ??= start();
}
export function takeLighting() {
  const images = pending ?? start();
  pending = undefined;
  return images;
}
