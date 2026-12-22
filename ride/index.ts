import './ride.css';
import * as T from 'three';
import { finishes } from '../gpu/bindings.ts';
import { harbourHeight } from '../water/harbour.ts';
import { nearFulford } from '../island/navigation.ts';
import type { Obstacles } from '../obstacles.ts';
import { streets as loadTown } from '../town.ts';
import { walkLandmark } from '../walk/bounds.ts';
import type { WalkInput } from '../walk/controller.ts';
import { ease, machines, parked, pedal, wrap, type Ground, type Vehicle } from './bike.ts';
import { createCycle } from './cycle.ts';
import { fulfordGround } from './fulford.ts';
import { deckHeight } from './decks.ts';
import { gangesGround, nearestStreet } from './ganges.ts';
import type { Machine } from './cycle.ts';
import { drawing, garage, icons, vehicles } from './garage.ts';
import { arrivals, leaving, type Pose, type Town } from './journey.ts';
import { createKit } from './parts.ts';
import { findSea, createSurroundings } from './surroundings.ts';
import type { Cruiser } from './cruiser.ts';
import { berth, harbourWater, type Water } from './harbour.ts';
import { createRider } from './rider.ts';

type Height = (x: number, z: number) => number;
type Host = {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  layer: HTMLElement;
  terrain: { surface: T.Material; meshHeight: Height; obstacles: Obstacles };
  places: { name: string; x: number; z: number }[];
  phase: () => number;
  tide: () => number;
  // Resolves to undefined when the village cannot be downloaded.
  fulford: () => Promise<T.Object3D | undefined>;
};

