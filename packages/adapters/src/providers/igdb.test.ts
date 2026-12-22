import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolvePlatformId } from './igdb.js';

test('uses IGDB IDs for configured platforms without confusing RAWG IDs', () => {
  assert.equal(resolvePlatformId('igdb:18'), 18);
  assert.equal(resolvePlatformId('igdb:19'), 19);
  assert.equal(resolvePlatformId('igdb:4'), 4);
  assert.equal(resolvePlatformId('igdb:29'), 29);
});
