import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { east, south } from '../island/navigation';
import { finishHarbour } from './finishes';
import { floatTide } from './floats';
import { car, parking, type VehiclePlacement } from '../downtown/car';
import { Model } from '../model';
import { plantHarbour } from './grove';
import { loadBank } from './bank';
import { loadMorningside } from './morningside';
import { moorSailboat } from './sailboat';

export async function loadFulford(refresh: () => void, ground: (x: number, z: number) => number, blades: boolean) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: village } = await loader.loadAsync(new URL('./fulford.glb', import.meta.url).href);
  village.position.set(east, 0, south);
  // The actual island contours replace the circular skyline of the standalone model.
  village.getObjectByName('Distant_ridges')?.removeFromParent();
  // The approach needs the actual terminal silhouette, without the atlas,
  // window shaders or forest. Clones share the GLB buffers and tide edits.
  const approach = village.clone();
  const paint = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
  approach.traverse(obj => {
    if (obj instanceof T.Mesh) obj.material = paint;
  });
  const tide = floatTide(village);
  const finishes = finishHarbour(village, refresh);
  const grove = plantHarbour(village, refresh, (x, z) => ground(east + x, south + z));
  const streets = village.getObjectByName('Village_streetscape')!;
  // Older, offline exports already contain vehicle geometry.
  const spots: VehiclePlacement[] = JSON.parse(streets.userData.vehicles ?? '[]');
  const lot = new T.Group();
  const vehicles = new Model();
  for (const [model, x, y, z, yaw, colour] of spots)
    car(vehicles, x, y, z, colour, yaw, { model, noseIn: true });
  vehicles.bake(lot);
  village.add(lot);
  approach.add(lot.clone());
  // The aerial stop still resolves individual vehicles in the compact queue.
  const cars = parking(lot, refresh, 320);
  const local = new T.Vector3();
  // Signs and willow branches, from build-fittings.mjs, load when someone comes near.
  let asked = false;
  // So do the scanned stones and planting on the harbour bank.
  let bank: Awaited<ReturnType<typeof loadBank>> | undefined;
  let shore: Awaited<ReturnType<typeof loadMorningside>> | undefined;
  let sailboat: T.Group | undefined;
  async function fittings() {
    asked = true;
    try {
      const { scene } = await loader.loadAsync(new URL('./signs-willow.glb', import.meta.url).href);
      scene.traverse((part) => {
        if (part instanceof T.Mesh) part.castShadow = part.receiveShadow = true;
      });
      scene.name = 'fittings';
      village.add(scene);
      refresh();
    } catch (error) {
      console.warn('Fulford fittings did not load', error);
    }
  }
  return {
    village,
    approach,
    update(eye: T.Vector3, level: number) {
      local.copy(eye).sub(village.position);
      village.visible = local.length() < 3200;
      if (village.visible) {
        tide(level);
        finishes(local);
        grove(local);
        cars(eye);
        bank?.(local, level);
        shore?.(local);
        if (sailboat) sailboat.position.y = level;
        if (!asked && local.length() < 420) {
          fittings();
          moorSailboat().then((boat) => { village.add(sailboat = boat); refresh(); },
            (error) => console.warn('Fulford sailboat did not load', error));
          loadBank(loader, village, refresh)
            .then((update) => { bank = update; refresh(); }, (error) => console.warn('Fulford bank did not load', error))
            // It clears the old hedge from the bank, so it follows.
            .then(() => loadMorningside(loader, village, refresh, blades))
            .then((update) => { shore = update; refresh(); }, (error) => console.warn('Morningside shore did not load', error));
        }
      }
    },
  };
}
