import { gradeThresholds } from './downtown/thresholds';
import { polePlaces, utilityPoles } from './street/poles';
import { jacksonLawn, jacksonPark } from './downtown/jackson-park';
import { yieldToInput } from './refine';
import { projection } from './roads/network';
import { sidewalks } from './roads/sidewalks';
import { hotelCourt } from './downtown/hotel-layout';
import { terrainNormals } from './terrain/normals';
import { loadTerrain } from './terrain/load';
import { gradeShoreline, pastRoad } from './waterfront/shoreline';
import { forestTree } from './vegetation/forest';
import { plantSurvey, surveyed } from './vegetation/surveyed';
import { inStall, stallPaint, within } from './downtown/parking';
import { insideFront } from './downtown/layout';
import { coastalDetail } from './study/coast';
import { roadsideHeight } from './hastings/drive';
import { estateClearing } from './hastings/layout';
import { hastingsHouse } from './hastings/estate';
import { waterfrontShops } from './waterfront/buildings';
import { coarseTile } from './detail';
import { Obstacles } from './obstacles';
import { elevation } from './elevation';
import { streets, village } from './town';
import * as T from 'three';
import { Model, random, pick } from './model';

// Rockweed grows on the stones that the higher tides cover, in a few even steps.
const weed = new T.Color('#4d4a2c');
function weathered(stone: string, height: number) {
  const cover = Math.round(4 * (1 - T.MathUtils.smoothstep(height, -1.4, 0.9))) / 4;
  return '#' + new T.Color(stone).lerp(weed, cover * 0.72).getHexString();
}

