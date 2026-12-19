import * as T from 'three';
import { fleetInstances, loadModels } from './fleet.ts';
import { boatLoader } from './load.ts';
import { BoatLod, type BoatView, boatDither, type Level } from './lod.ts';

export type Boat = {
  name: string;
  berth: { x: number; z: number };
  length: number;
  mid: string;
  full: string;
  fullFrame: 'stern+X' | 'centre+Z';
  place: (model: T.Object3D) => void;
  packed?: { key: string; overview: T.BufferGeometry };
};

export function boatDetail(
  floats: T.Group,
  refresh: () => void,
  overview: T.Group,
  designs: Boat[],
  prepare?: (model: T.Object3D) => Promise<unknown>,
) {
  const boats = designs.map(({ name, berth, length, place, mid, full, fullFrame, packed }) => {
    const lod = new BoatLod();
    function packedMesh(shape: T.BufferGeometry) {
      const { mesh } = fleetInstances(shape, 1);
      mesh.visible = true;
      mesh.setColorAt(0, new T.Color(0xffffff));
      return mesh;
    }

    async function load(url: string, signal: AbortSignal) {
      if (!packed) return (await boatLoader(signal).loadAsync(url)).scene;
      const shape = (await loadModels(url, signal)).get(packed.key);
      if (!shape) throw Error('Missing boat: ' + packed.key);
      return packedMesh(shape);
    }

    function attach(model: T.Object3D, level: Level) {
      if (!packed && level !== 2) {
        model.traverse((part) => {
          if (part instanceof T.Mesh) part.geometry.computeVertexNormals();
        });
      }
      // All packed levels and the original lower levels are centred at
      // the waterline. The original close models can start at the stern.
      if ((packed || level !== 2) && fullFrame === 'stern+X') {
        model.rotation.y = Math.PI / 2;
        model.position.x = length / 2;
        model = new T.Group().add(model);
      }
      place(model);
      model.name = [name + ' overview', name + ' mid', name][level];
      model.userData.boatLabel = name;
      model.userData.boatDetail = 'Illustrative position';
      model.visible = level === 0;
      const coverage = new T.Uniform(1);
      const meshes: T.Mesh[] = [];
      const materials = new Set<T.Material>();
      model.traverse((part) => {
        if (!(part instanceof T.Mesh)) return;
        meshes.push(part);
        part.receiveShadow = part.castShadow = true;
        // The silhouettes share a material but fade independently.
        if (!packed && level === 0) part.material = part.material.clone();
        materials.add(part.material);
      });
      // Catalog materials share one shader. Their fade belongs to each
      // instance, while original study materials each use a uniform.
      if (!packed) {
        for (const material of materials) boatDither(material, coverage);
      }
      const mask = packed ? meshes[0].geometry.getAttribute('coverage') : undefined;
      const paint = () => {
        coverage.value = lod.coverage(level);
        if (mask && mask.getX(0) !== coverage.value) {
          mask.setX(0, coverage.value);
          mask.needsUpdate = true;
        }
        model.visible = coverage.value !== 0;
        if (model.visible && meshes[0].castShadow !== (lod.shadow === level)) {
          for (const mesh of meshes) mesh.castShadow = lod.shadow === level;
        }
      };
      return { model, paint };
    }
    const silhouette = packed
      ? packedMesh(packed.overview)
      : overview.getObjectByName(T.PropertyBinding.sanitizeNodeName(name))!;
    const low = attach(silhouette, 0);
    floats.add(low.model);
    const draw = [low.paint];
    const middle = {
      load: async (signal: AbortSignal) => {
        const { model, paint } = attach(await load(mid, signal), 1);
        floats.add(model);
        draw[1] = paint;
      },
    };
    const close = {
      load: async (signal: AbortSignal) => {
        const { model, paint } = attach(await load(full, signal), 2);
        // Compile the dithered materials against the harbour lights while the
        // mid model remains visible. Only then start the transition.
        if (prepare) await prepare(model);
        floats.add(model);
        draw[2] = paint;
      },
    };
    return (view: BoatView) => {
      const hull = view.project(berth.x, floats.position.y, berth.z, length);
      const featured = view.featuredMid(hull.onScreen);
      view.queue.preload(hull, middle, close, view.destination(berth.x, berth.z, length), featured);
      const shadow = lod.shadow;
      lod.update(hull.pixels, !!draw[1], !!draw[2], view.now, view.reduced || !hull.visible, featured);
      if (shadow !== lod.shadow) refresh();
      for (const paint of draw) paint?.();
    };
  });
  return (view: BoatView) => {
    for (const update of boats) update(view);
  };
}
