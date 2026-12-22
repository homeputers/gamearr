import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GameService } from './game.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

test('lists a game before files arrive and groups its releases by platform', async () => {
  const game = { id: 'game-1', title: 'Example', provider: 'tgdb', providerId: '42', year: 1995, coverUrl: null, description: null };
  const releases = [
    { id: 'release-1', gameId: game.id, game, platformId: 'platform-1', region: null, language: null, artifacts: [] },
    { id: 'release-2', gameId: game.id, game, platformId: 'platform-1', region: 'USA', language: null, artifacts: [
      { id: 'artifact-1', path: '/library/example.rom', available: true, matchSource: 'dat', library: { platformId: 'platform-1' } },
    ] },
  ];
  const prisma = {
    release: { findMany: async () => releases },
    platform: { findMany: async () => [{ id: 'platform-1', name: 'Example Console' }] },
  } as unknown as PrismaService;
  const service = new GameService(prisma);
  const entries = await service.findAll({ platforms: ['platform-1'] });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'game-1:platform-1');
  assert.equal(entries[0].releases.length, 2);
  assert.equal(entries[0].available, true);
});

test('keeps a metadata-only game in the library list', async () => {
  const prisma = {
    release: { findMany: async () => [{
      id: 'release-1', gameId: 'game-1', platformId: 'platform-1', region: null, language: null,
      game: { id: 'game-1', title: 'New Game', provider: 'tgdb', providerId: '42', year: 2001, coverUrl: null, description: null },
      artifacts: [],
    }] },
    platform: { findMany: async () => [{ id: 'platform-1', name: 'Console' }] },
  } as unknown as PrismaService;
  const entries = await new GameService(prisma).findAll({});
  assert.equal(entries.length, 1);
  assert.equal(entries[0].available, false);
  assert.equal(entries[0].title, 'New Game');
});

test('hides multi-track members while keeping the descriptor game', async () => {
  const release = (id: string, title: string, format: string, multiPartGroup: string) => ({
    id, gameId: id, platformId: 'platform-1', region: null, language: null,
    game: { id, title, provider: 'file', providerId: id, year: null, coverUrl: null, description: null },
    artifacts: [{ id, path: `${title}.${format}`, available: true, matchSource: 'filename',
      format, multiPartGroup, library: { platformId: 'platform-1' } }],
  });
  const prisma = {
    release: { findMany: async () => [release('cue', 'Game', 'cue', 'Game'), release('bin', 'Track', 'bin', 'Game')] },
    platform: { findMany: async () => [{ id: 'platform-1', name: 'Console' }] },
  } as unknown as PrismaService;
  const entries = await new GameService(prisma).findAll({});
  assert.deepEqual(entries.map((entry) => entry.title), ['Game']);
});
