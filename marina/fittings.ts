import * as T from 'three';
import { boatLoader } from '../boats/load';
import { meshopt } from '../boats/fleet';
import type { MarinaMaterialSet } from './surfaces';

// Pedestals, cords, the gate, carts and yard details, built by build-fittings.mjs.
export function marinaFittings(docks: T.Object3D, floats: T.Object3D, materials: MarinaMaterialSet, refresh: () => void) {
  const bounds = new T.Box3(new T.Vector3(-127, 0, -194), new T.Vector3(88, 6, 58));
  let parts: T.Object3D[] | undefined, near = false;
  return async (eye: T.Vector3) => {
    near = bounds.distanceToPoint(eye) < 170;
    if (!parts) {
      if (!near) return;
      parts = [];
      try {
        const { scene } = await boatLoader().setMeshoptDecoder(await meshopt())
          .loadAsync(new URL('./fittings.glb', import.meta.url).href);
        scene.traverse((part) => {
          if (!(part instanceof T.Mesh)) return;
          const { name } = part.material as T.MeshStandardMaterial;
          if (name === 'signs') {
            part.material.emissiveMap = part.material.map;
            part.material.emissive.set('#3c3c3c');
          }
          // The timber and metals are those of the docks themselves.
          part.material = materials[name as 'dockPlanks'] ?? part.material;
          part.receiveShadow = true;
          part.castShadow = !/signs|glow|neon/.test(name);
        });
        parts = scene.children.slice();
        for (const part of parts) {
          part.visible = near;
          (part.name === 'floats' ? floats : part.name === 'ramp' ? docks.getObjectByName('Salt Spring Marina gangway')!.children[0] : docks).add(part);
        }
        refresh();
      } catch (error) {
        console.warn('Marina fittings did not load', error);
      }
    } else if (parts[0] && parts[0].visible !== near) {
      for (const part of parts) part.visible = near;
      refresh();
    }
  };
}
