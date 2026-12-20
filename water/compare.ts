import * as T from 'three';
import { createScene } from '../scene.ts';

const get = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const canvas = get<HTMLCanvasElement>('view');
const overlay = get<HTMLCanvasElement>('a');
const slider = get<HTMLInputElement>('slider');
const shot = get<HTMLSelectElement>('shot');
const light = get<HTMLSelectElement>('light');
const play = get('play');
const load = get('load');
const params = new URLSearchParams(location.search);
const interactions = params.has('interactions');
if (interactions) {
  const tags = document.querySelectorAll('#tags span');
  tags[0].textContent = getMode('original').textContent = 'Before';
  tags[1].textContent = getMode('spectral').textContent = 'After';
  shot.value = params.get('shot') ?? 'wake';
  light.value = params.get('light') ?? '0';
}
function getMode(name: string) {
  return document.querySelector<HTMLButtonElement>(`[data-mode="${name}"]`)!;
}
let mode = params.get('mode') || 'split';
// Show the wave arriving at the Catalina in either comparison. Respect a
// pinned time when comparing different camera angles at the same instant.
const arrival = 114;
let mooring = shot.value === 'mooring';
let time = Number(params.get('t') ?? (mooring ? arrival : 6));
let playing = !params.has('t') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
let dirty = true;
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
const camera = new T.PerspectiveCamera(44, 1, .24, 130000);
const ctx = overlay.getContext('2d')!;
function resize() {
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  overlay.width = canvas.width;
  overlay.height = canvas.height;
  dirty = true;
}
resize();
window.onresize = resize;
function controls() {
  const split = mode === 'split';
  overlay.hidden = slider.hidden = get('divider').hidden = get('tags').hidden = !split;
  play.textContent = playing ? 'Pause' : 'Play';
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button => {
    button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
    button.onclick = () => { mode = button.dataset.mode!; controls(); };
  });
  dirty = true;
}
slider.oninput = () => {
  const at = slider.valueAsNumber;
  overlay.style.clipPath = 'inset(0 ' + (100 - at) + '% 0 0)';
  get('divider').style.left = at + '%';
};
play.onclick = () => { playing = !playing; controls(); };
light.onchange = () => { renderer.shadowMap.needsUpdate = dirty = true; };
shot.onchange = () => {
  const wasMooring = mooring;
  mooring = shot.value === 'mooring';
  if (!params.has('t') && (interactions || mooring || wasMooring)) time = mooring ? arrival : 6;
  renderer.shadowMap.needsUpdate = dirty = true;
};
controls();

async function start() {
  let settleUntil = 0;
  const world = await createScene(renderer, camera, () => {
    // Let progressive model fades finish even with the water paused.
    settleUntil = performance.now() + 350;
    dirty = true;
  }, () => {});
  if (!world.water.supported) {
    throw new Error('Spectral water requires floating-point render targets.');
  }
  const level = -.35;
  function render(spectral: boolean) {
    world.water.select(interactions || spectral, time);
    world.water.interactions(spectral);
    const boat = world.tide(level, time, Number(light.value));
    const { x, z } = boat;
    const target = new T.Vector3(x, level + 1.45, z);
    camera.position.set(x + 19, level + 5.8, z - 11);
    if (shot.value === 'wake') {
      const heading = world.movingBoats.get('grand-banks-42')!.rotation.y;
      const dx = Math.sin(heading), dz = Math.cos(heading);
      camera.position.set(x - 32 * dx + 11 * dz, level + 12, z - 32 * dz - 11 * dx);
      target.set(x - 9 * dx, level, z - 9 * dz);
    } else if (shot.value === 'mooring') {
      camera.position.set(243, level + 4.5, 143);
      target.set(229, level + 2.6, 153);
    } else if (shot.value === 'shore') {
      camera.position.set(-37, level + 4, 236);
      target.set(-57, level, 220);
    } else if (shot.value === 'quarter') {
      camera.position.set(x + 23, level + 4.3, z + 4);
    } else if (shot.value === 'low') {
      camera.position.set(x + 14, level + 1.1, z - 8);
      target.y = level + .65;
    } else if (shot.value === 'marina') {
      camera.position.set(124, 5, 215);
      target.set(80, 1, 238);
    } else if (shot.value === 'high') {
      camera.position.set(484, 365, 525);
      target.set(98, 0, 200);
    }
    if (camera.aspect < 1.15 && shot.value !== 'high' && shot.value !== 'marina') {
      camera.position.sub(target).multiplyScalar(1.15 / camera.aspect).add(target);
    }
    camera.lookAt(target);
    camera.updateMatrixWorld();
    world.updateCamera(camera);
    // Both sides need their own reflected hull at the same paused instant.
    world.draw(camera, { moving: false, refreshReflection: true, seconds: time, level, phase: Number(light.value),
      radius: camera.position.distanceTo(target), closeDock: false, followStop: false });
  }
  // Frame export uses the same live scene, with an explicit simulation clock.
  if (params.has('capture')) {
    document.querySelectorAll('body > :not(#view)').forEach(el => (el as HTMLElement).hidden = true);
    Object.assign(window, { captureWater(t: number, spectral: boolean, view = 'follow', phase = 1) {
      time = t;
      shot.value = view;
      if (light.value !== String(phase)) renderer.shadowMap.needsUpdate = true;
      light.value = String(phase);
      render(spectral);
      return canvas.toDataURL('image/png');
    } });
    return;
  }
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    if (playing) time += dt;
    if (mooring && !params.has('t') && time > 127) time = arrival;
    if (playing || dirty || now < settleUntil) {
      dirty = false;
      if (mode === 'split') {
        render(false);
        ctx.drawImage(canvas, 0, 0);
      }
      render(mode !== 'original');
      load.hidden = true;
    }
    requestAnimationFrame(frame);
  }
  frame(last);
}
start().catch(error => { load.textContent = String(error); console.error(error); });
