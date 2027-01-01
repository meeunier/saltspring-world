import assert from 'node:assert/strict';
import test from 'node:test';
import { mapRenderer } from './gpu/preference.ts';

const classic = { preferGPU: false, spectralWater: true };
const plain = { preferGPU: false, spectralWater: false };
const modern = { preferGPU: true, spectralWater: true };

test('desktop and mobile stay on the first renderer without probing WebGPU', () => {
  for (const userAgent of ['Macintosh', 'Linux; Android 10; K', 'iPhone', 'Windows NT 10.0']) {
    const device = { userAgent, get gpu() { assert.fail('Unexpected GPU probe'); } };
    assert.deepEqual(mapRenderer(device, new URLSearchParams()), classic);
  }
});

test('phones keep the plain water and either water can be requested', () => {
  const choose = (search, phone) => mapRenderer({ gpu: {} }, new URLSearchParams(search), phone);
  assert.deepEqual(choose('', true), plain);
  assert.deepEqual(choose('?water=spectral', true), classic);
  assert.deepEqual(choose('?water=plain', false), plain);
  assert.deepEqual(choose('?webgpu&water=plain', false), modern);
});

test('explicit WebGPU comparisons respect WebGL overrides and devices without WebGPU', () => {
  const choose = (search, gpu = {}) => mapRenderer({ gpu }, new URLSearchParams(search));
  assert.deepEqual(choose('?webgpu'), modern);
  assert.deepEqual(choose('?water=webgpu'), modern);
  assert.deepEqual(choose('?webgl&webgpu'), classic);
  assert.deepEqual(choose('?webgpu&water=webgl'), classic);
  assert.deepEqual(choose('?webgpu', null), classic);
  assert.deepEqual(choose('?water=webgl'), classic);
});
