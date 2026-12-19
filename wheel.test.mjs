import assert from 'node:assert/strict';
import test from 'node:test';
import { wheelInput } from './wheel.ts';

test('trackpad pan, shift orbit, pinch and wheel bursts stay distinct', () => {
  const wheel = wheelInput();
  const event = { deltaMode: 0, deltaX: 3, deltaY: 12, timeStamp: 0 };
  const read = (changes, mode = 'auto') => wheel({ ...event, ...changes }, mode, 800);
  assert.deepEqual(read({}), { kind: 'pan', dx: -3, dy: -12 });
  assert.equal(read({ shiftKey: true }).kind, 'orbit');
  assert.equal(read({ ctrlKey: true, deltaY: -15 }, 'pan').factor < 1, true);
  assert.equal(read({ deltaY: 100, deltaX: 0, timeStamp: 50 }).kind, 'pan');
  assert.equal(read({ deltaY: 100, deltaX: 0, timeStamp: 300 }).kind, 'zoom');
  assert.equal(read({ deltaY: 1, deltaX: 0, timeStamp: 310 }).kind, 'zoom');
  assert.equal(read({ deltaMode: 1, deltaY: 3 }).factor, Math.exp(48 * 0.002));
  assert.equal(read({ deltaMode: 2, deltaY: 1 }).factor, Math.exp(0.35));
  assert.equal(read({}, 'zoom').kind, 'zoom');
  assert.equal(read({}, 'pan').kind, 'pan');
});