const FLIGHT = 2.6;
const FADE = 0.45;
const viewKey = 'saltspring.rideView', vehicleKey = 'saltspring.rideVehicle';
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export async function createRide(host: Host) {
  const { roads } = await loadTown();
  const { terrain, camera } = host;
  const root = new T.Group();
  root.name = 'ride';
  root.userData.ignorePick = true;
  root.visible = false;
  host.scene.add(root);
  const kit = createKit(), rider = createRider(kit);
  const around = createSurroundings(root, kit, camera);
  // The others are downloaded and built when someone picks them.
  const makers: Record<Vehicle, () => Promise<Machine>> = {
    skateboard: async () => (await import('./skateboard.ts')).createSkateboard(kit, rider),
    bicycle: async () => createCycle(kit, rider),
    bonneville: async () => (await import('./bonneville.ts')).createBonneville(kit, rider),
    async cruiser() {
      const made = await (await import('./cruiser.ts')).createCruiser(kit, rider);
      let other: T.Object3D | undefined;
      water ??= harbourWater((x, z) => Math.max(terrain.meshHeight(x, z), deckHeight(x, z)), host.tide, () => {
        other ??= host.scene.getObjectByName('Grand Banks passage');
        return other && { x: other.position.x, z: other.position.z, yaw: other.rotation.y };
      });
      return cruiser = made;
    },
  };
  let cruiser: Cruiser | undefined, water: Water | undefined;
  // The hull floats on the same waves that the harbour draws. The plain water
  // of older graphics chips moves only four centimetres, so she sits level.
  const uniforms = (findSea(host.scene)?.material as T.ShaderMaterial | undefined)?.uniforms;
  const surface = uniforms?.windMap ? harbourHeight : () => 0;
  const afloat: Ground = { height: host.tide, surface: () => 'paved', move: (_x, _z, x, z) => ({ x, z, blocked: false }) };
  // Where the rider left the road for the boat.
  let ashore: { pose: Pose; town: Town } | undefined;
  const built: Partial<Record<Vehicle, Promise<Machine>>> = {};
  const build = (kind: Vehicle) => built[kind] ??= makers[kind]().catch((error) => { delete built[kind]; throw error; });
  let vehicle: Vehicle = 'bicycle', machine = await build(vehicle), wish = 0;
  // The latest pick, which may still be downloading.
  let chosen: Vehicle = vehicle;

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
  // Where Walk starts too.
  const home: Pose = { x: 48, z: 453.6, heading: 1.42 };
  let bike = parked(home.x, home.z, home.heading, ground);

  const tools = document.createElement('div');
  tools.id = 'ride-tools';
  tools.hidden = true;
  tools.innerHTML = '<button type="button" data-ride="vehicle" popovertarget="ride-garage" title="Vehicles, view and light"></button><button type="button" data-ride="wheelie"></button>';
  const picker = document.createElement('div');
  picker.id = 'ride-garage';
  picker.popover = 'auto';
  picker.setAttribute('role', 'group');
  picker.ariaLabel = 'Vehicle, view and light';
  picker.innerHTML = `<div>${vehicles.map((kind) => `<button type="button" data-vehicle="${kind}" aria-label="${garage[kind].name}">${drawing(garage[kind].icon)}<span>${garage[kind].short}</span></button>`).join('')}</div>
    <div><button type="button" data-ride="view" title="Change view (C)">${drawing(icons.view)}<span></span></button><button type="button" data-ride="light" title="Change the time of day"></button><button type="button" data-ride="bell"></button></div>`;
  const shade = document.createElement('div');
  shade.id = 'ride-shade';
  shade.setAttribute('role', 'status');
  host.layer.append(tools, picker, shade);

  let active = false, cockpit = true, wheelie = false;
  try { cockpit = localStorage.getItem(viewKey) !== 'chase'; } catch { /* Storage is optional. */ }
  let sprint = false, still = false;
  let yaw = 0, pitch = 0, lookedAt = -Infinity, clock = 0;
  let distance = 4.6, chaseYaw = 0;
  let flight = 1;
  const flownFrom = new T.Vector3(), flownLook = new T.Vector3();
  let jump: { to: Town; clock: number; moved: boolean; ready: boolean } | undefined;
  let loading: Promise<boolean> | undefined;
  let scouted = false;
  let trips = 0, ridden = 0;

  function prepareFulford() {
    return loading ??= host.fulford().then(async (village) => {
      if (village) grounds.fulford = await fulfordGround(village, host.tide);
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
    ground = vehicle === 'cruiser' ? afloat : grounds[where]!;
    if (vehicle === 'cruiser') cruiser?.moored();
    bike = parked(pose.x, pose.z, pose.heading, ground, machines[vehicle]);
    chaseYaw = pose.heading;
    yaw = pitch = 0;
  }

  // Screen readers should not find an old destination.
  function lighten() {
    shade.classList.remove('on');
    setTimeout(() => { if (!shade.classList.contains('on')) shade.textContent = ''; }, FADE * 1000);
  }
  let audio: AudioContext | undefined;
  function bell() {
    try {
      audio ??= new AudioContext();
      const now = audio.currentTime;
      const { sound, deep } = garage[vehicle], horn = sound === 'Horn', length = deep ? 1.5 : horn ? 0.35 : 0.9;
      for (const start of horn ? [0] : [0, 0.13])
        for (const [frequency, level] of deep ? [[147, 0.05], [185, 0.04], [220, 0.03]] : horn ? [[392, 0.035], [494, 0.03]] : [[2210, 0.1], [3475, 0.05], [5120, 0.02]]) {
          const tone = audio.createOscillator(), gain = audio.createGain();
          if (horn) tone.type = 'sawtooth';
          tone.frequency.value = frequency;
          gain.gain.setValueAtTime(level, now + start);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + start + length);
          tone.connect(gain).connect(audio.destination);
          tone.start(now + start);
          tone.stop(now + start + length + 0.1);
        }
    } catch { /* The ride works without sound. */ }
  }
  function setView(over: boolean) {
    cockpit = over;
    chaseYaw = bike.heading;
    yaw = pitch = 0;
    try { localStorage.setItem(viewKey, over ? 'cockpit' : 'chase'); } catch { /* Keep the session choice. */ }
    describe();
  }
  const button = (action: string) => (tools.querySelector<HTMLElement>(`[data-ride=${action}]`) ?? picker.querySelector<HTMLElement>(`[data-ride=${action}]`))!;
  const skies = [...document.querySelectorAll<HTMLElement>('.sky ui-segmented-control-item')];
  const sky = () => Math.max(0, skies.findIndex((item) => item.hasAttribute('data-checked')));
  function describe() {
    const { name, icon, lift, sound, hint: short, tip: long } = garage[vehicle];
    button('vehicle').innerHTML = drawing(icon);
    button('vehicle').ariaLabel = `Vehicle: ${name}`;
    // The same drawing, up on its back wheel.
    button('wheelie').innerHTML = lift ? `${drawing(icon, 'translate(1 2) rotate(-28 5 18) scale(.94)')}<span>${lift}</span>` : `${drawing(icons.Horn)}<span>Horn</span>`;
    button('wheelie').title = lift ? 'Hold (Space)' : 'Horn (Space)';
    // The boat's horn is the big button.
    button('bell').hidden = !sound || !lift;
    if (sound) { button('bell').innerHTML = `${drawing(icons[sound])}<span>${sound}</span>`; button('bell').title = `${sound} (B)`; }
    button('view').querySelector('span')!.textContent = cockpit ? 'From behind' : vehicle === 'cruiser' ? 'Take the helm' : 'Rider’s view';
    const light = (['Day', 'Sunset', 'Night'] as const)[sky()];
    button('light').innerHTML = `${drawing(icons[light])}<span>${light}</span>`;
    button('light').ariaLabel = `Time of day: ${light}`;
    for (const choice of picker.querySelectorAll<HTMLElement>('[data-vehicle]')) choice.ariaPressed = String(choice.dataset.vehicle === vehicle);
    if (!active) return;
    hint.textContent = short;
    tip.textContent = long;
  }
  function mount(kind: Vehicle, next: Machine) {
    vehicle = kind;
    machine = next;
    root.clear();
    root.add(machine.root, around.probe);
    machine.saddle.add(rider.figure);
    rider.show(true);
    rider.helmet.visible = kind === 'bonneville';
    bike.speed = Math.min(bike.speed, machines[kind].top);
    bike.wheelie = bike.crank = 0;
    distance = garage[kind].distance;
    describe();
  }
  // Only the latest pick counts when a slow download finishes late.
  const after = (kind: Vehicle) => vehicles[(vehicles.indexOf(kind) + 1) % vehicles.length];
  async function pick(kind: Vehicle, show = true) {
    const mine = ++wish;
    chosen = kind;
    if (kind === vehicle) { uncover(); return; }
    try {
      const next = await build(kind);
      if (mine !== wish) return;
      // Going aboard or ashore is a move across town, behind a dark screen.
      if (active && (kind === 'cruiser') !== (vehicle === 'cruiser')) {
        jump = undefined;
        crossing = mine;
        shade.textContent = kind === 'cruiser' ? 'To the dinghy dock' : 'Back ashore';
        shade.classList.add('on');
        await new Promise((done) => setTimeout(done, still ? 0 : FADE * 1000 + 60));
        if (mine !== wish) { if (crossing === mine) uncover(); return; }
        const from = { pose: { x: bike.x, z: bike.z, heading: bike.heading }, town };
        mount(kind, next);
        if (kind === 'cruiser') { ashore = from; put(berth, 'ganges'); }
        else put(ashore?.pose ?? home, ashore?.town ?? 'ganges');
        setTimeout(() => { if (crossing === mine) uncover(); }, still ? 100 : 350);
      } else { mount(kind, next); uncover(); }
      try { localStorage.setItem(vehicleKey, kind); } catch { /* Keep the session choice. */ }
      // Step back to see the new machine.
      if (show && active) { cockpit = false; chaseYaw = bike.heading; yaw = pitch = 0; }
    } catch (error) {
      console.error('Vehicle unavailable', error);
      // V moves past the failed one, and past the one in use.
      if (mine === wish && after(kind) === vehicle) chosen = vehicle;
    }
  }
  // The pick that darkened the screen, if any.
  let crossing = 0;
  function uncover() {
    crossing = 0;
    if (!jump) lighten();
  }
  picker.addEventListener('click', (event) => {
    const kind = (event.target as HTMLElement).closest<HTMLElement>('[data-vehicle]')?.dataset.vehicle as Vehicle | undefined;
    if (!kind) return;
    picker.hidePopover();
    void pick(kind);
  });
  // Hands are off the controls while the tray is open.
  let choosing = false, tapped = false;
  // Focus goes back to the vehicle button before `toggle` fires.
  picker.addEventListener('beforetoggle', (event) => { if (event.newState === 'closed') tools.inert = false; });
  picker.addEventListener('toggle', (event) => {
    choosing = event.newState === 'open';
    tools.inert = choosing;
    if (choosing) { describe(); wheelie = false; picker.querySelector<HTMLElement>('[aria-pressed=true]')!.focus({ preventScroll: true }); }
    else if (tapped) button('vehicle').blur();
  });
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
    if (jump || crossing) return;
    if (vehicle === 'cruiser') { put(berth, 'ganges'); return; }
    const street = town === 'ganges' && nearestStreet(streets, bike.x, bike.z, bike.heading, clear);
    put(street || arrivals[town], town);
  }
  const click = (event: MouseEvent) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-ride]')?.dataset.ride;
    // The tray needs its button focused until it has opened.
    if (action === 'vehicle') { tapped = event.detail > 0; return; }
    if (action === 'view') { setView(!cockpit); picker.hidePopover(); }
    if (action === 'light') { skies[(sky() + 1) % skies.length]?.click(); requestAnimationFrame(describe); return; }
    // A finger sounds the horn as it lands. A key press only clicks.
    if (action === 'bell' || (action === 'wheelie' && !garage[vehicle].lift && !event.detail)) bell();
    // Give the keys back to the bike after a click. Keyboard users keep focus.
    if (event.detail > 0) (document.activeElement as HTMLElement | null)?.blur();
  };
  tools.addEventListener('click', click);
  picker.addEventListener('click', click);
  const hold = tools.querySelector<HTMLElement>('[data-ride=wheelie]')!;
  hold.onpointerdown = (e) => { hold.setPointerCapture(e.pointerId); lift(); };
  hold.onpointerup = hold.onpointercancel = hold.onlostpointercapture = () => { wheelie = false; };
  // The same hold for someone who has tabbed to the button.
  hold.onkeydown = (e) => { if (garage[vehicle].lift && /^(Space|Enter)$/.test(e.code)) wheelie = true; };
  hold.onkeyup = (e) => { if (/^(Space|Enter)$/.test(e.code)) wheelie = false; };
  hold.onblur = () => { wheelie = false; };
  function lift() { if (garage[vehicle].lift) wheelie = true; else bell(); }
  const busy = (e: KeyboardEvent) => !active || e.metaKey || e.ctrlKey || e.altKey ||
    !!document.querySelector('dialog[open], :popover-open, #help-button[data-open]') ||
    (e.target instanceof Element && !!e.target.closest('input, textarea, select, button, a, [role=radio]'));
  window.addEventListener('keydown', (e) => {
    if (busy(e)) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) lift(); }
    else if (e.repeat) return;
    else if (e.code === 'KeyC') setView(!cockpit);
    else if (e.code === 'KeyB') { if (garage[vehicle].sound) bell(); }
    else if (e.code === 'KeyV') void pick(after(chosen));
    else if (e.code === 'KeyR') rescue();
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') wheelie = false; });
  window.addEventListener('blur', () => { wheelie = false; });

  const hint = document.querySelector<HTMLElement>('.walk-hint')!;
  const tip = document.querySelector<HTMLElement>('.walk-tip')!;
  const pad = document.querySelector<HTMLElement>('#walk-pad')!;
  const walking = [hint.textContent, tip.textContent, pad.ariaLabel] as const;
  mount(vehicle, machine);
  try {
    const saved = localStorage.getItem(vehicleKey) as Vehicle;
    if (vehicles.includes(saved) && saved !== vehicle) await pick(saved, false);
  } catch { /* Storage is optional. */ }

  function whereabouts() {
    if (vehicle === 'cruiser' && Math.hypot(bike.x - berth.x, bike.z - berth.z) < 30) return 'Dinghy Dock';
    let name = vehicle === 'cruiser' ? 'Ganges Harbour' : town === 'fulford' ? 'Fulford Harbour' : 'Ganges', nearest = 55;
    for (const p of host.places) {
      // Camera stops are places to look from, not places to be.
      if (/aerial/i.test(p.name)) continue;
      const d = Math.hypot(p.x - bike.x, p.z - bike.z);
      if (d < nearest) { nearest = d; name = p.name; }
    }
    if (nearest < 55 || vehicle === 'cruiser') return name;
    if (town === 'ganges' && Math.hypot(bike.x - 40, bike.z - 485) < 130) return walkLandmark(bike.x, bike.z);
    return name;
  }

  // The jump keeps its own clock, so the bike rolls while the screen darkens.
  function travel(dt: number) {
    if (vehicle === 'cruiser' || crossing) return;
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
          lighten();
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
      lighten();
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
    const fov = cockpit ? (camera.aspect < 1 ? 78 : 62) * garage[vehicle].wide : (camera.aspect < 1 ? 62 : 50);
    if (cockpit) {
      machine.place(garage[vehicle].eye, eye);
      const facing = bike.heading + yaw - (reduced ? 0 : bike.steer * 0.25);
      const down = garage[vehicle].down - pitch + (reduced ? 0 : bike.wheelie * 0.55 + bike.pitch * 0.6);
      lookAt.set(Math.sin(facing) * Math.cos(down), Math.sin(down), Math.cos(facing) * Math.cos(down)).multiplyScalar(8).add(eye);
      const roll = reduced ? 0 : bike.lean * 0.45;
      up.set(-Math.cos(bike.heading) * Math.sin(roll), Math.cos(roll), Math.sin(bike.heading) * Math.sin(roll));
      state.cameraDistance = 1.6;
    } else {
      const facing = chaseYaw + yaw, down = 0.2 + pitch;
      pivot.set(bike.x, bike.y + (vehicle === 'cruiser' ? 2.4 : 1.15), bike.z);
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
    root,
    state,
    // Development only. robot.mjs rides every mapped street, and place() helps
    // to inspect one spot from the console.
    grounds, streets, prepareFulford,
    place(pose: Pose, where: Town, over: boolean) { put(pose, where); cockpit = over; flight = 1; },
    get bike() { return bike; },
    pick,
    // Resolves to false when a later start replaced this one during a download.
    async start(near: { x: number; z: number; angle: number }, reduced: boolean) {
      const trip = ++trips;
      still = reduced;
      document.querySelector<HTMLElement>(':popover-open')?.hidePopover();
      around.reset();
      const south = nearFulford(near);
      const landed = south && (await prepareFulford());
      if (trip !== trips) return false;
      if (landed) put(arrivals.fulford, 'fulford');
      else {
        const street = south ? undefined : nearestStreet(streets, near.x, near.z, Math.PI + near.angle, clear);
        put(street && street.distance < 45 ? street : home, 'ganges');
      }
      if (vehicle === 'cruiser') {
        ashore = { pose: { x: bike.x, z: bike.z, heading: bike.heading }, town };
        put(berth, 'ganges');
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
      document.body.classList.add('riding');
      describe();
      pad.ariaLabel = 'Riding pad. Push up to go, down to brake and sideways to steer; drag the scene to look around.';
      this.update(0, { forward: 0, right: 0 }, undefined, 0, undefined, reduced);
      return true;
    },
    stop() {
      active = wheelie = false;
      // Forget a vehicle that is still downloading.
      wish++;
      chosen = vehicle;
      jump = undefined;
      crossing = 0;
      lighten();
      tools.hidden = true;
      document.body.classList.remove('riding');
      if (picker.matches(':popover-open')) picker.hidePopover();
      root.visible = false;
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
      const usual = garage[vehicle].distance;
      if (distance < usual / 2) { distance = usual * 0.56; setView(true); }
      distance = Math.min(usual * 2.6, distance);
    },
    update(dt: number, input: WalkInput, _height?: unknown, _tide?: number, _obstacles?: unknown, reduced = false) {
      clock += dt;
      still = reduced;
      if (flight < 1) flight = Math.min(1, flight + dt / FLIGHT);
      travel(dt);
      sprint = !!input.sprint;
      const held = jump && !jump.moved && jump.clock > FADE;
      if (Math.abs(bike.speed) > 3 && (ridden += dt) > 3) document.body.classList.add('ride-learned');
      const steering = jump ? { forward: jump.moved ? 0.6 : 0.3, right: 0 } : choosing || crossing ? { forward: 0, right: 0 } : { ...input, wheelie };
      if (vehicle === 'cruiser') {
        const time = uniforms?.seconds.value ?? clock;
        cruiser!.sail(bike, steering, water!, (x, z) => reduced ? 0 : surface(x, z, time), host.phase(), dt, reduced);
      } else if (!held) pedal(bike, steering, ground, dt, machines[vehicle]);
      if (input.turn && !choosing) this.look(input.turn * 340 * dt, 0);
      machine.update(bike, cockpit && flight >= 1, sprint, host.phase());
      rider.blow(bike.speed, reduced ? 0 : clock, bike.lean, dt);
      kit.dusk(host.phase());
      around.update(bike.x, bike.y + (vehicle === 'cruiser' ? 3 : 1), bike.z, bike.speed, host.phase(), clock);
      aim(dt, reduced);
      Object.assign(state, {
        x: bike.x, y: bike.y, z: bike.z, heading: bike.heading,
        // A new vehicle redraws the shadow even when it is standing still.
        gaitPhase: bike.crank + bike.wheel + vehicles.indexOf(vehicle) * 100, strideBlend: bike.wheelie + bike.lean + bike.steer,
        cameraYaw: chaseYaw + yaw, cameraPitch: pitch + flight,
        landmark: whereabouts(),
      });
      return state;
    },
  };
}
export type Ride = Awaited<ReturnType<typeof createRide>>;
