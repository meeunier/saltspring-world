import assert from 'node:assert/strict';
import test from 'node:test';
import { spectralWater } from './water/preference.ts';

const choose = (search, phone) => spectralWater(new URLSearchParams(search), phone);

test('phones keep the plain water and either water can be requested', () => {
  assert.equal(choose('', false), true);
  assert.equal(choose('', true), false);
  assert.equal(choose('?water=spectral', true), true);
  assert.equal(choose('?water=plain', false), false);
});

test('links to the retired renderer options open the normal map', () => {
  for (const search of ['?webgpu', '?water=webgpu', '?webgl', '?water=webgl', '?webgl&webgpu'])
    for (const phone of [false, true]) assert.equal(choose(search, phone), choose('', phone), search);
});
