import type { Queue } from 'bullmq';
import { QbitClient } from '@gamearr/adapters';
import { logger, readSettings } from '@gamearr/shared';
import { prisma } from '@gamearr/storage';

export function startWatchQbittorrent(queue: Queue, interval = 10000) {
  async function poll() {
    try {
      const { downloads } = await readSettings();
      const qb = downloads.qbittorrent;
      if (!qb.baseUrl || !qb.username || !qb.password) return;
      const client = new QbitClient({ baseURL: qb.baseUrl, username: qb.username, password: qb.password, category: qb.category });
      const pending = await prisma.download.findMany({ where: { state: { notIn: ['imported', 'needs_review', 'submission_failed'] }, libraryId: { not: null } } });
      if (!pending.length) return;
      for (const torrent of await client.listTorrents()) {
        const tags = torrent.tags?.split(',').map(tag => tag.trim()) ?? [];
        const download = pending.find(d => tags.includes(d.id)) ?? pending.find(d => d.torrentHash === torrent.hash);
        if (!download || torrent.progress < 1 || !torrent.content_path) continue;
        const updated = await prisma.download.updateMany({
          where: { id: download.id, state: { not: 'imported' } },
          data: { state: 'completed', torrentHash: torrent.hash, doneAt: download.doneAt ?? new Date() },
        });
        if (!updated.count) continue;
        await queue.add('import', { downloadId: download.id, name: torrent.name, source: torrent.content_path }, { jobId: download.id });
      }
    } catch (err) {
      logger.error({ err }, 'Download poll failed');
    } finally {
      setTimeout(poll, interval);
    }
  }
  void poll();
}
