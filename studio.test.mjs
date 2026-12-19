import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults, examples, patch, preset, skies } from './studio/look.ts';

test('day, sunset and night start with the tour colours and neutral adjustments', () => {
  for (const [phase, sky] of skies.entries()) {
    const look = preset({ phase });
    assert.deepEqual(look, defaults(phase));
    assert.deepEqual(
      [
        look.horizon,
        look.zenith,
        look.water,
        look.sunlight,
        look.skylight,
        look.lamps,
        look.sun,
        look.ambient,
        look.elevation,
      ],
      sky,
    );
    assert.deepEqual(
      [look.rotation, look.clouds, look.haze, look.glow, look.reflections, look.ripples, look.sparkle],
      [0, 0, 1, 1, 1, 1, 1],
    );
  }
});

test('editing and round-tripping a scene preserve its comparison reference', () => {
  for (const sample of examples.values()) {
    const before = JSON.stringify(sample);
    const edited = patch(sample, { haze: 3.42, rotation: -12, sunlight: '#b1AAbf' });
    assert.equal(edited.haze, 3.42);
    assert.equal(JSON.stringify(sample), before);
    assert.deepEqual(preset(JSON.parse(JSON.stringify(edited))), edited);
  }
});

test('reject malformed files and out-of-range controls before applying any fields', () => {
  const base = defaults(1);
  for (const value of [
    null,
    'day',
    [],
    { water: '#fc3' },
    { water: 'red' },
    { sun: NaN },
    { phase: 3 },
    { phase: 0.5 },
    { rotation: Infinity },
    { ripples: -1 },
    { ambient: 2.001 },
    { haze: 1, invalid: true },
    { toString: 'x' },
    JSON.parse('{"__proto__":{"sun":0}}'),
  ]) {
    assert.throws(() => patch(base, value));
    assert.throws(() => preset(value));
  }
  assert.deepEqual(base, defaults(1));
});
