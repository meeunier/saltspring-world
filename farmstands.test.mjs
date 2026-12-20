import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { elevation } from './elevation.ts';
import { decodeGrid } from './terrain/grid.ts';
import { islandTerrain } from './island/land.ts';
import { farms, standPose } from './farmstands/layout.ts';

test('farm links resolve to distinct stands on dry terrain with room for the roofs', () => {
  const { axis, heights } = decodeGrid(Uint8Array.from(readFileSync('terrain.bin')).buffer);
  const relief = gunzipSync(readFileSync('island/relief.bin'));
  const { ground } = islandTerrain(Uint8Array.from(relief).buffer, elevation(axis, heights, 'mesh'));
  const keys = new Set();
  for (const stand of farms) {
    assert.match(stand.key, /^farm\/[a-z0-9-]+$/);
    assert.ok(!keys.has(stand.key), stand.key);
    keys.add(stand.key);
    const { x, y, z, angle } = standPose(stand, ground);
    assert.ok(y > 1 && Number.isFinite(angle), stand.name);
    for (const other of farms) {
      if (stand === other) break;
      assert.ok(Math.hypot(x - other.x, z - other.z) >= 4, stand.name + ' / ' + other.name);
    }
  }
});
