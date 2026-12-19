import assert from 'node:assert/strict';
import test from 'node:test';
import { setupMovementHint } from './movement-hint.ts';

test('map tips stay dismissed on the next visit and close even when storage is blocked', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const saved = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
  });
  function visit() {
    const hint = { hidden: true }, close = {};
    setupMovementHint(hint, close, { focus() {} });
    return { hint, close };
  }
  const first = visit();
  assert.equal(first.hint.hidden, false);
  first.close.onclick();
  assert.equal(first.hint.hidden, true);
  assert.equal(visit().hint.hidden, true);

  Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('blocked'); } });
  const blocked = visit();
  assert.equal(blocked.hint.hidden, false);
  blocked.close.onclick();
  assert.equal(blocked.hint.hidden, true);
});
