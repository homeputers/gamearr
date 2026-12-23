import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ArtifactsService } from './artifacts.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { config } from '@gamearr/shared';
import { NotFoundException, ForbiddenException } from '@nestjs/common';

test('streams an artifact inside the library root', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'artifacts-test-'));
  const libDir = path.join(root, 'lib');
  await mkdir(libDir, { recursive: true });
  await writeFile(path.join(libDir, 'game.nes'), 'ROM');

  const original = config.paths.libRoot;
  config.paths.libRoot = libDir;
  try {
    const prisma = {
      artifact: { findUnique: async () => ({ id: 'a1', path: 'game.nes', available: true, library: { path: libDir } }) },
    } as unknown as PrismaService;
    const result = await new ArtifactsService(prisma).getRom('a1');
    assert.equal(result.filename, 'game.nes');
    assert.equal(result.size, 3);
  } finally {
    config.paths.libRoot = original;
  }
});

test('rejects an artifact resolved outside the library root', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'artifacts-test-'));
  const libDir = path.join(root, 'lib');
  const outsideDir = path.join(root, 'outside');
  await mkdir(libDir, { recursive: true });
  await mkdir(outsideDir, { recursive: true });
  await writeFile(path.join(outsideDir, 'game.nes'), 'ROM');

  const original = config.paths.libRoot;
  config.paths.libRoot = libDir;
  try {
    const prisma = {
      artifact: { findUnique: async () => ({ id: 'a1', path: '../outside/game.nes', available: true, library: { path: libDir } }) },
    } as unknown as PrismaService;
    await assert.rejects(() => new ArtifactsService(prisma).getRom('a1'), ForbiddenException);
  } finally {
    config.paths.libRoot = original;
  }
});

test('rejects a missing artifact', async () => {
  const prisma = {
    artifact: { findUnique: async () => null },
  } as unknown as PrismaService;
  await assert.rejects(() => new ArtifactsService(prisma).getRom('nope'), NotFoundException);
});