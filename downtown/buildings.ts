import { lowerGanges } from './lower-ganges';
import type * as T from 'three';
import { Model } from '../model';
import { ShopFront } from './shop-front';
import { Front } from '../waterfront/front';
import { fronts, type Frontage } from './layout';
import { Signs } from './signs';
import { mouats, harbourBuilding } from './mouats';
import { storefront } from './storefront';

// A custom façade draws in its own local frame. The common loop handles
// terrain height, rotation, sign transforms and batching for every building.
type Builder = (front: Front, signs: Signs, layout: Frontage) => void;
const custom: Partial<Record<Frontage['style'], Builder>> = {
  harbour: harbourBuilding,
  hardware: mouats,
};

export function downtown(scene: T.Scene, ground: (x: number, z: number) => number) {
  const model = new Model(),
    signs = new Signs();
  for (const f of fronts) {
    const level = Math.max(4.17, ground(f.x, f.z) + 0.07);
    const b = f.style === 'hardware'
      ? new Front(scene, f.name, f.x, level, f.z, f.angle)
      : new ShopFront(scene, f, level, signs);
    b.root.updateMatrix();
    const build = custom[f.style] ?? storefront;
    build(b, signs, f);
    if (b instanceof ShopFront) b.finishWalls();
    b.appendTo(model, b.root.matrix);
    scene.remove(b.root);
  }
  lowerGanges(scene, model, signs, ground);
  model.bake(scene);
  signs.finish(scene);
}
