import './ride.css';
import * as T from 'three';
import { finishes } from '../gpu/bindings.ts';
import { nearFulford } from '../island/navigation.ts';
import type { Obstacles } from '../obstacles.ts';
import { streets as loadTown } from '../town.ts';
import { WALK_SPAWN, walkLandmark } from '../walk/bounds.ts';
import type { WalkInput } from '../walk/controller.ts';
import { ease, parked, pedal, wrap, type Ground } from './bike.ts';
import { createCycle } from './cycle.ts';
import { fulfordGround } from './fulford.ts';
import { deckHeight } from './decks.ts';
import { gangesGround, nearestStreet } from './ganges.ts';
import { arrivals, leaving, type Pose, type Town } from './journey.ts';

type Height = (x: number, z: number) => number;
type Host = {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  layer: HTMLElement;
  terrain: { surface: T.Material; meshHeight: Height; obstacles: Obstacles; fulford?: Ground };
  places: { name: string; x: number; z: number }[];
  phase: () => number;
  tide: () => number;
  // Resolves to undefined when the village cannot be downloaded.
  fulford: () => Promise<T.Object3D | undefined>;
};

const FLIGHT = 2.6;
const FADE = 0.45;
const viewKey = 'saltspring.rideView';
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export async function createRide(host: Host) {
  const { roads } = await loadTown();
  const { terrain, camera } = host;
  const cycle = createCycle();
  cycle.root.userData.ignorePick = true;
  cycle.root.visible = false;
  host.scene.add(cycle.root);

  const road = finishes.get(terrain.surface);
  if (road?.type !== 'road') throw Error('Missing street network');
  const { streets } = road;
  const canvas = (terrain.surface as T.MeshLambertMaterial).map!.image as HTMLCanvasElement;
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
  const grounds: { ganges: Ground; fulford?: Ground } = {
    ganges: gangesGround(streets, roads, { data, size: canvas.width }, terrain.meshHeight, host.tide, terrain.obstacles),
  };
  let town: Town = 'ganges';
  let ground = grounds.ganges;
  const home: Pose = { x: WALK_SPAWN.x, z: WALK_SPAWN.z, heading: WALK_SPAWN.heading };
  let bike = parked(home.x, home.z, home.heading, ground);

  const tools = document.createElement('div');
  tools.id = 'ride-tools';
  tools.hidden = true;
  tools.innerHTML = `<button type="button" data-ride="view" title="Change view (C)">View</button>
    <button type="button" data-ride="wheelie" title="Hold for a wheelie (Space)">Wheelie</button>
    <button type="button" data-ride="bell" title="Ring the bell (B)">Bell</button>`;
  const shade = document.createElement('div');
  shade.id = 'ride-shade';
  shade.setAttribute('role', 'status');
  host.layer.append(tools, shade);

  let active = false, cockpit = true, wheelie = false;
  try { cockpit = localStorage.getItem(viewKey) !== 'chase'; } catch { /* Storage is optional. */ }
  let sprint = false;
  let yaw = 0, pitch = 0, lookedAt = -Infinity, clock = 0;
  let distance = 4.6, chaseYaw = 0;
  let flight = 1;
  const flownFrom = new T.Vector3(), flownLook = new T.Vector3();
  let jump: { to: Town; clock: number; moved: boolean; ready: boolean } | undefined;
  let loading: Promise<boolean> | undefined;
  let scouted = false;
  let trips = 0;

  function prepareFulford() {
    return loading ??= host.fulford().then(async (village) => {
      if (village) terrain.fulford = grounds.fulford = await fulfordGround(village, host.tide, terrain.obstacles);
      else loading = undefined;
      return !!village;
    });
  }

  const eye = new T.Vector3(), lookAt = new T.Vector3(), pivot = new T.Vector3(), wanted = new T.Vector3();
  const up = new T.Vector3();
  const state = {
    x: bike.x, y: bike.y, z: bike.z, heading: bike.heading,
    gaitPhase: 0, strideBlend: 0, landmark: '', cameraYaw: 0, cameraPitch: 0, cameraDistance: 2, zoom: 1,
    eye, lookAt,
  };

  function put(pose: Pose, where: Town) {
    town = where;
    ground = grounds[where]!;
    bike = parked(pose.x, pose.z, pose.heading, ground);
    chaseYaw = pose.heading;
    yaw = pitch = 0;
  }

  let audio: AudioContext | undefined;
  function bell() {
    try {
      audio ??= new AudioContext();
      const now = audio.currentTime;
      for (const start of [0, 0.13])
        for (const [frequency, level] of [[2210, 0.1], [3475, 0.05], [5120, 0.02]]) {
          const tone = audio.createOscillator(), gain = audio.createGain();
          tone.frequency.value = frequency;
          gain.gain.setValueAtTime(level, now + start);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + start + 0.9);
          tone.connect(gain).connect(audio.destination);
          tone.start(now + start);
          tone.stop(now + start + 1);
        }
    } catch { /* The ride works without sound. */ }
  }
  function setView(over: boolean) {
    cockpit = over;
    chaseYaw = bike.heading;
    yaw = pitch = 0;
    try { localStorage.setItem(viewKey, over ? 'cockpit' : 'chase'); } catch { /* Keep the session choice. */ }
  }
  // Level street with room to set off, not a doorstep or a parked car.
  function clear({ x, z, heading }: Pose) {
    const { height, move } = grounds.ganges;
    for (const along of [-1.5, 0, 1.5]) {
      const u = x + Math.sin(heading) * along, v = z + Math.cos(heading) * along;
      if (height(u, v) - Math.max(terrain.meshHeight(u, v), deckHeight(u, v)) > 0.2) return false;
      if (move(x, z, u, v).blocked) return false;
    }
    return true;
  }
  // Return to the nearest lane after getting wedged behind something.
  function rescue() {
    if (jump) return;
    const street = town === 'ganges' && nearestStreet(streets, bike.x, bike.z, bike.heading, clear);
    put(street || arrivals[town], town);
  }
  const click = (event: MouseEvent) => {
    const action = (event.target as HTMLElement).dataset.ride;
    if (action === 'view') setView(!cockpit);
    if (action === 'bell') bell();
    // Give the keys back to the bike after a click. Keyboard users keep focus.
    if (event.detail > 0) (document.activeElement as HTMLElement | null)?.blur();
  };
  tools.addEventListener('click', click);
  const hold = tools.querySelector<HTMLElement>('[data-ride=wheelie]')!;
  hold.onpointerdown = (e) => { hold.setPointerCapture(e.pointerId); wheelie = true; };
  hold.onpointerup = hold.onpointercancel = hold.onlostpointercapture = () => { wheelie = false; };
  const busy = (e: KeyboardEvent) => !active || e.metaKey || e.ctrlKey || e.altKey ||
    !!document.querySelector('dialog[open], :popover-open, #help-button[data-open]') ||
    (e.target instanceof Element && !!e.target.closest('input, textarea, select, button, a, [role=radio]'));
  window.addEventListener('keydown', (e) => {
    if (busy(e)) return;
    if (e.code === 'Space') { e.preventDefault(); wheelie = true; }
    else if (e.repeat) return;
    else if (e.code === 'KeyC') setView(!cockpit);
    else if (e.code === 'KeyB') bell();
    else if (e.code === 'KeyR') rescue();
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') wheelie = false; });
  window.addEventListener('blur', () => { wheelie = false; });

  const hint = document.querySelector<HTMLElement>('.walk-hint')!;
  const tip = document.querySelector<HTMLElement>('.walk-tip')!;
  const pad = document.querySelector<HTMLElement>('#walk-pad')!;
  const walking = [hint.textContent, tip.textContent, pad.ariaLabel] as const;

  function whereabouts() {
    let name = town === 'fulford' ? 'Fulford Harbour' : 'Ganges', nearest = 55;
    for (const p of host.places) {
      // Camera stops are places to look from, not places to be.
      if (/aerial/i.test(p.name)) continue;
      const d = Math.hypot(p.x - bike.x, p.z - bike.z);
      if (d < nearest) { nearest = d; name = p.name; }
    }
    if (nearest < 55) return name;
    if (town === 'ganges' && Math.hypot(bike.x - 40, bike.z - 485) < 130) return walkLandmark(bike.x, bike.z);
    return name;
  }

  // The jump keeps its own clock, so the bike rolls while the screen darkens.
  function travel(dt: number) {
    // Fetch the far village on the way out of town, not on every ride.
    const leavingTown = town === 'ganges' && bike.z > 620;
    if (leavingTown && !scouted) void prepareFulford();
    scouted = leavingTown;
    if (!jump) {
      const to = leaving(town, bike, bike.speed);
      if (!to) return;
      jump = { to, clock: 0, moved: false, ready: false };
      shade.textContent = to === 'fulford' ? 'To Fulford Harbour' : 'To Ganges';
      shade.classList.add('on');
      const trip = jump;
      if (to === 'ganges') trip.ready = true;
      else void prepareFulford().then((arrived) => {
        if (arrived) trip.ready = true;
        else if (jump === trip) {
          // Turn around instead of leaving the rider in the dark.
          jump = undefined;
          shade.classList.remove('on');
          put(arrivals.ganges, 'ganges');
        }
      });
      return;
    }
    jump.clock += dt;
    if (!jump.moved && jump.ready && jump.clock > FADE + 0.35) {
      put(arrivals[jump.to], jump.to);
      bike.speed = 6;
      jump.moved = true;
      jump.clock = 0;
    } else if (jump.moved && jump.clock > 0.5) {
      shade.classList.remove('on');
      jump = undefined;
    }
  }

  function aim(dt: number, reduced: boolean) {
    const riding = Math.abs(bike.speed) > 0.6;
    // Look around freely, then settle back on the road ahead.
    if (riding && clock - lookedAt > 1.6) {
      yaw = ease(yaw, 0, 2.4, dt);
      pitch = ease(pitch, 0, 2.4, dt);
    }
    chaseYaw = wrap(chaseYaw + wrap(bike.heading - chaseYaw) * (reduced ? 1 : 1 - Math.exp(-3.6 * dt)));
    const fov = cockpit ? (camera.aspect < 1 ? 78 : 62) : (camera.aspect < 1 ? 62 : 50);
    if (cockpit) {
      cycle.place([0, 1.47, -0.46], eye);
      const facing = bike.heading + yaw - (reduced ? 0 : bike.steer * 0.25);
      const down = -0.2 - pitch + (reduced ? 0 : bike.wheelie * 0.55 + bike.pitch * 0.6);
      lookAt.set(Math.sin(facing) * Math.cos(down), Math.sin(down), Math.cos(facing) * Math.cos(down)).multiplyScalar(8).add(eye);
      const roll = reduced ? 0 : bike.lean * 0.45;
      up.set(-Math.cos(bike.heading) * Math.sin(roll), Math.cos(roll), Math.sin(bike.heading) * Math.sin(roll));
      state.cameraDistance = 1.6;
    } else {
      const facing = chaseYaw + yaw, down = 0.2 + pitch;
      pivot.set(bike.x, bike.y + 1.15, bike.z);
      wanted.set(-Math.sin(facing) * Math.cos(down), Math.sin(down), -Math.cos(facing) * Math.cos(down)).multiplyScalar(distance).add(pivot);
      const clear = town === 'ganges' ? terrain.obstacles.cameraClip(pivot, wanted, host.tide(), 0.6) : distance;
      state.cameraDistance = clear < state.cameraDistance ? clear : ease(state.cameraDistance, clear, 4, dt);
      eye.copy(pivot).lerp(wanted, state.cameraDistance / distance);
      eye.y = Math.max(eye.y, ground.height(eye.x, eye.z) + 0.4);
      lookAt.set(pivot.x + Math.sin(facing) * 0.8, pivot.y, pivot.z + Math.cos(facing) * 0.8);
      up.set(0, 1, 0);
    }
    if (flight < 1) {
      // Come down from wherever the visitor was looking and settle on the saddle.
      const t = smooth(flight), glide = smooth(Math.min(1, flight * 1.25));
      const lift = Math.min(60, flownFrom.distanceTo(eye) * 0.12) * Math.sin(Math.PI * t);
      eye.lerpVectors(flownFrom, eye, t);
      eye.y += lift;
      lookAt.lerpVectors(flownLook, lookAt, glide);
      if (t < 1) eye.y = Math.max(eye.y, terrain.obstacles.height(eye.x, eye.z, host.tide()) * (1 - t) + t * eye.y);
      up.lerpVectors(T.Object3D.DEFAULT_UP, up, t).normalize();
    }
    camera.up.copy(up);
    const zoom = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) / Math.tan(T.MathUtils.degToRad(fov / 2));
    state.zoom = flight < 1 ? T.MathUtils.lerp(1, zoom, smooth(flight)) : zoom;
  }

  return {
    root: cycle.root,
    state,
    // Development only. robot.mjs rides every mapped street, and place() helps
    // to inspect one spot from the console.
    grounds, streets, prepareFulford,
    place(pose: Pose, where: Town, over: boolean) { put(pose, where); cockpit = over; flight = 1; },
    get bike() { return bike; },
    // Resolves to false when a later start replaced this one during a download.
    async start(near: { x: number; z: number; angle: number }, reduced: boolean) {
      const trip = ++trips;
      const south = nearFulford(near);
      const landed = south && (await prepareFulford());
      if (trip !== trips) return false;
      if (landed) put(arrivals.fulford, 'fulford');
      else {
        const street = south ? undefined : nearestStreet(streets, near.x, near.z, Math.PI + near.angle, clear);
        put(street && street.distance < 45 ? street : home, 'ganges');
      }
      flownFrom.copy(camera.position);
      // A longer flight would cross the unmodelled middle of the island.
      if (flownFrom.distanceTo(pivot.set(bike.x, bike.y, bike.z)) > 2600) flownFrom.set(bike.x - 160, bike.y + 210, bike.z + 260);
      camera.getWorldDirection(flownLook).multiplyScalar(Math.max(10, flownFrom.distanceTo(pivot))).add(flownFrom);
      flight = reduced ? 1 : 0;
      clock = 0;
      lookedAt = -Infinity;
      active = true;
      tools.hidden = false;
      hint.textContent = 'WASD to ride · C view · Space wheelie';
      tip.textContent = 'Use the touch pad, WASD or arrow keys to ride. Hold Shift to go faster and Space for a wheelie. Press C to change the view, B for the bell and R to get back on the road. Drag to look around.';
      pad.ariaLabel = 'Riding pad. Push up to pedal, down to brake and sideways to steer; drag the scene to look around.';
      this.update(0, { forward: 0, right: 0 }, undefined, 0, undefined, reduced);
      return true;
    },
    stop() {
      active = wheelie = false;
      jump = undefined;
      shade.classList.remove('on');
      tools.hidden = true;
      cycle.root.visible = false;
      camera.up.set(0, 1, 0);
      [hint.textContent, tip.textContent, pad.ariaLabel] = walking;
    },
    look(dx: number, dy: number) {
      lookedAt = clock;
      yaw = wrap(yaw - dx * 0.0055);
      pitch = T.MathUtils.clamp(pitch + dy * 0.0046, cockpit ? -0.8 : -0.18, cockpit ? 0.9 : 1.1);
    },
    zoom(scale: number) {
      if (!(scale > 0)) return;
      if (cockpit) { if (scale > 1.03) setView(false); return; }
      distance *= scale;
      if (distance < 2.3) { distance = 2.6; setView(true); }
      distance = Math.min(12, distance);
    },
    update(dt: number, input: WalkInput, _height?: unknown, _tide?: number, _obstacles?: unknown, reduced = false) {
      clock += dt;
      if (flight < 1) flight = Math.min(1, flight + dt / FLIGHT);
      travel(dt);
      sprint = !!input.sprint;
      const held = jump && !jump.moved && jump.clock > FADE;
      const steering = jump ? { forward: jump.moved ? 0.6 : 0.3, right: 0 } : { ...input, wheelie };
      if (!held) pedal(bike, steering, ground, dt);
      if (input.turn) this.look(input.turn * 340 * dt, 0);
      cycle.update(bike, cockpit && flight >= 1, sprint, host.phase());
      aim(dt, reduced);
      Object.assign(state, {
        x: bike.x, y: bike.y, z: bike.z, heading: bike.heading,
        gaitPhase: bike.crank + bike.wheel, strideBlend: bike.wheelie + bike.lean + bike.steer,
        cameraYaw: chaseYaw + yaw, cameraPitch: pitch + flight,
        landmark: whereabouts(),
      });
      return state;
    },
  };
}
export type Ride = Awaited<ReturnType<typeof createRide>>;