export async function landscape(scene: T.Scene, onTerrain: () => void) {
  const [grid, dataSet] = await Promise.all([loadTerrain(), streets()]);
  onTerrain();
  // Let the browser paint the village stage before synchronous mesh construction.
  await new Promise<number>(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  return buildLandscape(scene, grid, dataSet);
}

export async function buildLandscape(
  scene: T.Scene,
  grid: Awaited<ReturnType<typeof loadTerrain>>,
  dataSet: Awaited<ReturnType<typeof streets>>,
  detail = Infinity,
) {
  const { n, axis, heights } = grid;
  const { topOfBank, slip } = gradeShoreline(grid);
  gradeThresholds(grid);
  const obstacles = new Obstacles();
  const ground = elevation(axis, heights);
  const { streets: roads, surface, shadeTree, uv } = await village(scene, dataSet, ground, obstacles, detail);
  const aerial = detail < Infinity;
  const meshHeight = elevation(axis, heights, 'mesh');
  await yieldToInput();
  sidewalks(scene, roads, meshHeight);
  if (!aerial) stallPaint(scene, meshHeight);
  const geometry = new T.BufferGeometry();
  const vertices = new T.BufferAttribute(new Float32Array(n * n * 3), 3);
  const coords = new T.BufferAttribute(new Float32Array(n * n * 2), 2);
  const colors = new T.BufferAttribute(new Float32Array(n * n * 3), 3);
  geometry.setAttribute('position', vertices);
  geometry.setAttribute('uv', coords);
  geometry.setAttribute('normal', new T.BufferAttribute(terrainNormals(grid), 3));
  const [sand, gravel, lawn, villageGreen, grass, forest] =
    ['#c3a780', '#a8a292', '#819f54', '#80904e', '#688143', '#204332'].map(hex => new T.Color(hex));
  const pasture = new T.Color('#517a43'), meadowTint = new T.Color(), marginTint = new T.Color();
  const nearby = new Model(),
    distant = new Model();
  const yardAt = (x: number, z: number) => x > -143 && x < -52 && z < -118 && z > -241;
  const rampAt = (x: number, z: number) => x > -59 && x < -40 && z > -175 && z < -130;
  const inStreet = (x: number, z: number, reach = 0) =>
    roads.nearby(x, z).some((s) => s[6] > 0 && projection(s, x, z) < (s[6] > 1 ? 0.6 : 0.2) + reach);
  // Lots and buildings that reach past the measured area.
  const outlying = [...(dataSet.parking ?? []), ...dataSet.buildings.map((b) => b.rings[0])]
    .filter((ring) => ring.some(([x, z]) => !surveyed(x, z)));
  let slice = performance.now();
  for (let i = 0; i < n * n; i++) {
    if (!(i % 2048) && performance.now() - slice > 12) {
      await yieldToInput();
      slice = performance.now();
    }
    const x = axis[i % n],
      z = axis[Math.floor(i / n)],
      h = heights[i] / 10;
    const r = Math.sqrt(x * x + z * z);
    const town = x > -440 && x < (z > 260 ? 240 : -35) && z > -240 && z < 720;
    const yard = yardAt(x, z);
    const meadow = estateClearing(x, z);
    vertices.setXYZ(i, x, h, z);
    const [u, v] = uv(x, z);
    coords.setXY(i, u, v);
    let tint = h < 1.3 ? sand : yard && x > -125 ? gravel : meadow ? lawn : town ? villageGreen : r < 340 ? grass : forest;
    if (tint === forest) {
      // Thin the village lawns into the woods along a ragged margin.
      const gap = Math.min(Math.hypot(Math.max(-440 - x, 0, x - (z > 260 ? 240 : -35)), Math.max(-240 - z, 0, z - 720)), r - 340);
      const ragged = gap + 34 * Math.sin(x * 0.021 + 2 * Math.sin(z * 0.017)) + 21 * Math.sin(z * 0.047 - x * 0.031);
      tint = marginTint.copy(villageGreen).lerp(forest, T.MathUtils.smoothstep(ragged, 0, 170));
    }
    if (meadow) {
      const distance = Math.hypot(x + 92, z + 373);
      tint = meadowTint.copy(tint).lerp(pasture, 1 - T.MathUtils.smoothstep(distance, 12, 33));
    }
    const brightness = 0.78 + random() * 0.35 + 0.09 * Math.sin(x * 0.04 + Math.sin(z * 0.08));
    colors.setXYZ(i, tint.r * brightness, tint.g * brightness, tint.b * brightness);
    const onRamp = rampAt(x, z);
    if (!yard && !onRamp && r < 980 && h > -2.4 && h < 2.4 && random() < 0.84) {
      const s = (2 + random() * 4.6) * (Math.hypot(x - 23, z - 388) < 16 ? 0.45 : 1);
      const colour = weathered(pick(['#a6917d', '#8f8470', '#776f63', '#c6ae8b']), h);
      const a = x + Math.sin(x * 37 + z) * 1.9, b = z + Math.cos(z * 11 - x) * 1.8;
      if (!inStall(a, b, s * 0.6) && !inStreet(a, b, s * 0.6)) nearby.rock(
        a,
        h - 0.2,
        b,
        s,
        s * 0.54,
        s * 0.9,
        colour,
        x,
        z,
      );
    }
    if (onRamp || yard || meadow) continue;
    // Measured trees cover the village. Grow a forest on the hills beyond it.
    const tree = forestTree(x, z, h, surveyed, random);
    if (!tree) continue;
    if (
      roads.nearby(tree.x, tree.z).some((s) => s[6] > 0 && projection(s, tree.x, tree.z) < 1.8) ||
      outlying.some((ring) => within(ring, tree.x, tree.z))
    )
      continue;
    tree.height = roadsideHeight(tree.x, tree.z, tree.height);
    if (r < 850) shadeTree(tree.x, tree.z, tree.height * 0.48);
    distant.tree(tree.x, h - 1.2, tree.z, tree.height, false);
  }
  geometry.setAttribute('color', colors);
  plantSurvey(
    nearby,
    dataSet.survey,
    ground,
    (x, z) =>
      yardAt(x, z) || rampAt(x, z) || estateClearing(x, z) || jacksonLawn(x, z) || hotelCourt(x, z) ||
      insideFront(x, z, 1.2) || inStall(x, z, 0.5) || inStreet(x, z),
    shadeTree,
    aerial,
  );
  // Share vertex buffers across tiles so the camera can skip hills outside the view.

  for (let row = 0; row < n - 1; row += 64)
    for (let col = 0; col < n - 1; col += 64) {
      if (performance.now() - slice > 12) {
        await yieldToInput();
        slice = performance.now();
      }
      const tile = new T.BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) tile.setAttribute(name, attribute);
      const indices: number[] = [];
      const bounds = new T.Box3();
      const corner = new T.Vector3();
      for (let j = row; j < Math.min(row + 64, n - 1); j++)
        for (let i = col; i < Math.min(col + 64, n - 1); i++) {
          const a = j * n + i;
          if (Math.max(heights[a], heights[a + 1], heights[a + n], heights[a + n + 1]) < -32) continue;
          indices.push(a, a + n, a + 1, a + n, a + n + 1, a + 1);
          bounds.expandByPoint(corner.set(axis[i], heights[a] / 10, axis[j]));
          bounds.expandByPoint(corner.set(axis[i + 1], heights[a + n + 1] / 10, axis[j + 1]));
        }
      if (!indices.length) continue;
      tile.setIndex(indices);
      tile.boundingSphere = bounds.expandByScalar(20).getBoundingSphere(new T.Sphere());
      // Include every corner, including those used only by the coarse edge fans.
      // The position buffer is shared by all tiles, so bound this tile explicitly.
      const box = new T.Box3();
      for (let j = row; j <= Math.min(row + 64, n - 1); j++)
        for (let i = col; i <= Math.min(col + 64, n - 1); i++)
          box.expandByPoint(corner.fromBufferAttribute(vertices, j * n + i));
      tile.boundingBox = box;
      const terrain = new T.Mesh(tile, surface);
      terrain.userData.reliefTile = true;
      terrain.userData.fine = tile;
      terrain.userData.coarse = coarseTile(tile, row, col, n, heights);
      terrain.userData.switchAt = 280;
      terrain.receiveShadow = true;
      scene.add(terrain);
    }
  await yieldToInput();
  waterfrontShops(scene);
  // Riprap along the short stretch between the patio and the slipway.
  for (let i = 0; i < 140; i++) {
    const x = -125 + i * 0.5,
      z = topOfBank(x) + 2 + Math.sin(i * 1.74) * 1.29;
    if (x > -100 && x < -93) continue;
    const y = ground(x, z),
      r = 1 + Math.cos(i * 3.1) * 0.52;
    nearby.rock(
      x,
      y - 0.11,
      z,
      r * 1.46,
      r * 1.1,
      r * 1.6,
      pick(['#847768', '#a89d8a', '#5d5549', '#aaa38a']),
      i,
    );
  }
  for (let i = 1; i < slip.length; i++) {
    const a = slip[i - 1],
      b = slip[i],
      mid = a.clone().lerp(b, 0.5);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z),
      pitch = Math.asin((a.y - b.y) / a.distanceTo(b));
    nearby.box(
      mid.x,
      mid.y - 0.14,
      mid.z,
      4.31,
      0.28,
      a.distanceTo(b) + 0.09,
      i % 2 ? '#b6afa3' : '#bdb8ac',
      yaw,
      pitch,
    );
    if (i < 13) continue;
    for (const side of [-1, 1]) {
      const d = side * (2.84 + 0.27 * Math.sin(i * 3.66));
      nearby.rock(
        mid.x + d * Math.cos(yaw),
        mid.y - 0.59,
        mid.z - d * Math.sin(yaw),
        1.83,
        1.33,
        1.92,
        pick(['#998874', '#857968', '#bdae94']),
        i,
      );
    }
  }
  // Keep the diagonal forest margin out of the parking court.
  for (let i = 0; i < 104; i++) {
    const x = -125 + random() * 74,
      z = -239 + random() * 67;
    if (z > 0.96 * (x + 110) - 225 && z > -232) continue;
    // Tall firs stand behind Moby's.
    nearby.tree(x, ground(x, z) - 0.33, z, 10 + random() * 16, true, false, x > -103 ? 'douglas' : undefined);
  }
  for (const [x, z, h] of [
    [-62, -184, 13],
    [-66, -190, 15],
    [-77, -196, 11],
    [-84, -203, 13],
    [-54, -178, 12],
  ])
    nearby.tree(x, ground(x, z) - 0.27, z, h, true, false, x === -54 ? 'arbutus' : 'douglas');
  // Brush covers the bank between the road and the marina lot, below a timber guardrail.
  for (let i = 0; i < 20; i++) {
    const z = -169 + i * 2.9, x = 5.9 - pastRoad(0, z), y = ground(x, z);
    const u = 5.9 - pastRoad(0, z + 2.9), v = ground(u, z + 2.9);
    nearby.shrub(x + 1.9, ground(x + 1.9, z) + 0.3, z, 2.83, 1.7, 3.1, pick(['#33472b', '#46572f', '#55502f']), i);
    nearby.box(x, y + 0.3, z, 0.2, 0.95, 0.2, '#5f574f');
    if (i < 19) nearby.box((x + u) / 2, (y + v) / 2 + 0.6, z + 1.45, 0.12, 0.24, 3, '#766e65', Math.atan2(u - x, 2.9), Math.atan2(y - v, 2.9));
  }
  for (let i = 0; i < 18; i++) {
    const x = -86 + i * 1.41,
      z = topOfBank(x) - 0.6;
    nearby.shrub(x, ground(x, z), z, 2.542, 0.888, 2.721, pick(['#789342', '#677533', '#63762b']), i);
  }
  await yieldToInput();
  nearby.bake(scene);
  const park = new Model();
  jacksonPark(park, meshHeight, shadeTree);
  const parkGroup = new T.Group();
  park.bake(parkGroup);
  // Keep the small set of posts, lights, rails and boards visible together.
  for (const mesh of parkGroup.children) {
    if (mesh.userData.rigidBatch) delete mesh.userData.counts;
  }
  scene.add(parkGroup);
  await yieldToInput();
  distant.bake(scene);
  await yieldToInput();
  hastingsHouse(scene, ground, shadeTree);
  await yieldToInput();
  obstacles.collect(scene);
  await yieldToInput();
  if (!aerial) {
    // Everything else is standing by now, so the poles can keep clear of it.
    const line = new Model(), poles = new T.Group();
    utilityPoles(poles, line, polePlaces(dataSet.roads, roads, meshHeight, obstacles));
    line.bake(poles);
    obstacles.collect(poles);
    scene.add(poles);
    await yieldToInput();
  }
  const coast = coastalDetail(scene, ground, topOfBank);
  surface.userData.contacts.value = coast.contacts;
  return { surface, streets: roads, coast, heights, n, axis, ground, obstacles, meshHeight };
}
