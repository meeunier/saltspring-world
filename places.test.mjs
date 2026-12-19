import assert from 'node:assert/strict';
import test from 'node:test';
import { isAntoineSearch } from './businesses.ts';

test('the Places greeting requires the whole name, ignoring case and surrounding spaces', () => {
  for (const query of ['Antoine', 'antoine', '  AnToInE  ']) assert.equal(isAntoineSearch(query), true);
  for (const query of ['', 'antoin', 'antoinex', 'Antoine Meunier', 'Fuel Dock']) assert.equal(isAntoineSearch(query), false);
});
