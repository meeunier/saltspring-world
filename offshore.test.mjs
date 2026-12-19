import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { decodeGrid } from './terrain/grid.ts';
import { elevation } from './elevation.ts';
import { field } from './boats/field.ts';
import { docked } from './boats/berths.ts';
import { ketch } from './boats/ketch.ts';
import { pilothouse } from './boats/pilothouse.ts';
import { motorYacht } from './boats/motor-yacht.ts';
import { expedition } from './boats/expedition.ts';
import { sloop } from './boats/sloop.ts';
import { cruiser } from './boats/cruiser.ts';
import { rescueLaunch } from './boats/rescue-launch.ts';
import { trawlerPose } from './boats/grace-point.ts';
import { inPassage } from './passage.ts';

const boats = [ketch, pilothouse, motorYacht, expedition, sloop, cruiser, rescueLaunch];

test('featured boats are fictional offshore displays, separated from the dock fleet and one another', () => {
  const [x, z] = trawlerPose.position;
  const sites = [...boats, { berth: { x, z }, length: 16.61, name: 'Fishing boat' }];
  for (const boat of sites) {
    const { x, z } = boat.berth;
    assert.ok(!inPassage(x, z));
    for (const b of docked) assert.ok(Math.hypot(x-b.x, z-b.z) > 60, boat.name);
    for (const b of field) assert.ok(Math.hypot(x-b.x, z-b.z) > (boat.length+b.length)/2 + 3, boat.name);
    for (const b of sites) if (b !== boat)
      assert.ok(Math.hypot(x-b.berth.x, z-b.berth.z) > (boat.length+b.length)/2 + 5, boat.name);
  }
});

test('all close and intermediate hulls clear the terrain at low tide', async () => {
  const grid = decodeGrid(Uint8Array.from(readFileSync('terrain.bin')).buffer);
  const floor = elevation(grid.axis, grid.heights, 'mesh');
  const loader = new GLTFLoader().register(() => ({ name: 'geometry', loadTexture: async () => new T.Texture() }));
  const p = new T.Vector3();
  for (const boat of boats) {
    for (const url of [boat.mid, boat.full]) {
      const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync(new URL(url))).buffer, '');
      let model = scene;
      if (url === boat.mid && boat.fullFrame === 'stern+X') {
        scene.rotation.y = Math.PI / 2;
        scene.position.x = boat.length / 2;
        model = new T.Group().add(scene);
      }
      boat.place(model);
      model.position.y = -2.65;
      model.updateMatrixWorld();
      let count = 0;
      model.traverse(mesh => {
        if (!mesh.isMesh) return;
        const vertices = mesh.geometry.getAttribute('position');
        count += vertices.count;
        for (let i=0; i<vertices.count; i++) {
          p.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
          assert.ok(p.y > floor(p.x, p.z), boat.name);
        }
      });
      assert.ok(count > 0);
    }
  }
});
