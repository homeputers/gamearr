import type { Job } from 'bullmq';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { prisma } from '@gamearr/storage';
import { readSettings, addActivity } from '@gamearr/shared';
import { renderTemplate } from '@gamearr/domain';
import { enrichGame } from './enrichGame.js';
import { scanProcessor } from './scan.js';

interface ManualImportItem {
  sourcePath: string;
  libraryId: string;
  gameId?: string;
  title?: string;
  provider?: string;
  providerId?: string;
  year?: number;
  coverUrl?: string;
  region?: string;
}

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function slug(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '-');
}

async function importOne(item: ManualImportItem, template: string) {
  const library = await prisma.library.findUnique({
    where: { id: item.libraryId },
    include: { platform: true },
  });
  if (!library) throw new Error('Library not found');

  let game;
  if (item.gameId) {
    game = await prisma.game.findUnique({ where: { id: item.gameId } });
    if (!game) throw new Error('Game not found');
  } else {
    const title = (item.title ?? '').trim();
    if (!title) throw new Error('Item has no gameId or title');
    if (item.provider && item.providerId) {
      game = await prisma.game.upsert({
        where: { provider_providerId: { provider: item.provider, providerId: item.providerId } },
        create: { title, provider: item.provider, providerId: item.providerId, year: item.year, coverUrl: item.coverUrl },
        update: { title, year: item.year ?? undefined, coverUrl: item.coverUrl ?? undefined },
      });
    } else {
      const providerId = slug(title);
      game = await prisma.game.upsert({
        where: { provider_providerId: { provider: 'manual', providerId } },
        create: { title, provider: 'manual', providerId, year: item.year, coverUrl: item.coverUrl },
        update: { title, year: item.year ?? undefined, coverUrl: item.coverUrl ?? undefined },
      });
    }
  }

  game = await enrichGame(game, library.platform);

  const region = item.region ?? null;
  let release = await prisma.release.findFirst({
    where: { gameId: game.id, platformId: library.platformId, region },
  });
  if (!release) {
    release = await prisma.release.create({
      data: { gameId: game.id, platformId: library.platformId, region: item.region },
    });
  }

  const ext = path.extname(item.sourcePath);
  const format = ext ? ext.slice(1).toLowerCase() : null;
  const ctx = {
    game: game.title,
    platform: library.platform.name,
    disc: '',
    ext,
    region: item.region ?? '',
    year: game.year ?? '',
  } as Record<string, unknown>;
  let base = renderTemplate(ctx, template);
  if (item.region && !base.toLowerCase().includes(item.region.toLowerCase())) {
    base += ` (${item.region})`;
  }

  const extLower = ext.toLowerCase();
  let name = base + extLower;
  let rel = name;
  let counter = 1;
  let dest = path.join(library.path, rel);
  while (await exists(dest)) {
    rel = `${base} (${counter})${extLower}`;
    dest = path.join(library.path, rel);
    counter += 1;
  }

  await fs.mkdir(library.path, { recursive: true });
  try {
    await fs.rename(item.sourcePath, dest);
  } catch (err: any) {
    if (err?.code === 'EXDEV') {
      await fs.copyFile(item.sourcePath, dest);
      await fs.unlink(item.sourcePath);
    } else {
      throw err;
    }
  }

  if (format === 'zip' && !library.platform.extensions.includes('.zip')) {
    await prisma.platform.update({
      where: { id: library.platformId },
      data: { extensions: [...library.platform.extensions, '.zip'] },
    });
  }

  const size = (await fs.stat(dest)).size;
  await prisma.artifact.upsert({
    where: { libraryId_path: { libraryId: library.id, path: rel } },
    create: { libraryId: library.id, path: rel, size: BigInt(size), format, matchSource: 'manual', releaseId: release.id },
    update: { size: BigInt(size), format, matchSource: 'manual', releaseId: release.id, available: true },
  });

  return { libraryId: library.id, gameId: game.id, title: game.title, region: item.region, path: rel };
}

export async function manualImportProcessor(job: Job<{ items: ManualImportItem[] }>) {
  const settings = await readSettings();
  const template = settings.organizeTemplate;
  const affected = new Set<string>();
  let succeeded = 0;
  let failed = 0;

  for (const item of job.data.items) {
    try {
      const result = await importOne(item, template);
      affected.add(result.libraryId);
      succeeded += 1;
      await addActivity({
        type: 'import',
        timestamp: new Date().toISOString(),
        message: `Imported ${path.basename(item.sourcePath)} as ${result.title}`,
        details: { file: result.path, game: result.title, region: result.region },
      });
    } catch (err: any) {
      failed += 1;
      await addActivity({
        type: 'error',
        timestamp: new Date().toISOString(),
        message: `Manual import failed for ${path.basename(item.sourcePath)}`,
        details: { file: item.sourcePath, error: err?.message ?? String(err) },
      });
    }
  }

  for (const libraryId of affected) {
    await scanProcessor({ data: { libraryId } });
  }

  await addActivity({
    type: 'import',
    timestamp: new Date().toISOString(),
    message: `Manual import complete: ${succeeded} succeeded, ${failed} failed`,
    details: { succeeded, failed },
  });
}

export default manualImportProcessor;