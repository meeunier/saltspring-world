import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inventory, model, snapshot } from './performance/assets.mjs';
import { violations } from './performance/budgets.mjs';
import { blockers, compare, profiles, routes, summarize } from './performance/compare.mjs';
import { verifyIdentity } from './performance/release.mjs';
import { benchmarkUrl } from './performance/browser.mjs';
import { mapRenderer } from './gpu/preference.ts';

test('each benchmark opens the requested camera and renderer on a WebGPU-capable desktop', () => {
  for (const backend of Object.keys(profiles)) {
    for (const route of routes) {
      const url = new URL(benchmarkUrl('http://localhost', route, backend));
      assert.equal(url.hash, '#' + route);
      assert.equal(mapRenderer({ gpu: {} }, url.searchParams).preferGPU, backend === 'webgpu');
    }
  }
});

test('a changed byte, rename or extra file invalidates the measured build', t => {
  const dir = mkdtempSync(join(tmpdir(), 'map-gate-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const put = value => writeFileSync(join(dir, 'index.html'), value);
  put('aa');
  const hash = () => snapshot(dir).digest;
  const a = hash();
  put('ab');
  assert.notEqual(hash(), a);
  put('aa');
  assert.equal(hash(), a);
  writeFileSync(join(dir, 'a'), '');
  const b = hash();
  assert.notEqual(b, a);
  renameSync(join(dir, 'a'), join(dir, 'b'));
  assert.notEqual(hash(), b);
});

test('count exported indexed and unindexed primitives and reject corrupt geometry', () => {
  const json = Buffer.from(JSON.stringify({
    meshes: [{ primitives: [{ indices: 0 }, { attributes: { POSITION: 1 } }] }],
    accessors: [{ count: 3 }, { count: 6 }],
  }));
  const header = Buffer.alloc(20);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + json.length, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16);
  const bytes = Buffer.concat([header, json]);
  assert.deepEqual(model(bytes), { triangles: 3, primitives: 2, images: [] });
  assert.throws(() => model(bytes.subarray(0, -1)), /Invalid GLB/);
});

test('new assets cannot reuse the large legacy model allowance', () => {
  const check = path => violations({ total: {}, assets: { [path]: { bytes: 2_000_000 } } });
  assert.deepEqual(check('/assets/george-abcdefgh.glb'), []);
  assert.equal(check('/assets/new-cat-abcdefgh.glb').length, 1);
  assert.equal(violations({ total: { jsGzip: 1_500_000 }, assets: {} }).length, 1);
});

test('a lazy chunk promoted into the opening page counts against the entry budget', async () => {
  const files = new Map([['/a.js', Buffer.from('a')], ['/b.js', Buffer.from('b')]]);
  async function scan(extra) {
    files.set('/index.html', Buffer.from('<script src="/a.js"></script>' + extra));
    return (await inventory({ files })).total;
  }
  const before = await scan('');
  const after = await scan('<link rel="modulepreload" href="/b.js">');
  assert(after.entryGzip > before.entryGzip);
  assert.equal(after.jsGzip, before.jsGzip);
});

function run(cpu = 10, width = 3840, interval = 16) {
  return summarize({
    interactive: 120, detail: 1100, gpuReady: 2400, gpuSamples: null,
    rows: Array.from({ length: 120 }, (_, i) =>
      ({ start: i * interval, cpu, draws: 100, width, height: 2160 })),
  }, 'webgpu');
}
const pair = candidate => ({ base: run(), candidate });

test('one noisy pair does not block a release, repeated hitches do even with faster CPU', () => {
  const slow = pair(run(5, 3840, 55));
  const normal = pair(run());
  assert.equal(compare([slow, normal, normal]).gap95.worse, 1);
  const result = compare([slow, normal, slow]);
  assert.equal(result.gap95.worse, 2);
  assert.equal(result.over50.worse, 2);
  assert.equal(result.cpu95.worse, 0);
});

test('a faster result from lowering resolution fails independently', () => {
  const reduced = pair(run(4, 2880));
  const result = compare([pair(run()), reduced, reduced]);
  assert.equal(result.lostPixels.worse, 2);
  assert.equal(result.worstLoss.worse, 2);
});

test('reject missing samples, nonfinite measurements and partial results', () => {
  assert.throws(() => summarize({ rows: [] }, 'webgl'), /sample count/);
  assert.throws(() => run(NaN), /Invalid motion/);
  assert.throws(() => compare([pair(run())]), /Incomplete/);
  const identity = { base: 'a'.repeat(64), candidate: 'b'.repeat(64), revision: 'commit' };
  const report = { ...identity, complete: true, clean: true, failures: [] };
  verifyIdentity(report, identity);
  for (const change of [{ clean: false }, { complete: false }, { candidate: 'stale' }, { revision: 'old' },
    { base: 'other' }, { failures: ['webgl-marina'] }])
    assert.throws(() => verifyIdentity({ ...report, ...change }, identity));
});

test('a GPU regression blocks even when the animation callback gets faster', () => {
  const timed = (cpu, ms) => ({ ...run(cpu), renderPass95: ms });
  const pairs = Array.from({ length: 3 }, () => ({ base: timed(10, 7), candidate: timed(5, 10) }));
  assert.equal(compare(pairs).renderPass95.worse, 3);
  delete pairs[2].candidate.renderPass95;
  assert.throws(() => compare(pairs), /timing support changed/);
});

test('the largest interruption survives medians and p99 in either arm', () => {
  const stalled = { ...run(), maxGap: 1805 };
  const normal = pair(run());
  const result = compare([normal, { base: stalled, candidate: run() }, normal]);
  assert.equal(result.maxGap.base, 16);
  assert.equal(result.maxGap.peak, 1805);
  assert.deepEqual(blockers(result), ['interrupted (>250 ms)']);
});
