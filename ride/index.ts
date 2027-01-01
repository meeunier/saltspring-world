import './ride.css';
import * as T from 'three';
import { usage } from '../usage.ts';
import { finishes } from '../gpu/bindings.ts';
import type { harbourHeight } from '../water/harbour.ts';
import { east, nearFulford, south } from '../island/navigation.ts';
import type { Obstacles } from '../obstacles.ts';
import { streets as loadTown } from '../town.ts';
import { walkLandmark } from '../walk/bounds.ts';
import type { WalkInput } from '../walk/controller.ts';
import { ease, machines, parked, pedal, wrap, type Ground, type Vehicle } from './bike.ts';
import { createCycle } from './cycle.ts';
import { villageGround } from './fulford.ts';
import { deckHeight } from './decks.ts';
import { gangesGround, nearestStreet } from './ganges.ts';
import type { Machine } from './cycle.ts';
import { drawing, garage, icons, vehicles } from './garage.ts';
import { arrivals, crossing as passing, leaving, type Pose, type Town } from './journey.ts';
import type { LoadedRoad } from '../road/index.ts';
import { nearRoad, sites } from '../road/places.ts';
import { createKit } from './parts.ts';
import { findSea, createSurroundings } from './surroundings.ts';
import type { Cruiser } from './cruiser.ts';
import { createWalker, type Walker } from './foot.ts';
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
  // Fulford-Ganges Road between the villages, where the browser can draw it.
  road: () => Promise<LoadedRoad | undefined>;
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
  root.userData.ignorePick = root.userData.mover = true;
  root.visible = false;
  host.scene.add(root);
  const kit = createKit(), rider = createRider(kit);
  const around = createSurroundings(root, kit, camera);
  // The others are downloaded and built when someone picks them.
  const makers: Record<Vehicle, () => Promise<Machine>> = {
    foot: async () => walker = createWalker(kit, rider),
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
  let walker: Walker | undefined, cruiser: Cruiser | undefined, water: Water | undefined;
  // The hull floats on the same waves that the harbour draws. The plain water
  // of phones and older graphics chips moves only four centimetres, so she sits level.
  const sea = findSea(host.scene);
  const uniforms = (sea?.material as T.ShaderMaterial | undefined)?.uniforms;
  const surface: typeof harbourHeight = sea?.userData.waves ?? (() => 0);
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
  // Loading the road replaces the ground at the edge of the village.
  const land: Height = (x, z) => terrain.meshHeight(x, z);
  const grounds: { ganges: Ground; fulford?: Ground; road?: Ground } = {
    ganges: gangesGround(streets, roads, { data, size: canvas.width }, land, host.tide, terrain.obstacles),
  };
  let town: Town = 'ganges';
  let ground = grounds.ganges;
  // Where Walk starts too.
  const home: Pose = { x: 48, z: 453.6, heading: 1.42 };
  let bike = parked(home.x, home.z, home.heading, ground);

  // The vehicles and the riding actions join the map's own panel.
  const more = document.querySelector<HTMLElement>('#more')!;
  const picker = document.createElement('div');
  picker.id = 'ride-garage';
  picker.setAttribute('role', 'group');
  picker.ariaLabel = 'Travel by';
  picker.innerHTML = vehicles.map((kind) => `<button type="button" data-vehicle="${kind}" aria-label="${garage[kind].name}">${drawing(garage[kind].icon)}<span>${garage[kind].short}</span></button>`).join('');
  more.prepend(picker);
  const actions = more.querySelector('.actions')!;
  actions.insertAdjacentHTML('afterbegin', '<button type="button" data-ride="view" title="Change view (C)"></button><button type="button" data-ride="wheelie"></button><button type="button" data-ride="bell"></button>');
  const shade = document.createElement('div');
  shade.id = 'ride-shade';
  shade.setAttribute('role', 'status');
  host.layer.append(shade);

  let active = false, cockpit = true, wheelie = false;
  try { cockpit = localStorage.getItem(viewKey) !== 'chase'; } catch { /* Storage is optional. */ }
  let sprint = false, still = false;
  let yaw = 0, pitch = 0, lookedAt = -Infinity, clock = 0;
  let distance = 4.6, chaseYaw = 0;
  let flight = 1;
  const flownFrom = new T.Vector3(), flownLook = new T.Vector3();
  let jump: { to: 'ganges' | 'fulford'; clock: number; moved: boolean; ready: boolean } | undefined;
  let loading: Promise<boolean> | undefined;
  let scouted = false, between: LoadedRoad | undefined;
  let trips = 0, askAgain = 0;

  function prepareFulford() {
    return loading ??= host.fulford().then(async (village) => {
      if (village) grounds.fulford = await villageGround(village, terrain.obstacles, host.tide);
      else loading = undefined;
      return !!village;
    });
  }

  let paving: Promise<boolean> | undefined;
  function prepareRoad() {
    return paving ??= host.road().then((found) => {
      if (!found) { paving = undefined; return false; }
      const { roads } = found.land.header;
      // Asphalt reaches the modelled avenue a little way inside the village.
      grounds.road = gangesGround(found.streets, roads, undefined, land, host.tide, terrain.obstacles, 12000);
      between = found;
      return true;
    });
  }

  const eye = new T.Vector3(), lookAt = new T.Vector3(), pivot = new T.Vector3(), wanted = new T.Vector3();
  const up = new T.Vector3();
  const scene = document.querySelector('canvas')!;
  const state = {
    x: bike.x, y: bike.y, z: bike.z, heading: bike.heading,
    gaitPhase: 0, strideBlend: 0, landmark: '', cameraYaw: 0, cameraPitch: 0, cameraDistance: 2, zoom: 1,
    eye, lookAt,
  };

  function put(pose: Pose, where: Town) {
    town = where;
    ground = vehicle === 'cruiser' ? afloat : grounds[where]!;
    if (vehicle === 'cruiser') cruiser?.moored();
    walker?.reset();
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
    usage('R', 0);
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
    usage('R', 1, over ? 1 : 0);
    // On foot, keep looking the same way.
    chaseYaw = vehicle === 'foot' ? wrap(chaseYaw + yaw) : bike.heading;
    yaw = pitch = 0;
    try { localStorage.setItem(viewKey, over ? 'cockpit' : 'chase'); } catch { /* Keep the session choice. */ }
    describe();
  }
  const button = (action: string) => actions.querySelector<HTMLElement>(`[data-ride=${action}]`)!;
  function describe() {
    const { icon, lift, sound, hint: short, touch, tip: long } = garage[vehicle];
    // The same drawing, up on its back wheel.
    if (lift) button('wheelie').innerHTML = `${drawing(icon, 'translate(1 2) rotate(-28 5 18) scale(.94)')}<span>${lift}</span>`;
    button('wheelie').hidden = !lift;
    button('bell').hidden = !sound;
    if (sound) { button('bell').innerHTML = `${drawing(icons[sound])}<span>${sound}</span>`; button('bell').title = `${sound} (${lift ? 'B' : 'Space'})`; }
    button('view').innerHTML = `${drawing(icons.view)}<span>View</span>`;
    button('view').ariaLabel = `View ${cockpit ? 'from behind' : vehicle === 'cruiser' ? 'from the helm' : vehicle === 'foot' ? 'as the walker' : 'as the rider'}`;
    for (const choice of picker.querySelectorAll<HTMLElement>('[data-vehicle]')) choice.ariaPressed = String(choice.dataset.vehicle === vehicle);
    if (!active) return;
    hint.textContent = matchMedia('(pointer: coarse)').matches ? touch : short;
    tip.textContent = long;
    pad.ariaLabel = vehicle === 'foot' ? walking[2] : 'Riding pad. Push up to go, down to brake and sideways to steer; drag the scene to look around.';
  }
  function mount(kind: Vehicle, next: Machine) {
    vehicle = kind;
    machine = next;
    root.clear();
    root.add(machine.root, around.probe);
    machine.saddle.add(rider.figure);
    rider.show(true);
    rider.helmet.visible = kind === 'bonneville';
    // Someone stepping back in first person can be faster than a bike in reverse.
    bike.speed = Math.max(-1.5, Math.min(bike.speed, machines[kind].top));
    walker?.reset();
    bike.wheelie = bike.crank = 0;
    distance = garage[kind].distance;
    describe();
  }
  // Only the latest pick counts when a slow download finishes late.
  const after = (kind: Vehicle) => vehicles[(vehicles.indexOf(kind) + 1) % vehicles.length];
  async function pick(kind: Vehicle, show = true, src?: 6 | 7) {
    const mine = ++wish;
    chosen = kind;
    if (kind === vehicle) { uncover(); return; }
    try {
      const next = await build(kind);
      if (mine !== wish) return;
      // Going aboard or ashore is a move across town, behind a dark screen.
      const swap = active && (kind === 'cruiser') !== (vehicle === 'cruiser');
      if (swap) {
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
      const area = kind === 'cruiser' ? 'harbour' : town;
      if (src) usage('R', 4, kind, area, src);
      if (swap) usage('R', 5, area, 2);
      try { localStorage.setItem(vehicleKey, kind); } catch { /* Keep the session choice. */ }
      // Step back to see the new machine.
      if (show && active) { cockpit = false; chaseYaw = bike.heading; yaw = pitch = 0; }
    } catch (error) {
      usage('e', 5);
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
    more.hidePopover();
    void pick(kind, true, 6);
  });
  // Level street with room to set off, not a doorstep or a parked car.
  function clear({ x, z, heading }: Pose, on = grounds.ganges) {
    const { height, move } = on;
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
    usage('R', 3);
    if (vehicle === 'cruiser') { put(berth, 'ganges'); return; }
    if (town === 'road') { put(lane(bike.x, bike.z, bike.heading), town); return; }
    const street = town === 'ganges' && nearestStreet(streets, bike.x, bike.z, bike.heading, (p) => clear(p));
    put(street || arrivals[town as 'ganges' | 'fulford'], town);
  }
  // The right-hand lane of the road between the villages.
  function lane(x: number, z: number, toward: number): Pose {
    const { line } = between!, { s } = line.nearest(x, z), way = Math.cos(line.pose(s).heading - toward) < 0 ? -1 : 1;
    for (const along of [0, 4, -4, 8, -8, 14, -14, 22]) {
      const p = line.pose(s + along, way * 2.1), pose = { x: p.x, z: p.z, heading: p.heading + (way < 0 ? Math.PI : 0) };
      if (clear(pose, grounds.road)) return pose;
    }
    return line.pose(s);
  }
  let lowering: ReturnType<typeof setTimeout> | undefined;
  function raise(ms: number) { wheelie = true; clearTimeout(lowering); lowering = setTimeout(() => { wheelie = false; }, ms); }
  actions.addEventListener('click', (event) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-ride]')?.dataset.ride;
    if (action === 'bell') bell();
    if (action === 'view') setView(!cockpit);
    // A tap in the panel lifts the wheel for a moment. Space holds it up.
    if (action === 'wheelie') { usage('R', 2); raise(1800); }
    if (action === 'view' || action === 'wheelie') more.hidePopover();
  });
  // Double-tap the scene to do what Space does, and hold to keep it up. A
  // mouse keeps double-click for zoom. The limits match gestures.ts.
  let tapped: PointerEvent | undefined, held: PointerEvent | undefined;
  scene.addEventListener('pointerdown', (event) => {
    if (!active || event.button || held || event.pointerType === 'mouse') return;
    // With nothing to lift or sound, a double-tap is the map's zoom.
    if (!garage[vehicle].lift && !garage[vehicle].sound) return;
    const twice = tapped && event.timeStamp - tapped.timeStamp < 320 && Math.hypot(event.clientX - tapped.clientX, event.clientY - tapped.clientY) < 28;
    tapped = twice ? undefined : event;
    if (twice) { held = event; lift(); }
  });
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (event) => {
    // Time the gap from the end of the first tap. A drag or a long press is no tap.
    if (event.pointerId === tapped?.pointerId)
      tapped = type === 'pointerup' && event.timeStamp - tapped.timeStamp < 320 && Math.hypot(event.clientX - tapped.clientX, event.clientY - tapped.clientY) < 10 ? event : undefined;
    if (event.pointerId !== held?.pointerId) return;
    // A quick tap still gets the wheel off the ground.
    if (wheelie) raise(Math.max(0, 900 - (event.timeStamp - held.timeStamp)));
    held = undefined;
  });
  function letGo() { clearTimeout(lowering); wheelie = false; tapped = held = undefined; }
  more.addEventListener('toggle', (event) => { if (event.newState === 'open') letGo(); });
  function lift() { clearTimeout(lowering); if (garage[vehicle].lift) { if (!wheelie) usage('R', 2); wheelie = true; } else if (garage[vehicle].sound) bell(); }
  const busy = (e: KeyboardEvent) => !active || e.metaKey || e.ctrlKey || e.altKey ||
    !!document.querySelector('dialog[open], :popover-open') ||
    (e.target instanceof Element && !!e.target.closest('input, textarea, select, button, a, [role=radio]'));
  window.addEventListener('keydown', (e) => {
    if (busy(e)) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) lift(); }
    else if (e.repeat) return;
    else if (e.code === 'KeyC') setView(!cockpit);
    else if (e.code === 'KeyB') { if (garage[vehicle].sound) bell(); }
    else if (e.code === 'KeyV') void pick(after(chosen), true, 7);
    else if (e.code === 'KeyR') rescue();
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') wheelie = false; });
  window.addEventListener('blur', letGo);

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
    if (town === 'road') return along(bike.x, bike.z);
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

  // On the road: a landmark close by, or else the nearest side road.
  function along(x: number, z: number) {
    for (const { name, at } of Object.values(sites)) if (Math.hypot(at[0] - x, at[1] - z) < 60) return name;
    let name = 'Fulford–Ganges Road', nearest = 90;
    for (const road of between!.land.header.roads.slice(1)) {
      if (!road.name) continue;
      for (const [u, v] of [road.path[0], road.path.at(-1)!]) {
        const d = Math.hypot(u - x, v - z);
        if (d < nearest) { nearest = d; name = road.name; }
      }
    }
    return name;
  }

  // The jump keeps its own clock, so the bike rolls while the screen darkens.
  function travel(dt: number) {
    if (vehicle === 'cruiser' || crossing) return;
    // Fetch the road, or the far village without one, on the way out of town.
    const leavingTown = town === 'ganges' ? bike.z > 480 && bike.x < 60 : town === 'fulford' && bike.x - east < -20;
    if (leavingTown && !scouted) void prepareRoad().then((found) => { if (!found && town === 'ganges') void prepareFulford(); });
    scouted = leavingTown;
    if (town === 'road' && !grounds.fulford && nearRoad(bike.x, bike.z) && Math.hypot(bike.x - east, bike.z - south) < 2600 && performance.now() > askAgain) {
      askAgain = performance.now() + 30_000;
      void prepareFulford();
    }
    if (between && !jump) {
      const next = passing(town, bike);
      // The village meets the road at the same height, so nothing shows.
      if (next !== town && grounds[next]) { town = next; ground = grounds[next]!; walker?.reset(bike.speed, bike.heading); usage('R', 5, next, 0); }
      return;
    }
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
      usage('R', 5, jump.to, 1);
      bike.speed = Math.min(6, machines[vehicle].top);
      walker?.reset(bike.speed, bike.heading);
      jump.moved = true;
      jump.clock = 0;
    } else if (jump.moved && jump.clock > 0.5) {
      lighten();
      jump = undefined;
    }
  }

  function aim(dt: number, reduced: boolean) {
    const riding = Math.abs(bike.speed) > 0.6, afoot = vehicle === 'foot';
    // On foot the view leads and the walker follows. On wheels, look around freely, then settle back on the road ahead.
    if (!afoot && riding && clock - lookedAt > 1.6) {
      yaw = ease(yaw, 0, 2.4, dt);
      pitch = ease(pitch, 0, 2.4, dt);
    }
    if (!afoot) chaseYaw = wrap(chaseYaw + wrap(bike.heading - chaseYaw) * (reduced ? 1 : 1 - Math.exp(-3.6 * dt)));
    const fov = cockpit ? (camera.aspect < 1 ? 78 : 62) * garage[vehicle].wide : (camera.aspect < 1 ? 62 : 50);
    if (cockpit) {
      machine.place(garage[vehicle].eye, eye);
      const facing = (afoot ? chaseYaw : bike.heading) + yaw - (reduced ? 0 : bike.steer * 0.25);
      const down = garage[vehicle].down - pitch + (reduced ? 0 : bike.wheelie * 0.55 + bike.pitch * 0.6);
      lookAt.set(Math.sin(facing) * Math.cos(down), Math.sin(down), Math.cos(facing) * Math.cos(down)).multiplyScalar(8).add(eye);
      const roll = reduced ? 0 : bike.lean * 0.45;
      up.set(-Math.cos(bike.heading) * Math.sin(roll), Math.cos(roll), Math.sin(bike.heading) * Math.sin(roll));
      state.cameraDistance = 1.6;
    } else {
      const facing = chaseYaw + yaw, down = 0.2 + pitch;
      pivot.set(bike.x, bike.y + (vehicle === 'cruiser' ? 2.4 : afoot ? 1.35 : 1.15), bike.z);
      wanted.set(-Math.sin(facing) * Math.cos(down), Math.sin(down), -Math.cos(facing) * Math.cos(down)).multiplyScalar(distance).add(pivot);
      const clear = town !== 'fulford' ? terrain.obstacles.cameraClip(pivot, wanted, host.tide(), 0.6) : distance;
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
    grounds, streets, prepareFulford, prepareRoad,
    place(pose: Pose, where: Town, over: boolean) { put(pose, where); cockpit = over; flight = 1; },
    get bike() { return bike; },
    // A double-tap being held is not a press on the map.
    get holding() { return !!held; },
    pick,
    // Resolves to false when a later start replaced this one during a download.
    async start(near: { x: number; z: number; angle: number }, reduced: boolean) {
      const trip = ++trips;
      still = reduced;
      document.querySelector<HTMLElement>(':popover-open')?.hidePopover();
      around.reset();
      const middle = nearRoad(near.x, near.z, 700) && (await prepareRoad());
      const southern = !middle && nearFulford(near);
      const landed = southern && (await prepareFulford());
      if (trip !== trips) return false;
      if (middle) put(lane(near.x, near.z, Math.PI + near.angle), 'road');
      else if (landed) put(arrivals.fulford, 'fulford');
      else {
        const street = southern ? undefined : nearestStreet(streets, near.x, near.z, Math.PI + near.angle, (p) => clear(p));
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
      document.body.classList.add('riding');
      usage('R', 4, vehicle, vehicle === 'cruiser' ? 'harbour' : town, 0);
      describe();
      this.update(0, { forward: 0, right: 0 }, undefined, 0, undefined, reduced);
      return true;
    },
    stop() {
      active = false;
      letGo();
      // Forget a vehicle that is still downloading.
      wish++;
      chosen = vehicle;
      jump = undefined;
      crossing = 0;
      lighten();
      document.body.classList.remove('riding');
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
      if (!(scale > 0) || held) return;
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
      const steering = jump ? { forward: jump.moved ? 0.6 : 0.3, right: 0 } : crossing ? { forward: 0, right: 0 } : { ...input, wheelie };
      if (vehicle === 'cruiser') {
        const time = uniforms?.seconds.value ?? clock;
        cruiser!.sail(bike, steering, water!, (x, z) => reduced ? 0 : surface(x, z, time), host.phase(), dt, reduced);
      } else if (held) { /* Wait in the dark for the far village. */ }
      else if (vehicle === 'foot') walker!.walk(bike, steering, chaseYaw + yaw, cockpit, ground, dt, reduced);
      else pedal(bike, steering, ground, dt, machines[vehicle]);
      if (input.turn) this.look(input.turn * 340 * dt, 0);
      machine.update(bike, cockpit && flight >= 1, sprint, host.phase());
      rider.blow(bike.speed, reduced ? 0 : clock, bike.lean, dt);
      kit.dusk(host.phase());
      around.update(bike.x, bike.y + (vehicle === 'cruiser' ? 3 : 1), bike.z, bike.speed, host.phase(), clock);
      aim(dt, reduced);
      Object.assign(state, {
        x: bike.x, y: bike.y, z: bike.z, heading: bike.heading,
        // A new vehicle, or a walker who steps out of view, redraws the shadow even when standing still.
        gaitPhase: bike.crank + bike.wheel + vehicles.indexOf(vehicle) * 100 + (rider.figure.visible ? 0 : 50), strideBlend: bike.wheelie + bike.lean + bike.steer + (vehicle === 'foot' ? walker!.gait.blend : 0),
        cameraYaw: chaseYaw + yaw, cameraPitch: pitch + flight,
        landmark: whereabouts(),
      });
      return state;
    },
  };
}
export type Ride = Awaited<ReturnType<typeof createRide>>;
