import * as T from 'three';
import { mountStorefrontBuild, type MountedStorefrontBuild } from '../storefront-chat/scene.ts';
import { createSwansGroup, type MountedSwans } from './swans.ts';
import { WORLD_LIMITS, type MountedWorld, type World, type WorldItem } from './types.ts';
import {
  createSyntheticPlaceContext,
  parseGenericPlaceBuild,
  parseStorefrontItemBuild,
  validateWorldItem,
  type ItemStats,
} from './validate.ts';

type MountedEntry =
  | { kind: 'swans'; handle: MountedSwans }
  | {
      kind: 'build-or-place';
      wrapper: T.Group;
      handle: MountedStorefrontBuild;
      water: boolean;
      baseY: number;
    };

function mountSingleItem(
  parent: T.Group,
  item: WorldItem,
  index: number,
): MountedEntry | null {
  if (item.kind === 'swans') {
    const handle = createSwansGroup(item);
    handle.group.userData.worldItemIndex = index;
    handle.group.userData.worldItemKind = item.kind;
    handle.group.userData.worldItemLabel = item.label;
    parent.add(handle.group);
    return { kind: 'swans', handle };
  }

  if (item.kind === 'build') {
    const parsed = parseStorefrontItemBuild(item.buildHash);
    if (!parsed.ok) return null;

    const wrapper = new T.Group();
    wrapper.name = `world-item:${index}:build`;
    wrapper.position.set(item.x, item.y, item.z);
    wrapper.rotation.y = item.yaw;
    wrapper.scale.setScalar(item.scale);
    wrapper.userData.worldItemIndex = index;
    wrapper.userData.worldItemKind = item.kind;
    wrapper.userData.worldItemLabel = item.label;
    wrapper.userData.tideAnchored = item.water;

    const localContext = {
      ...parsed.storefront,
      origin: { x: 0, y: 0, z: 0 },
      yaw: 0,
    };
    const handle = mountStorefrontBuild(wrapper, parsed.build, localContext);
    parent.add(wrapper);
    return {
      kind: 'build-or-place',
      wrapper,
      handle,
      water: item.water,
      baseY: item.y,
    };
  }

  // kind === 'place'
  if (!item.buildHash) return null;
  const parsed = parseGenericPlaceBuild(item.buildHash);
  if (!parsed.ok) return null;

  const wrapper = new T.Group();
  wrapper.name = `world-item:${index}:place`;
  wrapper.position.set(item.x, item.y, item.z);
  wrapper.rotation.y = item.yaw;
  wrapper.scale.setScalar(item.scale);
  wrapper.userData.worldItemIndex = index;
  wrapper.userData.worldItemKind = item.kind;
  wrapper.userData.worldItemLabel = item.label;
  wrapper.userData.tideAnchored = item.water;

  const syntheticContext = createSyntheticPlaceContext(0, 0, 0, 0, item.label);
  const handle = mountStorefrontBuild(wrapper, parsed.build, syntheticContext);
  parent.add(wrapper);
  return {
    kind: 'build-or-place',
    wrapper,
    handle,
    water: item.water,
    baseY: item.y,
  };
}

export function mountWorld(scene: T.Scene, world: World): MountedWorld {
  const group = new T.Group();
  group.name = 'user-world';

  const entries: MountedEntry[] = [];
  const items = Array.isArray(world?.items) ? world.items : [];
  const totals: ItemStats = { swans: 0, instances: 0, signs: 0 };
  const limit = Math.min(items.length, WORLD_LIMITS.maxItems);

  for (let i = 0; i < limit; i++) {
    const checked = validateWorldItem(items[i], { allowBlankPlace: true });
    if (!checked.ok) continue;
    if (
      totals.swans + checked.stats.swans > WORLD_LIMITS.maxTotalSwans ||
      totals.instances + checked.stats.instances > WORLD_LIMITS.maxTotalInstances ||
      totals.signs + checked.stats.signs > WORLD_LIMITS.maxTotalSigns
    ) {
      continue;
    }
    const mounted = mountSingleItem(group, checked.item, i);
    if (mounted) {
      totals.swans += checked.stats.swans;
      totals.instances += checked.stats.instances;
      totals.signs += checked.stats.signs;
      entries.push(mounted);
    }
  }

  scene.add(group);
  let disposed = false;

  return {
    group,
    animated: entries.some(entry => entry.kind === 'swans' || entry.handle.build.summary.animatedCount > 0),
    update(seconds: number, phase: number, reduced: boolean, tideY: number) {
      if (disposed) return;
      for (const entry of entries) {
        if (entry.kind === 'swans') {
          entry.handle.update(seconds, phase, reduced, tideY);
        } else {
          entry.wrapper.position.y = entry.water ? tideY + entry.baseY : entry.baseY;
          entry.handle.update(seconds, phase, reduced);
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of entries) {
        if (entry.kind === 'swans') {
          entry.handle.dispose();
        } else {
          entry.handle.dispose();
          entry.wrapper.removeFromParent();
        }
      }
      entries.length = 0;
      group.removeFromParent();
    },
  };
}
