import * as T from 'three';
import { fleet } from '@boat-catalog/map-fleet';
import { loadModels } from '../boats/fleet.ts';
import type { Bike, Pedals } from './bike.ts';
import type { Machine } from './cycle.ts';
import type { Water } from './harbour.ts';
import { createHelm } from './helm.ts';
import { ball, tube, type Kit, type P } from './parts.ts';
import type { Rider } from './rider.ts';
import { createWake } from './wake.ts';

export type Waves = (x: number, z: number) => number;
export type Cruiser = Machine & {
  sail: (bike: Bike, input: Pedals, water: Water, waves: Waves, phase: number, dt: number, reduced: boolean) => void;
  moored: () => void;
};
// The flybridge wheel, just off the starboard bench.
const hub = new T.Vector3(-0.6915, 3.4225, 1.0225), aft = new T.Vector3(0, 0.42, -0.907).normalize();

// Straight grain with pores and a few darker planks, two metres long.
function grain(contrast: number) {
  const w = 256, h = 1024, canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const pen = canvas.getContext('2d')!;
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  pen.fillStyle = '#e9e4dc';
  pen.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const long = 60 + random() * 420, x = random() * w, y = random() * h, shade = random();
    pen.fillStyle = shade > 0.45 ? `rgba(74,46,26,${random() * 0.15 * contrast})` : `rgba(255,246,228,${random() * 0.17 * contrast})`;
    for (const top of [y, y - h]) pen.fillRect(x, top, 0.6 + random() * 1.8, long);
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function weave() {
  const n = 64, canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const pen = canvas.getContext('2d')!;
  for (let y = 0; y < n; y += 4) for (let x = 0; x < n; x += 4) {
    const light = 206 + (((x + y) / 4) % 2) * 34 + Math.random() * 14;
    pen.fillStyle = `rgb(${light},${light},${light})`;
    pen.fillRect(x, y, 4, 4);
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(9, 9);
  return map;
}

function ensign() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#f4f1ea';
  pen.fillRect(0, 0, 512, 256);
  pen.fillStyle = '#c8202c';
  pen.fillRect(0, 0, 128, 256);
  pen.fillRect(384, 0, 128, 256);
  pen.translate(256, 130);
  pen.scale(2.5, 2.5);
  pen.beginPath();
  pen.moveTo(0, -42);
  const leaf = [[8, -25], [17, -29], [12, -5], [26, -17], [27, -10], [42, -13], [38, 1], [43, 4], [22, 21], [25, 27], [2, 24], [2, 40]];
  for (const [x, y] of leaf) pen.lineTo(x, y);
  for (const [x, y] of leaf.reverse()) pen.lineTo(-x, y);
  pen.fill();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const shape = new T.PlaneGeometry(1.04, 0.52, 24, 6), p = shape.getAttribute('position') as T.BufferAttribute;
  const mesh = new T.Mesh(shape, new T.MeshLambertMaterial({ map, side: T.DoubleSide }));
  let clock = 0;
  // The luff is laced to the staff and the fly streams aft.
  function wave(dt: number, speed: number) {
    clock += dt * (4 + Math.abs(speed) * 0.9);
    const full = Math.min(1, 0.45 + Math.abs(speed) / 7);
    for (let i = 0; i < p.count; i++) {
      const along = (i % 25) / 24, down = Math.floor(i / 25) / 6;
      const swing = Math.sin(along * 7.5 - clock + down * 0.9) * 0.085 * along + Math.sin(along * 3.1 - clock * 0.6) * 0.07 * along;
      p.setXYZ(i, swing, -down * 0.52 - along * along * (1 - full) * 0.62, -along * (0.55 + 0.47 * full) + down * 0.16);
    }
    p.needsUpdate = true;
    shape.computeVertexNormals();
  }
  wave(0, 0);
  return { mesh, wave };
}

export async function createCruiser(kit: Kit, rider: Rider): Promise<Cruiser> {
  const { physical, assemble, group } = kit;
  const model = (await loadModels(fleet.banks.url)).get('banks');
  if (!model) throw Error('Missing boat: banks');
  const root = new T.Group(), hull = group(root), helm = createHelm(), wake = createWake();
  root.name = 'cruiser';
  root.add(wake.root);

  // Casting from the far faces keeps the low sun from striping the white decks.
  const thin: T.MeshPhysicalMaterialParameters = { side: T.DoubleSide, shadowSide: T.BackSide };
  const own: T.MeshPhysicalMaterialParameters = { vertexColors: true, ...thin };
  const teak = grain(1), varnish = grain(0.8), cloth = weave();
  const finish = {
    topsides: physical('#fbf8ee', 0, 0.3, { ...thin, clearcoat: 1, clearcoatRoughness: 0.03 }),
    canvas: physical('#15375c', 0, 0.86, { ...thin, bumpMap: cloth, bumpScale: 0.6, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new T.Color('#5b7ea4') }),
    gelcoat: physical('#ffffff', 0, 0.36, { ...own, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    // Scrubbed decks turn paler and greyer than oiled wood.
    teak: physical('#ffffff', 0, 0.74, { ...own, map: teak, bumpMap: teak, bumpScale: 0.5 }),
    varnish: physical('#ffffff', 0, 0.42, { ...own, map: varnish, clearcoat: 1, clearcoatRoughness: 0.05 }),
    steel: physical('#ffffff', 1, 0.17, own),
    glass: physical('#33454b', 0.55, 0.03, { ...thin, emissive: '#ffb765', emissiveIntensity: 0 }),
    // The low tinted windscreen around the flybridge.
    screen: physical('#18262b', 0, 0.03, { ...thin, transparent: true, opacity: 0.46, depthWrite: false }),
    vinyl: physical('#ffffff', 0, 0.55, { ...own, sheen: 0.3 }),
    dark: physical('#ffffff', 0, 0.5, own),
    brass: physical('#ffffff', 0.9, 0.24, own),
  };
  finish.teak.color.setRGB(0.92, 1.12, 1.42);
  finish.varnish.color.setRGB(1.35, 1.2, 1.1);
  finish.steel.color.setRGB(1.25, 1.22, 1.3);
  type Finish = keyof typeof finish;
  // The catalog bakes one linear colour per material.
  const byColour: [number, number, number, Finish][] = [
    [0.906, 0.878, 0.792, 'gelcoat'], [0.478, 0.243, 0.118, 'teak'], [0.259, 0.114, 0.051, 'varnish'], [0.078, 0.027, 0.016, 'dark'],
    [0.631, 0.667, 0.624, 'steel'], [0.553, 0.604, 0.584, 'steel'], [0.024, 0.055, 0.075, 'glass'], [0.02, 0.051, 0.071, 'glass'],
    [0.788, 0.651, 0.431, 'vinyl'], [0.729, 0.702, 0.62, 'vinyl'], [0.467, 0.333, 0.192, 'varnish'], [0.584, 0.306, 0.075, 'brass'], [0.482, 0.333, 0.169, 'brass'],
  ];
  const index = model.index!, at = model.getAttribute('position'), normal = model.getAttribute('normal');
  const colour = model.getAttribute('color'), kind = model.getAttribute('_finish');
  const sort = (i: number): Finish => {
    if (kind.getX(i) > 1.5) return 'canvas';
    if (kind.getX(i) > 0.5) return 'topsides';
    const name = byColour.find(([r, g, b]) => Math.abs(colour.getX(i) - r) + Math.abs(colour.getY(i) - g) + Math.abs(colour.getZ(i) - b) < 0.012)?.[3] ?? 'dark';
    return name === 'glass' && at.getY(i) > 2.75 && at.getZ(i) > 0.8 ? 'screen' : name;
  };
  // Grain runs fore and aft on decks and rails, and up the doors.
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i), up = Math.abs(normal.getY(i)), out = Math.abs(normal.getX(i));
    const [a, b] = up > 0.6 ? [x, z] : out > 0.6 ? [y, z] : [x, y];
    uv.set([a / 0.5, b / 2], i * 2);
  }
  const corner = new T.Vector3();
  const spins = (i: number) => {
    corner.fromBufferAttribute(at as T.BufferAttribute, i).sub(hub);
    const off = corner.dot(aft);
    return Math.abs(off) < 0.075 && corner.lengthSq() - off * off < 0.31 ** 2;
  };
  const still = new Map<Finish, number[]>(), turning = new Map<Finish, number[]>();
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)], name = sort(tri[0]);
    const list = tri.every(spins) && name !== 'gelcoat' && name !== 'dark' ? turning : still;
    if (!list.has(name)) list.set(name, []);
    list.get(name)!.push(...tri);
  }
  const uvs = new T.BufferAttribute(uv, 2);
  const build = (parent: T.Object3D, lists: Map<Finish, number[]>, shift?: T.Matrix4) => {
    for (const [name, list] of lists) {
      const shape = new T.BufferGeometry().setIndex(list);
      for (const [key, value] of Object.entries({ position: at, normal, color: colour, uv: uvs })) shape.setAttribute(key, value);
      const mesh = new T.Mesh(shift ? shape.toNonIndexed().applyMatrix4(shift) : shape, finish[name]);
      mesh.name = `cruiser ${name}`;
      mesh.castShadow = name !== 'screen';
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  };
  build(hull, still);
  // Turn the wheel about its own shaft: local Z points at the captain.
  const mount = group(hull, hub.toArray() as P);
  mount.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), aft);
  mount.updateMatrix();
  const wheel = group(mount);
  build(wheel, turning, mount.matrix.clone().invert());

  // Hands at ten to two, resting on the rim while it slides through them.
  const rim = 0.265, spread = 0.52;
  const hold = (s: 1 | -1): P => {
    const across = Math.sin(spread) * rim, up = Math.cos(spread) * rim;
    return [hub.x + s * across, hub.y + up * 0.907, hub.z + up * 0.42];
  };
  const bars = group(hull, [hub.x, 0, 0]), [, gripY, gripZ] = hold(1);
  const sleeves = rider.grips(bars, [Math.sin(spread) * rim, gripY, gripZ], 0.12, [0.3, gripY - 0.16, gripZ - 0.42]);
  for (const hand of bars.children) if (hand !== sleeves) hand.rotation.z = -Math.sign(hand.position.x) * spread;

  // Running lights: red to port, green to starboard, white aloft and astern.
  const lamps = ([['#ff2a1c', 1.62, 2.95, 2.35], ['#25ff7a', -1.62, 2.95, 2.35], ['#fff1d6', 0, 6.02, -1.62], ['#fff1d6', 0, 1.95, -6.55]] as [string, number, number, number][]).map(([color, x, y, z]) => {
    const lamp = new T.Mesh(ball([x, y, z], [0.045, 0.05, 0.045], 12), new T.MeshBasicMaterial({ color }));
    hull.add(lamp);
    return { lamp, color: new T.Color(color) };
  });
  // The ensign on its staff over the transom.
  const colours = ensign();
  colours.mesh.position.set(0, 2.8, -7.09);
  hull.add(colours.mesh);
  assemble(hull, [[kit.chrome, [tube([0, 1.2, -6.6], [0, 2.86, -7.1], 0.016, 0.012, 10), ball([0, 2.88, -7.106], [0.026, 0.026, 0.026], 10)]]]);

  let heave = 0;
  return {
    root,
    saddle: hull,
    moored() { helm.reset(); wake.clear(); },
    sail(bike, input, water, waves, phase, dt, reduced) {
      heave = helm.steer(bike, input, water, waves, dt);
      if (!reduced) colours.wave(dt, bike.speed);
      wake.update(bike, bike.y, waves, phase, dt);
    },
    update(bike, cockpit, _sprint, phase) {
      hull.position.set(bike.x, bike.y + heave, bike.z);
      hull.rotation.set(-bike.pitch, bike.heading, bike.lean, 'YXZ');
      wheel.rotation.z = -bike.steer * 2.1;
      const lit = T.MathUtils.smoothstep(phase, 0.7, 1.7);
      finish.glass.emissiveIntensity = lit * 0.34;
      for (const { lamp, color } of lamps) (lamp.material as T.MeshBasicMaterial).color.copy(color).multiplyScalar(0.35 + lit * 1.6);
      rider.sit({
        hips: [hub.x, 3.42, 0.62], back: 0.1 + Math.abs(bike.steer) * 0.03, gaze: -bike.steer * 0.45,
        feet: [[hub.x + 0.13, 2.83, 1.06], [hub.x - 0.13, 2.83, 1.02]], hands: [hold(1), hold(-1)],
      });
      rider.figure.visible = true;
      rider.show(!cockpit);
      sleeves.visible = cockpit;
    },
    place(point, out) {
      root.updateMatrixWorld(true);
      return out.set(...point).applyMatrix4(hull.matrixWorld);
    },
  };
}
