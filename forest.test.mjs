import assert from 'node:assert/strict';
import { test } from 'node:test';
import { habitat } from './vegetation/habitat.ts';
import { forestTree } from './vegetation/forest.ts';

const open = () => false;
const sequence =
  (...values) =>
  () => {
    assert.ok(values.length, 'unexpected random draw');
    return values.shift();
  };

test('water and the measured village stay clear without consuming randomness', () => {
  for (const [x, z, h, mask] of [
    [0, 0, 1, open],
    [5000, 0, 5, open],
    [-5, -5, 5, () => true],
  ]) {
    assert.equal(forestTree(x, z, h, mask, sequence()), undefined);
  }
});

test('check the final tree position against the edge of the measured area', () => {
  assert.equal(forestTree(1000, 0, 6, (x) => x > 1001, sequence(0, 0.9, 0.5)), undefined);
});

test('the forest thickens on the hills', () => {
  assert.deepEqual(forestTree(1500, 0, 5, open, sequence(0.7, 0.5, 0.5, 0.5)), { x: 1500, z: 0, height: 20 });
  assert.equal(forestTree(850, 0, 5, open, sequence(0.7)), undefined);
});

test('surveyed trees on outlying trails retain their placement at both distances', async () => {
  const { rolldown } = await import('rolldown');
  const { createCanvas } = await import('@napi-rs/canvas');
  const { compileFunction } = await import('node:vm');
  const build = await rolldown({
    input: '\0survey',
    platform: 'node',
    plugins: [{
      name: 'survey',
      resolveId: id => id === '\0survey' ? id : undefined,
      load: id => id === '\0survey' ? `
        export { plantSurvey } from './vegetation/surveyed';
        export { Model } from './model';
        export { Group } from 'three';
      ` : undefined,
    }],
  });
  try {
    const { output } = await build.generate({ format: 'cjs', codeSplitting: false });
    const mod = { exports: {} };
    compileFunction(output[0].code, ['module', 'exports', 'document'])(mod, mod.exports, {
      createElement: () => createCanvas(1, 1),
    });
    const { Model, Group, plantSurvey } = mod.exports;
    const survey = {
      trees: [1700, -5100, 140, 35, 1, 1900, -5100, 90, 32, 0, 1800, -5100, 120, 30, 1],
      palette: { leaves: ['#426344'], turning: ['#ba8437', '#819152'] },
    };
    function stand(aerial, ground = () => 4) {
      const model = new Model(), group = new Group();
      plantSurvey(model, survey, ground, x => x === 180, () => {}, aerial);
      model.bake(group);
      assert.equal(group.children.length, 2);
      return group.children;
    }
    // Exercise the same trees on flat land, in a hollow, on a rock ledge
    // and on a sunny slope. The wider broadleaf qualifies for the oak form.
    const flat = () => 4;
    for (const [ground, radius] of [
      [flat, 32],
      [(_, z) => 40 + (z + 510) * 0.2, 32],
      [(_, z) => 4 - (z + 510) * 0.25, 32],
      [(_, z) => 40 - (z + 510) * 0.2, 35],
    ]) {
      survey.trees[8] = radius;
      const overview = stand(true, ground);
      for (const tree of stand(false, ground)) {
        assert.ok(tree.isLOD);
        assert.ok(tree.levels[0].object.userData.tree);
        const [near, far] = tree.levels;
        const mesh = near.object;
        assert.equal(mesh.count, 1);
        assert.equal(mesh.instanceMatrix, far.object.instanceMatrix);
        assert.equal(mesh.instanceColor, far.object.instanceColor);
        assert.ok(mesh.geometry.index.count <= (mesh.children.length ? 3300 : 550) * 3);
        const original = overview.find(item => item.geometry === far.object.geometry);
        assert.deepEqual(mesh.instanceMatrix.array, original.instanceMatrix.array);
        if (ground === flat) assert.deepEqual(mesh.instanceColor.array, original.instanceColor.array);
        assert.ok(far.hysteresis > 0 && far.distance > 110);
      }
    }
  } finally {
    await build.close();
  }
});

test('terrain distinguishes rocky shores, sunny slopes, hollows and uplands', () => {
  assert.equal(habitat(0, 0, x => 4 - x * 0.25), 'rock');
  assert.equal(habitat(0, 0, (_, z) => 50 - z * 0.2), 'open');
  assert.equal(habitat(0, 0, (_, z) => 50 + z * 0.2), 'damp');
  assert.equal(habitat(0, 0, (x, z) => 24 + (x*x + z*z) / 300), 'damp');
  assert.equal(habitat(0, 0, () => 70), 'upland');
});
