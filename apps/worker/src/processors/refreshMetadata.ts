import type { Job } from 'bullmq';
import { prisma } from '@gamearr/storage';
import { addActivity } from '@gamearr/shared';
import { enrichGame } from './enrichGame.js';

interface RefreshTarget {
  gameId: string;
  platformId: string;
}

function dedupe(targets: RefreshTarget[]): RefreshTarget[] {
  const seen = new Set<string>();
  const out: RefreshTarget[] = [];
  for (const target of targets) {
    if (seen.has(target.gameId)) continue;
    seen.add(target.gameId);
    out.push(target);
  }
  return out;
}

export async function refreshMetadataProcessor(job: Job<{ targets: RefreshTarget[] }>) {
  const targets = dedupe(job.data.targets ?? []);
  let succeeded = 0;
  let failed = 0;

  for (const target of targets) {
    try {
      const game = await prisma.game.findUnique({ where: { id: target.gameId } });
      if (!game) continue;
      const platform = await prisma.platform.findUnique({ where: { id: target.platformId } });
      if (!platform) continue;
      await enrichGame(game, platform, { overwrite: true });
      succeeded += 1;
      await addActivity({
        type: 'match',
        timestamp: new Date().toISOString(),
        message: `Refreshed metadata for ${game.title}`,
        details: { gameId: game.id, platformId: target.platformId },
      });
    } catch (err: any) {
      failed += 1;
      await addActivity({
        type: 'error',
        timestamp: new Date().toISOString(),
        message: 'Metadata refresh failed',
        details: { gameId: target.gameId, error: err?.message ?? String(err) },
      });
    }
  }

  await addActivity({
    type: 'match',
    timestamp: new Date().toISOString(),
    message: `Metadata refresh complete: ${succeeded} succeeded, ${failed} failed`,
    details: { succeeded, failed },
  });
}

export default refreshMetadataProcessor;