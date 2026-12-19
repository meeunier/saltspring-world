import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { east, south } from '../island/navigation';
import { MODEL_URL } from './views';
import { finishHarbour } from './finishes';
import { floatTide } from './floats';
import { car, parking, type VehiclePlacement } from '../downtown/car';
import { Model } from '../model';
import { plantHarbour } from './grove';

export async function loadFulford(refresh: () => void, ground: (x: number, z: number) => number) {
  const { scene: village } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL_URL);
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
      }
    },
  };
}
