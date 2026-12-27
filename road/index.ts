import * as T from 'three';
import { parking } from '../downtown/car.ts';
import { detailLevel } from '../detail.ts';
import { yieldToInput } from '../refine.ts';
import { unpackMap } from '../network/read.ts';
import { network, projection, type Network } from '../roads/network.ts';
import type { Obstacles } from '../obstacles.ts';
import { verge } from '../street/verge.ts';
import { chainage, corridor, Cover, tileSize } from './corridor.ts';
import { layGround, ponds, roadSurface } from './ground.ts';
import { clearTrees, cutGround, trimVillage } from './clearing.ts';
import { scenery } from './scenery.ts';

type Height = (x: number, z: number) => number;
type Host = {
  scene: T.Scene;
  terrain: { obstacles: Obstacles; axis: Int16Array; meshHeight: Height };
  island: { land: T.Mesh; axis: Int16Array; ground: Height };
  refresh: () => void;
  still: () => boolean;
};
const block = tileSize * 3, reach = 1500;

// Fulford-Ganges Road between the villages: its ground at once, then the
// woods, farms and buildings beside it as someone comes near.
export async function loadRoad({ scene, terrain, island, refresh, still }: Host) {
  const bytes = await unpackMap(new URL('./corridor.bin', import.meta.url));
  const base = island.ground;
  const land = corridor(bytes, base, terrain, island);
  await yieldToInput();
  const ground: Height = (x, z) => land.height(x, z) ?? base(x, z);
  const streets: Network = network(land.header.roads);
  const line = chainage(land.header.line);
  const root = new T.Group();
  root.name = 'Fulford-Ganges Road';
  const surface = roadSurface(streets);
  layGround(root, land, surface);
  ponds(root, land);
  await yieldToInput();
  const level = detailLevel(root);

  // Swap the coarse ground and its scattered trees for the measured ones.
  const ganges = scene.getObjectByName('Ganges scenery')!;
  cutGround(ganges, land.inGanges);
  cutGround(island.land, land.inIsland);
  const measured = (x: number, z: number) => land.covers(x, z);
  clearTrees(ganges, measured);
  terrain.obstacles.forget(measured);
  island.ground = ground;
  const coarse = terrain.meshHeight;
  terrain.meshHeight = (x, z) => land.height(x, z) ?? coarse(x, z);
  scene.add(root);

  const planted = verge(root, refresh, true, { surface, meshHeight: ground, obstacles: terrain.obstacles, streets }, (x, z) => {
    const kind = land.cover(x, z);
    return kind === Cover.woods ? 'woods' : kind === undefined || kind >= Cover.gravel && kind !== Cover.vines ? undefined : 'grass';
  });
  const plan = await scenery({ land, ground, streets, line, obstacles: terrain.obstacles });

  // One block of scenery at a time, nearest first.
  type Block = { x: number; z: number; group?: T.Group; level?: (eye: T.Vector3) => void; cars?: (eye: T.Vector3) => void };
  const blocks: Block[] = plan.blocks.map(([i, j]) => ({ x: (i + 0.5) * block, z: (j + 0.5) * block }));
  const away = (b: Block, eye: T.Vector3) =>
    Math.hypot(Math.max(0, Math.abs(eye.x - b.x) - block / 2), Math.max(0, Math.abs(eye.z - b.z) - block / 2));
  let building = false;
  async function build(b: Block) {
    building = true;
    try {
      const group = new T.Group();
      await plan.build(group, Math.floor(b.x / block), Math.floor(b.z / block));
      await yieldToInput();
      terrain.obstacles.collect(group);
      b.level = detailLevel(group);
      b.cars = parking(group, refresh, 170);
      b.group = group;
      root.add(group);
    } finally { building = false; }
    refresh();
  }
  let trimmed = false;
  return {
    land, ground, streets, line, root,
    // The Fulford model draws its own hillside up to the edge of the survey.
    join(village: T.Object3D) {
      if (trimmed) return;
      trimmed = true;
      trimVillage(village, measured);
    },
    onRoad: (x: number, z: number) => streets.nearby(x, z).some((s) => s[6] > 0 && projection(s, x, z) < 0),
    // Is everything around this point standing?
    settled: (eye: T.Vector3, within = 300) => blocks.every((b) => b.group || away(b, eye) > within),
    update(eye: T.Vector3, seconds: number) {
      level(eye);
      let next: Block | undefined, nearest = reach;
      for (const b of blocks) {
        const d = away(b, eye);
        if (b.group) {
          b.group.visible = d < reach + 200;
          if (b.group.visible) { b.level!(eye); b.cars!(eye); }
        } else if (d < nearest) { nearest = d; next = b; }
      }
      if (next && !building) void build(next);
      if (planted(eye, still() ? 0 : seconds, true)) refresh();
    },
  };
}
export type LoadedRoad = Awaited<ReturnType<typeof loadRoad>>;
export { block };
