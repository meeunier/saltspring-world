import * as T from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { openingScene } from '../overview/view';
import { loadIsland } from '../island/land';
import { islandView } from '../island/navigation';
import { overviewScale } from '../camera';
import { portIsland, portOverview } from './port';

const get = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const form = document.querySelector('form')!;
const status = document.querySelector('output')!;
const view = get<HTMLSelectElement>('view');
const phase = get<HTMLSelectElement>('phase');
const level = get<HTMLInputElement>('level');
const webgpu = get<HTMLButtonElement>('webgpu');
const webgl = get<HTMLButtonElement>('webgl');
const run = get<HTMLButtonElement>('run');

async function start() {
  const options = { antialias: true, alpha: false };
  const gl = new T.WebGLRenderer({ canvas: get<HTMLCanvasElement>('gl'), ...options });
  const gpu = new WebGPURenderer({ canvas: get<HTMLCanvasElement>('gpu'), ...options });
  const camera = new T.PerspectiveCamera(44, 1, 0.24, 130000);
  const harbour = await openingScene('./harbour.bin', gl);
  const island = await loadIsland(harbour.terrain.meshHeight);
  const meshes: T.Mesh[] = [...Object.values(harbour.meshes), island.relief];
  // WebGPU widens packed attributes on upload. Keep the WebGL buffers intact.
  const bindings = () => meshes.map(({ geometry, material }) => ({ geometry, material }));
  const originals = bindings();
  let available = false;
  let updateGPU: ReturnType<typeof portOverview> | undefined;
  try {
    await gpu.init();
    if ('isWebGPUBackend' in gpu.backend && gpu.backend.isWebGPUBackend) {
      for (const mesh of meshes) mesh.geometry = mesh.geometry.clone();
      updateGPU = portOverview(harbour);
      portIsland(island);
      available = true;
    }
  } catch (error) {
    console.warn('WebGPU unavailable', error);
  }
  const nodes = bindings();
  let active = available;
  let testing = false;
  const controls = new OrbitControls(camera, null);
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 100;
  controls.maxDistance = 40000;
  const label = () => (available ? (active ? 'WebGPU' : 'WebGL') : 'WebGPU unavailable · WebGL');
  function draw() {
    const tide = -2.65 + Number(level.value) * 0.032;
    const time = phase.selectedIndex;
    if (view.value === 'island') {
      island.update(camera.position.distanceTo(controls.target), time, tide);
      if (active) gpu.render(island.wide, camera);
      else gl.render(island.wide, camera);
    } else {
      harbour.tide(tide);
      if (active) {
        updateGPU!(tide, time);
        gpu.render(harbour.scene, camera);
      } else harbour.draw(camera, { phase: time });
    }
  }
  function swap(next: boolean) {
    active = next;
    camera.coordinateSystem = active ? T.WebGPUCoordinateSystem : T.WebGLCoordinateSystem;
    camera.updateProjectionMatrix();
    meshes.forEach((mesh, i) => Object.assign(mesh, (active ? nodes : originals)[i]));
    gpu.domElement.hidden = !active;
    gl.domElement.hidden = active;
    webgpu.setAttribute('aria-pressed', String(active));
    webgl.setAttribute('aria-pressed', String(!active));
    if (controls.domElement) controls.disconnect();
    controls.connect(active ? gpu.domElement : gl.domElement);
    controls.enabled = !testing;
    status.value = label() + ' · Drag to orbit, scroll to zoom';
    draw();
  }
  function pose(turn = 0) {
    const scale = overviewScale(camera.aspect);
    const { x, y, z, angle, tilt, r } =
      view.value === 'island'
        ? islandView(camera.aspect)
        : view.value === 'marina'
          ? { x: -8, z: -30, y: 0, r: 309 * scale, angle: 1.19, tilt: 0.61 }
          : { x: 87, z: 388, y: 0, r: 990 * scale, angle: 0.26, tilt: 0.69 };
    controls.target.set(x, y, z);
    camera.position.setFromSphericalCoords(r, Math.PI / 2 - tilt, angle + turn).add(controls.target);
    camera.near = r > 4200 ? 10 : 0.24;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
  }
  function size() {
    camera.aspect = innerWidth / innerHeight;
    gl.setSize(innerWidth, innerHeight, false);
    if (available) gpu.setSize(innerWidth, innerHeight, false);
    pose();
    draw();
  }
  webgl.onclick = () => swap(false);
  webgpu.onclick = () => swap(true);
  webgpu.disabled = run.disabled = !available;
  gpu.onDeviceLost = () => {
    available = false;
    webgpu.disabled = run.disabled = true;
    swap(false);
  };
  view.value = ['island', 'marina'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'harbour';
  view.onchange = () => {
    location.hash = view.value;
    pose();
    draw();
  };
  level.oninput = phase.onchange = draw;
  window.addEventListener('resize', size);
  controls.addEventListener('change', draw);
  const tick = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
  run.onclick = async () => {
    const initial = active;
    const startView = view.value;
    const width = innerWidth,
      height = innerHeight;
    const results = [];
    const eye = camera.position.clone(),
      target = controls.target.clone();
    testing = form.inert = true;
    try {
      for (const next of [false, true]) {
        swap(next);
        status.value = 'Measuring ' + label() + '…';
        const samples = [],
          submission = [];
        let last = await tick();
        for (let i = -30; i < 120; i++) {
          if (!available) throw Error('WebGPU device lost.');
          if (width !== innerWidth || height !== innerHeight || document.hidden)
            throw Error('Keep this window visible and at the same size.');
          pose(i * 0.004);
          const start = performance.now();
          draw();
          if (i >= 0) submission.push(performance.now() - start);
          const now = await tick();
          if (i >= 0) samples.push(now - last);
          last = now;
        }
        samples.sort((a, b) => a - b);
        submission.sort((a, b) => a - b);
        results.push(
          label() +
            ' ' +
            samples[59].toFixed(1) +
            ' / ' +
            samples[113].toFixed(1) +
            ' · submit ' +
            submission[59].toFixed(2) +
            ' / ' +
            submission[113].toFixed(2),
        );
      }
    } catch (error) {
      results.splice(0, results.length, String(error));
    } finally {
      testing = form.inert = false;
      camera.position.copy(eye);
      controls.target.copy(target);
      camera.lookAt(target);
      swap(available && initial);
      status.value = startView + ' · ' + width + '×' + height + ' · median / p95 ms · ' + results.join(' · ');
    }
  };
  pose();
  swap(active);
  size();
  form.inert = false;
}
start().catch((error) => {
  console.error(error);
  status.value = String(error);
});
