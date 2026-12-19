import { LoadingManager } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let sequence = 0;

// A browser can drop the page request while its service worker continues
// downloading. Give the worker a per-tab request ID so it can stop as well.
export function boatLoader(signal?: AbortSignal) {
  const manager = new LoadingManager();
  const loader = new GLTFLoader(manager);
  if (!signal) return loader;
  signal.throwIfAborted();
  let worker: ServiceWorker | null | undefined;
  try {
    worker = globalThis.navigator?.serviceWorker?.controller;
  } catch {
    // Storage restrictions can block access to the service worker entirely.
  }
  const id = String(++sequence);
  if (worker) loader.setRequestHeader({ 'X-Boat-Request': id });
  signal.addEventListener(
    'abort',
    () => {
      manager.abort();
      if (worker && worker.state !== 'redundant') worker.postMessage({ cancelBoat: id });
    },
    { once: true },
  );
  return loader;
}
