import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { Test as NestTest } from '@nestjs/testing';
import { ManualImportService } from './manual-import.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

test('preview infers a filename match for a recognized ROM', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'manual-import-'));
  const source = path.join(dir, 'Sonic The Hedgehog (USA).nes');
  await fs.writeFile(source, 'fake rom bytes');

  const prismaStub = {
    platform: {
      findMany: async () => [
        { id: 'NES', name: 'NES', extensions: ['.nes'], aliases: [], activeDatFileId: null, libraries: [{ id: 'lib1' }] },
      ],
    },
    datEntry: { findFirst: async () => null },
    game: { findUnique: async () => null, findFirst: async () => ({ id: 'g1', title: 'Sonic The Hedgehog' }) },
    release: { findFirst: async () => null },
  };

  const moduleRef = await NestTest.createTestingModule({
    providers: [ManualImportService, { provide: PrismaService, useValue: prismaStub }],
  }).compile();
  const service = moduleRef.get(ManualImportService);

  const result = await service.preview(dir);
  assert.equal(result.items.length, 1);
  const item = result.items[0];
  assert.equal(item.format, 'nes');
  assert.equal(item.match?.source, 'filename');
  assert.equal(item.match?.gameId, 'g1');
  assert.equal(item.match?.libraryId, 'lib1');
  assert.equal(item.match?.title, 'Sonic The Hedgehog');

  await fs.rm(dir, { recursive: true, force: true });
});

test('preview skips unrecognized files and non-directory input is rejected', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'manual-import-'));
  await fs.writeFile(path.join(dir, 'readme.txt'), 'hello');

  const prismaStub = {
    platform: { findMany: async () => [] },
    datEntry: { findFirst: async () => null },
    game: { findUnique: async () => null, findFirst: async () => null },
    release: { findFirst: async () => null },
  };

  const moduleRef = await NestTest.createTestingModule({
    providers: [ManualImportService, { provide: PrismaService, useValue: prismaStub }],
  }).compile();
  const service = moduleRef.get(ManualImportService);

  const result = await service.preview(dir);
  assert.equal(result.items.length, 0);

  await assert.rejects(() => service.preview(path.join(dir, 'missing-dir')), /accessible/);

  await fs.rm(dir, { recursive: true, force: true });
});