import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DownloadsService } from './downloads.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

test('search download keeps its selected game and release title', async () => {
  let saved: any;
  const prisma = {
    release: { findFirst: async () => ({ id: 'release-1' }) },
    library: { findUnique: async () => ({ id: 'library-1', platformId: 'platform-1' }), findUniqueOrThrow: async () => ({ id: 'library-1' }) },
    download: { create: async ({ data }: any) => { saved = data; return { id: 'download-1', ...data }; } },
  } as unknown as PrismaService;
  const service = new DownloadsService(prisma);
  (service as any).getClient = async () => ({ addMagnet: async () => {} });
  await service.addFromSearch({ libraryId: 'library-1', gameId: 'game-1', platformId: 'platform-1', title: 'Chosen release', indexerKey: 'indexer', link: 'magnet:?xt=urn:btih:abc' });
  assert.equal(saved.gameId, 'game-1');
  assert.equal(saved.platformId, 'platform-1');
  assert.equal(saved.title, 'Chosen release');
});

test('search download rejects a destination for another platform', async () => {
  const prisma = {
    release: { findFirst: async () => ({ id: 'release-1' }) },
    library: { findUnique: async () => ({ id: 'library-1', platformId: 'platform-2' }) },
  } as unknown as PrismaService;
  const service = new DownloadsService(prisma);
  await assert.rejects(service.addFromSearch({ libraryId: 'library-1', gameId: 'game-1', platformId: 'platform-1', title: 'Chosen release', indexerKey: 'indexer', link: 'magnet:?xt=urn:btih:abc' }), /platform do not match/);
});

test('review assigns imported artifacts to the chosen game before history', async () => {
  let assigned: any;
  let completed: any;
  const prisma = {
    download: {
      findUniqueOrThrow: async () => ({ id: 'download-1', state: 'needs_review', gameId: 'game-1', platformId: 'platform-1', review: { artifactIds: ['artifact-1'], conflictIds: ['artifact-1'] } }),
      update: async ({ data }: any) => { completed = data; return data; },
    },
    release: { findFirstOrThrow: async () => ({ id: 'release-1' }) },
    artifact: { updateMany: async ({ data }: any) => { assigned = data; } },
  } as unknown as PrismaService;
  await new DownloadsService(prisma).resolveReview('download-1', 'selected');
  assert.deepEqual(assigned, { releaseId: 'release-1', matchSource: 'manual' });
  assert.equal(completed.state, 'imported');
  assert.ok(completed.importedAt instanceof Date);
});
