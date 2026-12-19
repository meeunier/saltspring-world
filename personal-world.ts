import type { Scene } from 'three';
import { fromBuild, mountWorld, parseWorld, type World, type WorldItem } from './world/index.ts';

type MapAccess = {
  scene(): Scene;
  ground(x: number, z: number): number;
  invalidate(): void;
  focus(item: WorldItem, snap: boolean): void;
};

// Each reply is a complete, independent scene. Opening another link replaces
// the whole addition, even when the person uses the same title and location.
export function personalWorld(map: MapAccess) {
  let current: World | undefined;
  let visual: ReturnType<typeof mountWorld> | undefined;

  function close() {
    if (!current) return;
    visual?.dispose();
    current = visual = undefined;
    map.invalidate();
  }

  function remount() {
    if (!current) return;
    // Resolve shop positions again after detailed terrain loads.
    const items = current.items.map(item => {
      if (item.kind !== 'build') return item;
      const shop = fromBuild(item.buildHash, map.ground)!;
      return { ...item, x: shop.x, y: shop.y, z: shop.z, water: false };
    });
    visual?.dispose();
    visual = mountWorld(map.scene(), { items });
    current = { items };
    map.invalidate();
  }

  return {
    open(hash: string, snap: boolean) {
      close();
      const parsed = parseWorld(hash);
      if (!parsed) return;
      current = parsed;
      remount();
      map.focus(current.items[0], snap);
      return current;
    },
    get visible() { return !!visual; },
    get animated() { return visual?.animated ?? false; },
    close,
    remount,
    update(seconds: number, phase: number, reduced: boolean, level: number) {
      visual?.update(seconds, phase, reduced, level);
    },
  };
}
