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
let mode = params.get('mode') || 'split';
let time = Number(params.get('t') ?? 6);
let playing = !params.has('t') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
let dirty = true;
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
const camera = new T.PerspectiveCamera(44, 1, .24, 11000);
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
shot.onchange = light.onchange = () => { renderer.shadowMap.needsUpdate = dirty = true; };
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
    world.water.select(spectral, time);
    const boat = world.tide(level, time, Number(light.value));
    const { x, z } = boat;
    const target = new T.Vector3(x, level + 1.45, z);
    camera.position.set(x + 19, level + 5.8, z - 11);
    if (shot.value === 'quarter') {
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
    world.draw(camera, { moving: false, water: spectral ? 'waves' : 'plain', refreshReflection: true, seconds: time, level, phase: Number(light.value),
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
