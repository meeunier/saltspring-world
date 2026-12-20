import { strict as assert } from 'node:assert';

export function verifyIdentity(report, { revision, base, candidate }) {
  assert.match(base, /^[a-f0-9]{64}$/, 'Supply the accepted build SHA-256');
  assert.equal(report.complete, true, 'Partial or interrupted benchmark');
  assert.equal(report.clean, true, 'Benchmark ran in a modified checkout');
  assert.equal(report.revision, revision, 'Source revision changed');
  assert.equal(report.base, base, 'Wrong reference build');
  assert.equal(report.candidate, candidate, 'Built files changed');
  assert.deepEqual(report.failures, [], 'Benchmark recorded regressions');
}
