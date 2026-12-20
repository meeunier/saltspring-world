import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { snapshot } from './assets.mjs';
import { launch, measure, serve } from './browser.mjs';
import { blockers, compare, profiles, rounds, routes, summarize } from './compare.mjs';

const [, , reference, onlyRoute, onlyBackend] = process.argv;
if (!reference || resolve(reference) === resolve('dist') ||
    (onlyRoute && !routes.includes(onlyRoute)) || (onlyBackend && !Object.hasOwn(profiles, onlyBackend)))
  throw Error('Usage: npm run perf:bench -- /path/to/accepted/dist [route [webgpu|webgl]]');
const base = snapshot(reference);
const candidate = snapshot('dist');
const out = 'performance.local/' + Date.now();
mkdirSync(out, { recursive: true });
const browser = await launch(false);
const report = {
  clean: !execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim(),
  revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  base: base.digest, candidate: candidate.digest, chrome: browser.version(),
  results: {}, failures: [], complete: false,
};
const save = () => writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
console.log(out, report);
const sites = {};
try {
  sites.base = await serve(base);
  sites.candidate = await serve(candidate);
  for (const backend of onlyBackend ? [onlyBackend] : Object.keys(profiles)) {
    const viewport = profiles[backend];
    for (const route of onlyRoute ? [onlyRoute] : routes) {
      const key = backend + '-' + route;
      const pairs = [];
      let device;
      for (let round = 0; round < rounds; round++) {
        const pair = {};
        for (const arm of round % 2 ? ['candidate', 'base'] : ['base', 'candidate']) {
          const prefix = out + '/' + key + '-' + arm;
          const run = await measure(browser, sites[arm].origin, { route, backend, viewport },
            round === 0 ? prefix + '.png' : undefined);
          writeFileSync(prefix + '-' + round + '.json', JSON.stringify(run));
          const hardware = JSON.stringify([run.renderer, run.adapter]);
          device ??= hardware;
          if (device !== hardware) throw Error('Renderer changed during comparison');
          pair[arm] = summarize(run, backend);
          console.log(key, round, arm, 'mean interval', pair[arm].meanGap.toFixed(2));
        }
        pairs.push(pair);
      }
      const metrics = compare(pairs);
      report.results[key] = { device, viewport, pairs, metrics };
      for (const reason of blockers(metrics)) report.failures.push(key + ' ' + reason);
      console.table(metrics);
      save();
    }
  }
  report.complete = !onlyRoute && !onlyBackend;
  if (report.failures.length) {
    console.error('Regressions or interrupted comparisons:', report.failures);
    process.exitCode = 1;
  }
} finally {
  save();
  await browser.close();
  for (const site of Object.values(sites)) site.close();
}
