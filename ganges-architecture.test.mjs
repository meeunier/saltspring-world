import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compileFunction } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import * as T from 'three';

async function bundleHarness() {
  const rootDir = fileURLToPath(new URL('.', import.meta.url));
  const build = await rolldown({
    input: '\0ganges-arch-harness',
    cwd: rootDir,
    platform: 'node',
    plugins: [
      {
        name: 'ganges-arch-harness',
        resolveId(id) {
          if (id === '\0ganges-arch-harness') return id;
          if (id.endsWith('.glb?inline')) return '\0unused';
        },
        load(id) {
          if (id === '\0unused') return "export default ''";
          if (id === '\0ganges-arch-harness') {
            return `
              export * as THREE from 'three';
              export { fronts } from './downtown/layout';
              export { storefront } from './downtown/storefront';
              export { mouats, harbourBuilding } from './downtown/mouats';
              export { ShopFront } from './downtown/shop-front';
              export { deckBoards, sidingPanel } from './downtown/street-materials';
              export { pane } from './downtown/mouats-glass';
              export {
                CROWN_CORNICE_GEO,
                UMBRELLA_GEO,
                BRANCH_GEO,
                archHash,
                shadeColor,
                litTone,
                shadeTone,
              } from './downtown/architecture';
              export { Front } from './waterfront/front';
              export { Signs } from './downtown/signs';
              export { Model, random } from './model';
              export { Obstacles } from './obstacles';
              export { Structures } from './downtown/structures';
              export { gradeThresholds } from './downtown/thresholds';
              export { decodeGrid } from './terrain/grid';
              export { elevation } from './elevation';
            `;
          }
        },
      },
    ],
  });
  try {
    const { output } = await build.generate({ format: 'cjs', codeSplitting: false });
    const mod = { exports: {} };
    compileFunction(output[0].code, ['module', 'exports', 'Path2D', 'document'])(mod, mod.exports, Path2D, {
      createElement: () => createCanvas(1, 1),
    });
    return mod.exports;
  } finally {
    await build.close();
  }
}

function signedVolume(geo) {
  const pos = geo.getAttribute('position');
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    cross = new T.Vector3();
  let vol = 0;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    cross.crossVectors(b, c);
    vol += a.dot(cross) / 6;
  }
  return vol;
}

