import { marinaBoats } from './boats/berths.ts';
import { extents } from './boats/extents.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { test } from 'node:test';
import { Group, Vector3 } from 'three';
import {
  circuit,
  otterMotion,
  otters,
  waterHeight,
} from './otter-route.ts';
import { groupFrame, groupView, otterView } from './otter-camera.ts';
import { riverOtters } from './river-otter.ts';
import { createWake, lifetime } from './otter-wake.ts';

async function createOtter(parent) {
  const bytes = readFileSync(new URL('./study/river-otter.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    '',
  );
  return riverOtters(parent, () => {}, scene);
}

// The two outer floats and nearby fixtures from marina.ts, in metres.
function onFloat(x, z, x0, z0, dx, dz) {
  const length = Math.hypot(dx, dz);
  const along = ((x - x0) * dx + (z - z0) * dz) / length;
  const across = ((x - x0) * dz - (z - z0) * dx) / length;
  return along >= 0 && along <= length && Math.abs(across) < 2.3;
}

for (const index of otters.keys()) {
  test(`otter ${index + 1} stays on deck and passes the dock fixtures`, () => {
    const p = new Vector3(),
      forward = new Vector3();
    const { r, tilt } = otterView;
    const fixtures = [
      [38.03, 53.94],
      [77.28, 38.33],
      [52.89, 48.9],
      [53.02, 53.51],
      [67.89, 48.48],
      [68.02, 53.09],
      [66.7, 49.91],
      [70.86, 51.88],
      [52.45, 48.75],
    ];
    for (let t = 0; t < circuit; t += 0.02) {
      const { kind, follow, flight } = otterMotion(t, p, forward, index);
      const angle = otterView.angle + follow.angle;
      if (kind === 'run') {
        assert.equal(p.y, 0.712);
        // The nose and tail can extend past the rub rail on takeoff and landing.
        for (const offset of [-0.25, 0, flight ? 0.1 : 0.25]) {
          const x = p.x + forward.x * offset,
            z = p.z + forward.z * offset;
          assert.ok(onFloat(x, z, -37, 54, 106, -3) || onFloat(x, z, 69, 51, 18, -38), 'off deck at ' + t);
        }
      }
      for (const [x, z] of fixtures) {
        assert.ok(Math.hypot(x - p.x, z - p.z) > 0.55);
        if (index !== 0) continue;
        const dx = x - p.x - follow.dx,
          dz = z - p.z - follow.dz;
        const along = dx * Math.sin(angle) + dz * Math.cos(angle);
        const d = Math.max(0, Math.min((r + follow.pullback) * Math.cos(tilt), along));
        assert.ok(Math.hypot(dx - d * Math.sin(angle), dz - d * Math.cos(angle)) > 0.35, 'blocked at ' + t);
      }
    }
  });
}

test('the otter pauses, bounds, returns to the start and rises with the floats', async () => {
  const floats = new Group();
  const otter = await createOtter(floats);
  const model = floats.getObjectByName('River otter');
  const start = otter.move(0).clone();
  assert.ok(otter.move(0.5).equals(start));
  assert.ok(otter.move(4).distanceTo(start) > 6);
  assert.ok(otter.move(circuit).distanceTo(start) < 1e-6);
  for (const tide of [-2.65, 0.55]) {
    floats.position.y = tide;
    otter.animate(circuit, start);
    assert.equal(model.getWorldPosition(new Vector3()).y, tide + 0.712);
    assert.ok(model.visible);
  }
  otter.animate(circuit, new Vector3(0, 0, 500));
  assert.ok(!model.visible);
});

for (const index of otters.keys()) {
  test(`otter ${index + 1} clears both hulls through two jumps, dives, swims and climbs`, () => {
    const p = new Vector3(),
      heading = new Vector3(),
      previous = new Vector3();
    const sequence = [];
    let surfaced = 0,
      submerged = 0;
    for (let i = 0; i < circuit * 50; i++) {
      const t = i / 50;
      const m = otterMotion(t, p, heading, index);
      if (sequence.at(-1) !== m.kind) sequence.push(m.kind);
      if (i) assert.ok(p.distanceTo(previous) < 0.12, 'discontinuity at ' + t);
      previous.copy(p);
      if (m.kind === 'jump' && m.time > 0.12 && m.time < 0.26) assert.ok(p.y > 0.85);
      if (m.kind !== 'swim') continue;
      const level = waterHeight(p.x, p.z, t);
      if (m.time > 0.6) {
        assert.ok(Math.abs(p.y + 0.229 - level) < 0.01);
        surfaced++;
      } else if (p.y + 0.36 < level) submerged++;
      assert.ok(!onFloat(p.x, p.z, -37, 54, 106, -3) && !onFloat(p.x, p.z, 69, 51, 18, -38));
      for (const { x, z, yaw, key } of marinaBoats) {
        const [bow, stern, beam] = extents[key];
        const lateral = Math.abs((p.x - x) * Math.cos(yaw) - (p.z - z) * Math.sin(yaw));
        const longitudinal = (p.x - x) * Math.sin(yaw) + (p.z - z) * Math.cos(yaw);
        const clearance = Math.hypot(Math.max(0, lateral - beam), Math.max(0, longitudinal - bow, -stern - longitudinal));
        assert.ok(clearance > 1, 'too close to ' + key + ' at ' + t);
      }
    }
    assert.ok(surfaced > 1000 && submerged > 10);
    assert.deepEqual(sequence, ['run', 'jump', 'swim', 'climb', 'run', 'jump', 'swim', 'climb', 'run']);
  });
}

test('the swimmer and its mirror use the active wave sampler', async () => {
  const trio = await createOtter(new Group());
  const surface = (x, z) => 0.04 * Math.sin(x + z);
  const p = trio.move(17, surface);
  trio.animate(17, p);
  const { jaw } = trio.wakes[0];
  assert.ok(Math.abs(p.y + 0.229 - surface(p.x, p.z)) < 0.01);
  assert.equal(jaw.y, surface(jaw.x, jaw.z));
  assert.equal(trio.mirror(p, 0), jaw.y);
  assert.equal(trio.mirror(p.clone().addScalar(12), 0), 0);
});

test('the wake and waterline move with the otter at both tide limits', async () => {
  const floats = new Group();
  const otter = await createOtter(floats);
  for (const tide of [-2.65, 0.55]) {
    floats.position.y = tide;
    for (const t of [12, 70]) {
      const position = otter.move(t);
      otter.animate(t, position);
      const level = tide + waterHeight(position.x, position.z, t);
      const root = floats.getObjectByName('River otter').getWorldPosition(new Vector3());
      assert.ok(Math.abs(root.y + 0.229 - level) < 0.01);
      assert.equal(otter.wakes[0].impact.w, 1);
      assert.equal(otter.wakes[0].swimmer.x, root.x);
      assert.equal(otter.wakes[0].swimmer.y, root.z);
    }
  }
});

test('the exported skin, guard hairs and nose follow the pose through both dives', async () => {
  const floats = new Group();
  const otter = await createOtter(floats);
  const skin = floats.getObjectByName('Pelt');
  const nose = floats.getObjectByName('Rhinarium');
  assert.equal(skin.skeleton.bones.length, 22);
  for (const t of [0, 1.97, 2.165, 7.91, 12, 33.7, 57.9, 70, 117, circuit]) {
    const position = otter.move(t);
    otter.animate(t, position);
    floats.updateMatrixWorld(true);
    const hair = floats.getObjectByName('Guard hairs');
    assert.equal(hair.skeleton, skin.skeleton);
    assert.ok(hair.visible);
    const state = otterMotion(t, new Vector3(), new Vector3());
    assert.equal(hair.morphTargetInfluences[0], state.wet);
    for (const mesh of [skin, nose, hair]) {
      mesh.skeleton.update();
      mesh.computeBoundingBox();
      const { min, max } = mesh.boundingBox;
      assert.ok(
        min.x > -0.93 && max.x < 0.61 && min.y > -0.12 && max.y < 0.5 && min.z > -0.24 && max.z < 0.24,
        mesh.name + ' at ' + t + ' ' + JSON.stringify(mesh.boundingBox),
      );
    }
    assert.ok(nose.boundingBox.max.x > 0.4);
    if (state.kind === 'run') assert.ok(Math.abs(skin.boundingBox.min.y) < 0.025);
    if (state.kind === 'swim')
      assert.ok(nose.boundingBox.max.y + position.y > waterHeight(position.x, position.z, t));
    otter.animate(t, position.clone().addScalar(12));
    assert.ok(!hair.visible);
  }
});

test('the front paws hold their position on the float during each pull up', async () => {
  const floats = new Group();
  const otter = await createOtter(floats);
  for (const start of [33.86, 122.49]) {
    const paws = ['ForePawL', 'ForePawR'].map((name) => floats.getObjectByName(name));
    let first;
    for (const t of [start, start + 0.05, start + 0.1]) {
      otter.animate(t, otter.move(t));
      const positions = paws.map((paw) => paw.getWorldPosition(new Vector3()));
      first ??= positions;
      positions.forEach((p, i) => {
        assert.ok(Math.abs(p.y - 0.844) < 0.001);
        assert.ok(p.distanceTo(first[i]) < 0.001);
      });
    }
  }
});

test('the three animals have separate poses, coats and wakes while sharing the hair geometry', async () => {
  const floats = new Group();
  const trio = await createOtter(floats);
  trio.animate(0, trio.move(0));
  const animals = floats.children.filter((o) => o.name.startsWith('River otter'));
  assert.equal(animals.length, 3);
  const hair = animals.map((o) => o.getObjectByName('Guard hairs'));
  assert.equal(new Set(hair.map((h) => h.skeleton)).size, 3);
  assert.equal(new Set(hair.map((h) => h.material)).size, 3);
  assert.equal(new Set(hair.map((h) => h.geometry)).size, 1);
  trio.animate(8.7, trio.move(8.7));
  assert.deepEqual(
    hair.map((h) => h.morphTargetInfluences[0]),
    [1, 0, 1],
  );
  for (const tide of [-2.65, 0.55]) {
    floats.position.y = tide;
    trio.animate(17, trio.move(17));
    assert.equal(trio.wakes.length, 3);
    for (const [i, { jaw, impact, swimmer }] of trio.wakes.entries()) {
      assert.equal(impact.w, 1);
      assert.equal(swimmer.x, trio.positions[i].x);
      assert.equal(swimmer.y, trio.positions[i].z);
      assert.equal(jaw.y, waterHeight(jaw.x, jaw.z, 17));
      assert.ok(Math.hypot(jaw.x - swimmer.x, jaw.z - swimmer.y) > 0.4);
    }
  }
});

test('the bodies stay apart and the group view contains all three throughout a lap', () => {
  const positions = otters.map(() => new Vector3()),
    directions = positions.map((v) => v.clone());
  const { angle, tilt } = groupView;
  for (let t = 0; t < circuit; t += 0.025) {
    for (const i of otters.keys()) otterMotion(t, positions[i], directions[i], i);
    for (const i of otters.keys())
      for (let j = 0; j < i; j++) {
        if (positions[i].distanceTo(positions[j]) > 1.7) continue;
        for (let a = -0.75; a <= 0.51; a += 0.07)
          for (let b = -0.75; b <= 0.51; b += 0.07) {
            const dx = positions[i].x + a * directions[i].x - positions[j].x - b * directions[j].x;
            const dz = positions[i].z + a * directions[i].z - positions[j].z - b * directions[j].z;
            assert.ok(Math.hypot(dx, dz) > 0.25, 'overlap at ' + t);
          }
      }
    for (const aspect of [390 / 844, 1.6]) {
      const { centre, radius, pitch } = groupFrame(positions, angle, tilt, aspect, 44);
      const fov = Math.tan((22 * Math.PI) / 180) / Math.min(1, aspect * 0.91);
      for (const p of positions) {
        const x = p.x - centre.x,
          y = p.y + 0.17 - centre.y,
          z = p.z - centre.z;
        const d = x * Math.sin(angle) + z * Math.cos(angle);
        const halfHeight = (radius - d * Math.cos(pitch) - y * Math.sin(pitch)) * fov;
        assert.ok(Math.abs(x * Math.cos(angle) - z * Math.sin(angle)) + 0.75 < halfHeight * aspect);
        assert.ok(Math.abs(y * Math.cos(pitch) - d * Math.sin(pitch)) + 0.46 < halfHeight);
      }
    }
  }
});

test('bow waves trace the recent curved track, independently of render cadence', async () => {
  const group = await createOtter(new Group());
  const at = (t) => {
    group.animate(t, group.move(t));
    return group.wakes[0];
  };
  const t = 14.3;
  const { jaw, trail, swimmer } = at(t);
  const snapshots = trail.map((p) => p.toArray());
  assert.equal(trail[0].x, jaw.x);
  assert.equal(trail[0].y, jaw.z);
  const oldest = trail.at(-1);
  const cross = (oldest.x - jaw.x) * swimmer.w - (oldest.y - jaw.z) * swimmer.z;
  assert.ok(Math.abs(cross) > 0.5, 'the trail needs to bend at this turn');
  for (const sample of trail.slice(2)) {
    const p = new Vector3(),
      heading = new Vector3();
    otterMotion(t - sample.z, p, heading);
    p.addScaledVector(heading, 0.45);
    assert.ok(Math.hypot(p.x - sample.x, p.z - sample.y) < 1e-6);
  }
  at(72);
  at(0);
  assert.deepEqual(
    at(t).trail.map((p) => p.toArray()),
    snapshots,
  );
});

test('hind-paw waves stay at alternating stroke locations as the animals move on', async () => {
  const group = await createOtter(new Group());
  group.animate(17, group.move(17));
  const previous = group.wakes.map((w) => w.kicks[1].clone());
  group.animate(17.36, group.move(17.36));
  for (const [i, wake] of group.wakes.entries()) {
    const impulse = previous[i];
    const sample = wake.kicks.find((k) => Math.hypot(k.x - impulse.x, k.y - impulse.y) < 1e-6);
    assert.ok(sample);
    assert.ok(Math.abs(sample.z - impulse.z - 0.36) < 1e-6);
    assert.ok(Math.abs(sample.w) < Math.abs(impulse.w));
    assert.ok(wake.kicks[1].w * wake.kicks[2].w < 0);
  }
});

test('each swim leaves fading ripples at the float after the otter climbs out', () => {
  for (const i of otters.keys()) {
    const wake = createWake();
    const p = new Vector3(),
      d = new Vector3();
    let exits = 0,
      last = '';
    for (let t = 0; t < circuit; t += 0.05) {
      const state = otterMotion(t, p, d, i);
      if (state.kind === 'climb' && last === 'swim') {
        exits++;
        const exit = t - state.time;
        function trace(elapsed) {
          const seconds = exit + elapsed;
          wake.trace(otterMotion(seconds, p, d, i).track, seconds);
          return wake.trail[0].clone();
        }
        const a = trace(1.1),
          b = trace(2.4);
        assert.ok(a.w > b.w && b.w > 0);
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-5);
        assert.ok(Math.hypot(a.x - p.x, a.y - p.z) > 0.5);
        trace(lifetime + 0.02);
        assert.ok(wake.bounds.x > wake.bounds.z);
      }
      last = state.kind;
    }
    assert.equal(exits, 2);
  }
});
