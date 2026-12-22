import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPlatform } from './tgdb.js';

const platforms = [
  { id: 3, name: 'Nintendo 64' },
  { id: 6, name: 'Super Nintendo (SNES)' },
  { id: 7, name: 'Nintendo Entertainment System (NES)' },
];

test('matches configured Nintendo platforms to TGDB names and abbreviations', () => {
  assert.equal(findPlatform(['N64', 'Nintendo 64'], platforms)?.id, 3);
  assert.equal(findPlatform(['NES', 'Nintendo Entertainment System'], platforms)?.id, 7);
  assert.equal(findPlatform(['SNES', 'Super Nintendo Entertainment System'], platforms)?.id, 6);
  assert.equal(findPlatform(['Nintendo Entertainment System'], platforms)?.id, 7);
  assert.equal(findPlatform(['Unknown'], platforms), undefined);
});