test('new Ganges architectural geometries have closed outward winding, unit normals and unit bounds', async () => {
  const { CROWN_CORNICE_GEO, UMBRELLA_GEO, BRANCH_GEO, archHash, shadeColor, litTone, shadeTone } =
    await bundleHarness();
  for (const [name, geo] of [
    ['CROWN_CORNICE_GEO', CROWN_CORNICE_GEO],
    ['UMBRELLA_GEO', UMBRELLA_GEO],
    ['BRANCH_GEO', BRANCH_GEO],
  ]) {
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    assert.ok(pos.count > 0 && pos.count % 3 === 0, `${name} triangle count`);
    assert.equal(norm.count, pos.count, `${name} normals`);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
      const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      assert.ok(Math.abs(len - 1) < 1e-4, `${name} unit normal at ${i}`);
    }
    const vol = signedVolume(geo);
    assert.ok(vol > 0.1 && vol < 1, `${name} positive outward volume (${vol.toFixed(4)})`);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    assert.ok(Math.abs(min.x + 0.5) < 1e-5 && Math.abs(max.x - 0.5) < 1e-5, `${name} x bounds`);
    assert.ok(Math.abs(min.y + 0.5) < 1e-5 && Math.abs(max.y - 0.5) < 1e-5, `${name} y bounds`);
    assert.ok(Math.abs(min.z + 0.5) < 1e-5 && Math.abs(max.z - 0.5) < 1e-5, `${name} z bounds`);
  }
  assert.equal(archHash(7, 13, 29), archHash(7, 13, 29));
  assert.notEqual(archHash(7, 13, 29), archHash(7, 14, 29));
  assert.match(shadeColor('#244a40', 0.8), /^#[0-9a-f]{6}$/);
  assert.match(litTone('#244a40'), /^#[0-9a-f]{6}$/);
  assert.match(shadeTone('#244a40'), /^#[0-9a-f]{6}$/);
});

test('all Ganges frontages build cleanly, preserve signs and random(), and share display and timber batches', async () => {
  const {
    THREE,
    fronts,
    storefront,
    mouats,
    harbourBuilding,
    pane,
    Front,
    ShopFront,
    deckBoards,
    sidingPanel,
    Signs,
    Model,
    random,
  } = await bundleHarness();
  const baselineRng = (await bundleHarness()).random();

  const scene = new THREE.Scene();
  const model = new Model();
  const signs = new Signs();
  const addedSigns = [];
  const origSignAdd = signs.add.bind(signs);
  signs.add = (...args) => {
    const [frame, x, y, z, w, h] = args;
    addedSigns.push({
      frame: frame.clone(),
      x,
      y,
      z,
      w,
      h,
      text: typeof args[6] === 'string' ? args[6] : (args[11] ?? 'custom'),
    });
    return origSignAdd(...args);
  };

  for (const f of fronts) {
    const b =
      f.style === 'hardware'
        ? new Front(scene, f.name, f.x, 4.5, f.z, f.angle)
        : new ShopFront(scene, f, 4.5, signs);
    b.root.updateMatrix();
    if (f.style === 'hardware') mouats(b, signs);
    else if (f.style === 'harbour') harbourBuilding(b, signs);
    else storefront(b, signs, f);
    if (b instanceof ShopFront) b.finishWalls();
    b.appendTo(model, b.root.matrix);
    scene.remove(b.root);
  }
  model.bake(scene);
  signs.finish(scene);
  assert.equal(random(), baselineRng, 'downtown building generation must not advance shared random()');
  const count = (geometry) =>
    scene.children.filter((o) => o.geometry === geometry).reduce((n, o) => n + o.count, 0);
  assert.ok(count(pane) > 175);
  assert.equal(count(deckBoards), 4);
  assert.ok(count(sidingPanel) >= fronts.length - 1);
  assert.equal(new Set(addedSigns.map((s) => s.text).filter((t) => t.startsWith('window-'))).size, 12);

  const instanced = [];
  let totalInstances = 0;
  scene.traverse((obj) => {
    if (obj.isInstancedMesh) {
      instanced.push(obj);
      totalInstances += obj.count;
      if (obj.userData.counts) {
        const [c0, c1, c2] = obj.userData.counts;
        assert.ok(c0 >= c1 && c1 >= c2 && c2 >= 0, 'LOD tier counts must be non-increasing');
      }
    }
  });
  assert.ok(
    instanced.length <= 30,
    `expected compact draw calls across all of Ganges, got ${instanced.length}`,
  );
  assert.ok(
    totalInstances > 7000 && totalInstances < 27000,
    `expected efficient total instance budget across all 43 frontages (including Mouat’s ~5.7k), got ${totalInstances}`,
  );

  // All key landmark signs remain present without speculative additions or removals.
  const labels = addedSigns.map((s) => s.text);
  for (const expected of [
    'THRIFTY FOODS',
    'HARBOUR BUILDING',
    'Tree House Café',
    'GANGES CENTRE BLDG',
    'CANADA POST',
    'Salt Spring Inn',
    'HOTEL   RESTAURANT',
    'SALT SPRING ISLAND TRADING COMPANY',
    'TJ Beans',
    'natureworks',
    'West',
    'Moon',
    'Waterfront Gallery',
    'Cassette',
    'SOTHEBY’S REALTY',
    'BLACK SHEEP BOOKS',
    'THE LITTLE COFFEE CAN',
    'PV’S PATATE',
  ]) {
    assert.ok(labels.includes(expected), `missing expected landmark sign: ${expected}`);
  }
  assert.equal(labels.filter((t) => t === 'HARBOUR BUILDING').length, 2);

  // Look straight at the sign from just outside the trim. Include the
  // outer border, where a cornice can obscure only the tops of letters.
  const blocked = new Set();
  for (const { frame, x, y, z, h, text } of addedSigns) {
    if (
      ![
        'THE LITTLE COFFEE CAN',
        'PV’S PATATE',
        'Tree House Café',
        'HARBOUR BUILDING',
        'Salt Spring Inn',
        'Waterfront Gallery',
        'Cassette',
        'HOTEL   RESTAURANT',
      ].includes(text)
    )
      continue;
    const inward = new THREE.Vector3(0, 0, -1).transformDirection(frame);
    for (const offset of [-0.48, -0.3, -0.2, 0, 0.24, 0.4, 0.48]) {
      const start = new THREE.Vector3(x, y + h * offset, z + 0.25).applyMatrix4(frame);
      const ray = new THREE.Raycaster(start, inward, 0, 0.251);
      if (ray.intersectObjects(instanced, false).length) blocked.add(text);
    }
  }
  assert.deepEqual([...blocked], [], 'trim across sign faces');
});

test('storefront wall siding zone (y=0.48..h-0.26, z=0..0.021) stays clear and display() placeholder boxes are removed', async () => {
  const { THREE, fronts, storefront, Front, Signs } = await bundleHarness();
  const sampleStyles = ['shop', 'square', 'centre', 'clerestory', 'inn', 'nature', 'trading', 'market'];
  const placeholderColors = new Set(['#c69755', '#864930', '#728783', '#bfd3bf']);

  for (const style of sampleStyles) {
    const f = fronts.find((front) => front.style === style && front.depth > 0);
    assert.ok(f, `expected frontage with style ${style}`);
    const scene = new THREE.Scene();
    const signs = new Signs();
    const b = new Front(scene, f.name, 0, 0, 0, 0);
    b.root.updateMatrix();
    const boxes = [];
    const origBox = b.box.bind(b);
    b.box = (x, y, z, w, h, d, color, ...rest) => {
      boxes.push({ x, y, z, w, h, d, color });
      return origBox(x, y, z, w, h, d, color, ...rest);
    };
    storefront(b, signs, f);

    // No horizontal timber course stripe loop (#957e65) or thin full-width wall sheet in z=0..0.021.
    const stripes = boxes.filter(
      (box) =>
        box.color === '#957e65' &&
        box.w >= f.width * 0.8 &&
        box.y >= 0.48 &&
        box.y <= f.height - 0.26 &&
        box.z >= -0.005 &&
        box.z <= 0.025,
    );
    assert.equal(stripes.length, 0, `${f.name} (${style}) must not emit horizontal wall stripes`);

    const wallClashes = boxes.filter((box) => {
      const frontZ = box.z + box.d * 0.5;
      return (
        box.w >= f.width * 0.5 &&
        box.h < f.height * 0.5 &&
        box.y - box.h * 0.5 >= 0.48 &&
        box.y + box.h * 0.5 <= f.height - 0.26 &&
        frontZ > 0.001 &&
        frontZ <= 0.024
      );
    });
    assert.equal(
      wallClashes.length,
      0,
      `${f.name} (${style}) must leave y=0.48..h-0.26 z=0..0.021 clear for siding`,
    );

    // No placeholder coloured boxes inside display() windows (originally z=0.156, d=0.02, w=0.37).
    const placeholders = boxes.filter(
      (box) =>
        placeholderColors.has(box.color) &&
        Math.abs(box.w - 0.37) < 0.02 &&
        Math.abs(box.d - 0.02) < 0.01 &&
        Math.abs(box.z - 0.156) < 0.02,
    );
    assert.equal(placeholders.length, 0, `${f.name} (${style}) must not emit placeholder display boxes`);
  }
});

test('pedestrian walkways under canopies remain unobstructed across upgraded landmarks and shops', async () => {
  const { THREE, fronts, storefront, harbourBuilding, ShopFront, Signs, Model, Obstacles } =
    await bundleHarness();

  const checks = [
    {
      find: (f) => f.style === 'clerestory',
      build: storefront,
      points: [
        [0, 1.3],
        [1.85, 3.3],
        [1.85, 5.1],
      ],
    },
    {
      find: (f) => f.keys[0] === 'salt-spring-books',
      build: storefront,
      points: [
        [-5, 0.75],
        [5, 0.75],
      ],
    },
    {
      find: (f) => f.style === 'deck',
      build: storefront,
      points: [
        [-5, 0.75],
        [5, 0.75],
      ],
    },
    { find: (f) => f.style === 'gallery', build: storefront, points: [[0, 0.75]] },
    { find: (f) => f.keys[0] === 'the-little-coffee-can', build: storefront, points: [[0, 1.8]] },
    {
      find: (f) => f.style === 'harbour',
      build: (b, signs) => harbourBuilding(b, signs),
      points: [
        [-3.4, 1.2],
        [0, 1.2],
        [3.4, 1.2],
      ],
    },
    {
      find: (f) => f.style === 'market',
      build: storefront,
      points: [
        [-11, 2.6],
        [0.5, 0.95],
        [4.0, 0.85],
      ],
    },
    {
      find: (f) => f.style === 'centre',
      build: storefront,
      points: [
        [-6, 1.0],
        [0, 1.0],
        [0, 1.95],
        [6, 1.0],
      ],
    },
    {
      find: (f) => f.style === 'square' && f.width === 28,
      build: storefront,
      points: [
        [-10, 0.95],
        [0, 0.95],
        [10, 0.95],
      ],
    },
    {
      find: (f) => f.keys[0] === 'salt-spring-coffee',
      build: storefront,
      points: [
        [-8, 0.95],
        [0, 0.95],
        [8, 0.95],
      ],
    },
    {
      find: (f) => f.style === 'inn',
      build: storefront,
      points: [
        [-4, 1.25],
        [0, 1.25],
        [4, 1.25],
      ],
    },
  ];

  for (const { find, build, points } of checks) {
    const f = fronts.find(find);
    assert.ok(f);
    const scene = new THREE.Scene();
    const model = new Model();
    const signs = new Signs();
    const b = new ShopFront(scene, { ...f, x: 0, z: 0, angle: 0 }, 0, signs);
    b.root.updateMatrix();
    build(b, signs, f);
    b.finishWalls();
    b.appendTo(model, b.root.matrix);
    scene.remove(b.root);
    model.bake(scene);

    const obstacles = new Obstacles();
    obstacles.collect(scene);
    for (const [px, pz] of points) {
      const footY = obstacles.supportHeight(px, pz, 0);
      assert.ok(
        footY >= 0 && footY <= 0.12,
        `${f.name} apron at (${px},${pz}) should be walkable, got y=${footY}`,
      );
      const hit = obstacles.resolvePedestrian(px, pz, footY, 0.42, 1.75);
      assert.ok(
        Math.hypot(hit.x - px, hit.z - pz) < 0.02,
        `${f.name} walkway under canopy at (${px},${pz}) was blocked -> (${hit.x.toFixed(2)},${hit.z.toFixed(2)})`,
      );
    }
  }
});

test('measured buildings leave shop walkways open, join walls to roofs and keep the camera above them', async () => {
  const { THREE, fronts, Structures, Model, Obstacles, gradeThresholds, decodeGrid, elevation } = await bundleHarness();
  const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
  const town = read('./ganges-osm.json'), survey = read('./ganges-survey.json');
  const grid = decodeGrid(Uint8Array.from(readFileSync(new URL('./terrain.bin', import.meta.url))).buffer);
  gradeThresholds(grid);
  const ground = elevation(grid.axis, grid.heights), obstacles = new Obstacles();
  const model = new Model(), structures = new Structures(model, ground, obstacles, survey.palette);
  const measured = [...survey.buildings.map((b, i) => [town.buildings[i].rings, b]), ...survey.extra.map((b) => [[b.ring], b])];

  // Walls must reach the roof drawn above them, and windows need a wall.
  const roof = [], walls = [], open = [], panes = [], loose = [];
  model.box = () => {};
  model.add = (shape, x, y, z) => panes.push([x, y, z]);
  model.light = (x, y, z) => panes.push([x, y, z]);
  const { triangle, wall } = structures;
  structures.triangle = (a, b, c, ya, yb, yc, colour) => {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) > 1e-6) roof.push([a, b, c, ya, yb, yc, area]);
    triangle.call(structures, a, b, c, ya, yb, yc, colour);
  };
  structures.wall = (a, b, ya, yb, colour, foot, end) => {
    // The fascia follows the roof at both ends. A wall has a level foot.
    if (end === undefined) walls.push([a, b, ya, yb]);
    wall.call(structures, a, b, ya, yb, colour, foot, end);
  };
  const gap = (x, z, y) =>
    Math.min(...roof.map(([a, b, c, ya, yb, yc, area]) => {
      const v = ((x - a[0]) * (c[1] - a[1]) - (z - a[1]) * (c[0] - a[0])) / area;
      const w = ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
      return v > -0.001 && w > -0.001 && v + w < 1.001 ? Math.abs(ya + (yb - ya) * v + (yc - ya) * w - y) : Infinity;
    }));
  for (const [rings, b] of measured) {
    if (b.modelled) continue;
    roof.length = walls.length = panes.length = 0;
    structures.build(rings, b);
    let metres = 0;
    for (const [[x, z], [u, v], from, to] of walls)
      for (const t of [0.1, 0.5, 0.9]) {
        const at = [x + (u - x) * t, z + (v - z) * t, from + (to - from) * t];
        // Beside a step in the roof either height will do.
        const beside = [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].map(([p, q]) => gap(at[0] + p, at[1] + q, at[2]));
        if (Math.min(...beside) > 0.1) metres += Math.hypot(u - x, v - z) / 3;
      }
    for (const [x, y, z] of panes) {
      const hung = walls.some(([[a, b], [c, d], from, to]) => {
        const l = Math.hypot(c - a, d - b), t = ((x - a) * (c - a) + (z - b) * (d - b)) / l;
        return t > -0.01 && t < l + 0.01 && y < Math.max(from, to) && Math.abs((x - a) * (d - b) - (z - b) * (c - a)) / l < 0.05;
      });
      if (!hung) loose.push([x, z].map(Math.round).join());
    }
    if (metres > 1.5) open.push([...b.at.map(Math.round), Math.round(metres)].join());
  }
  assert.deepEqual(open, [], 'walls that miss their roof');
  assert.deepEqual(loose, [], 'windows without a wall');

  const blocked = new Map();
  for (const f of fronts)
    for (let u = 0.5 - f.width / 2; u < f.width / 2; u += 0.5)
      for (const v of [0.95, 1.5, 2, 3]) {
        const x = f.x + u * Math.cos(f.angle) + v * Math.sin(f.angle), z = f.z - u * Math.sin(f.angle) + v * Math.cos(f.angle);
        const hit = obstacles.resolvePedestrian(x, z, ground(x, z), 0.42, 1.75);
        const push = Math.hypot(hit.x - x, hit.z - z);
        if (push > 0.15) blocked.set(f.name, Math.max(push, blocked.get(f.name) ?? 0));
      }
  assert.deepEqual([...blocked], []);
  const scene = new THREE.Scene(), inside = [], stray = new Set();
  structures.finish(scene);
  const { array } = scene.children[0].geometry.attributes.position;
  for (let i = 0; i < array.length; i += 3) {
    const [x, y, z] = array.slice(i, i + 3);
    if (obstacles.height(x, z, 0) < y - 0.001) inside.push([x, y, z].map(Math.round).join());
    // Nothing measured may stand in front of a hand-built shop.
    for (const f of fronts) {
      const c = Math.cos(f.angle), s = Math.sin(f.angle), u = (x - f.x) * c - (z - f.z) * s, v = (x - f.x) * s + (z - f.z) * c;
      if (f.depth > 3 && Math.abs(u) < f.width / 2 - 0.5 && v > 0.5 && v < 5) stray.add(f.name);
    }
  }
  assert.deepEqual([...new Set(inside)], []);
  assert.deepEqual([...stray], []);
});
