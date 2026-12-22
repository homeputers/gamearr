import { Injectable, Inject, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { QbitClient } from '@gamearr/adapters';
import { getIndexer } from '@gamearr/domain';
import { readSettings } from '@gamearr/shared';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class DownloadsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async getClient() {
    const settings = await readSettings();
    const qb = settings.downloads.qbittorrent;
    if (!qb.baseUrl || !qb.username || !qb.password) {
      throw new Error('qbittorrent not configured');
    }
    return new QbitClient({
      baseURL: qb.baseUrl,
      username: qb.username,
      password: qb.password,
      category: qb.category,
    });
  }

  async addMagnet(
    magnet: string,
    libraryId: string,
    category?: string,
    extra: Record<string, unknown> = {},
    association?: { gameId: string; platformId: string; title: string },
  ) {
    const client = await this.getClient();
    await this.prisma.library.findUniqueOrThrow({ where: { id: libraryId } });
    const hashMatch = magnet.match(/btih:([^&]+)/i);
    const hash = hashMatch ? hashMatch[1] : undefined;
    const download = await this.prisma.download.create({
      data: {
        state: 'queued', libraryId, torrentHash: hash?.toLowerCase(),
        client: 'qbit',
        payload: { magnet, hash, category, ...extra },
        gameId: association?.gameId, platformId: association?.platformId, title: association?.title,
      },
    });
    try {
      await client.addMagnet(magnet, { category, tag: download.id });
    } catch (error) {
      await this.prisma.download.update({ where: { id: download.id }, data: { state: 'submission_failed' } });
      throw error;
    }
    return { id: download.id, state: download.state, libraryId };
  }

  async addFromSearch(opts: {
    libraryId: string;
    indexerKey: string;
    id?: string;
    link?: string;
    category?: string;
    gameId?: string;
    platformId?: string;
    title?: string;
  }) {
    const { indexerKey, id, link, category } = opts;
    let url = link;
    if (!url || !url.startsWith('magnet:')) {
      const indexer = getIndexer(indexerKey);
      if (!indexer) {
        throw new Error('Indexer not found');
      }
      if (!id) {
        throw new Error('id required');
      }
      if (!indexer.getById) {
        throw new Error('Indexer does not support getById');
      }
      const res = await indexer.getById(id);
      if (!res) {
        throw new Error('Result not found');
      }
      if (res.link) {
        url = res.link;
      } else if (res.infoHash) {
        url = `magnet:?xt=urn:btih:${res.infoHash}`;
      }
    }
    if (!url) {
      throw new Error('No download link available');
    }
    let association: { gameId: string; platformId: string; title: string } | undefined;
    if (opts.gameId || opts.platformId) {
      if (!opts.gameId || !opts.platformId || !opts.title) throw new BadRequestException('Game, platform and title are required');
      const [release, library] = await Promise.all([
        this.prisma.release.findFirst({ where: { gameId: opts.gameId, platformId: opts.platformId } }),
        this.prisma.library.findUnique({ where: { id: opts.libraryId } }),
      ]);
      if (!release || library?.platformId !== opts.platformId) throw new BadRequestException('Game and destination platform do not match');
      association = { gameId: opts.gameId, platformId: opts.platformId, title: opts.title };
    }
    return this.addMagnet(url, opts.libraryId, category, { indexerKey, id }, association);
  }

  async setDestination(id: string, libraryId: string) {
    await this.prisma.library.findUniqueOrThrow({ where: { id: libraryId } });
    return this.prisma.download.update({ where: { id, libraryId: null }, data: { libraryId }, select: { id: true, libraryId: true } });
  }

  async list() {
    const torrents = await this.getClient().then(client => client.listTorrents()).catch(() => []);
    const downloads = await this.prisma.download.findMany({ include: { game: true } });
    const reviewIds = downloads.flatMap(d => ((d.review as { conflictIds?: string[] } | null)?.conflictIds ?? []));
    const reviewArtifacts = reviewIds.length ? await this.prisma.artifact.findMany({ where: { id: { in: reviewIds } }, include: { release: { include: { game: true } } } }) : [];
    const reviewGames = new Map(reviewArtifacts.map(artifact => [artifact.id, artifact.release?.game.title ?? 'Unknown game']));
    const map = new Map(torrents.map((t) => [t.hash, t]));
    return downloads.map((d: any) => {
      const payload = (d.payload as any) || {};
      const torrent = map.get(d.torrentHash ?? payload.hash) ?? torrents.find(t => t.tags?.split(',').some(tag => tag.trim() === d.id));
      return {
        id: d.id,
        client: d.client,
        state: !d.libraryId ? 'needs_destination' : d.state === 'queued' ? torrent?.state ?? d.state : d.state,
        hash: d.torrentHash ?? payload.hash,
        name: torrent?.name ?? d.title,
        title: d.title, gameId: d.gameId, platformId: d.platformId, gameTitle: d.game?.title,
        importedAt: d.importedAt, review: d.review,
        detectedGames: [...new Set(((d.review as { conflictIds?: string[] } | null)?.conflictIds ?? []).map(artifactId => reviewGames.get(artifactId) ?? 'Unknown game'))],
        progress: torrent?.progress,
        dlspeed: torrent?.dlspeed,
        eta: torrent?.eta,
      };
    });
  }

  async resolveReview(id: string, choice: 'selected' | 'detected') {
    const download = await this.prisma.download.findUniqueOrThrow({ where: { id } });
    if (download.state !== 'needs_review' || !download.gameId || !download.platformId) throw new BadRequestException('Download has no pending review');
    const review = download.review as { artifactIds?: string[]; conflictIds?: string[] } | null;
    const artifactIds = review?.artifactIds ?? [];
    if (choice === 'selected') {
      const release = await this.prisma.release.findFirstOrThrow({ where: { gameId: download.gameId, platformId: download.platformId } });
      await this.prisma.artifact.updateMany({ where: { id: { in: artifactIds } }, data: { releaseId: release.id, matchSource: 'manual' } });
    } else {
      const conflictIds = new Set(review?.conflictIds ?? []);
      const release = await this.prisma.release.findFirstOrThrow({ where: { gameId: download.gameId, platformId: download.platformId } });
      await this.prisma.artifact.updateMany({ where: { id: { in: artifactIds.filter(artifactId => !conflictIds.has(artifactId)) } }, data: { releaseId: release.id, matchSource: 'manual' } });
    }
    return this.prisma.download.update({ where: { id }, data: { state: 'imported', importedAt: new Date(), review: choice === 'selected' ? Prisma.JsonNull : { ...review, resolvedChoice: 'detected' } } });
  }

  async pause(id: string) {
    const existing = await this.prisma.download.findUnique({ where: { id } });
    if (!existing) return null;
    if (['needs_review', 'imported'].includes(existing.state)) throw new BadRequestException('Download is no longer active');
    const payload = (existing.payload as any) || {};
    const hash = (existing.torrentHash ?? payload.hash) as string | undefined;
    if (hash) {
      try {
        const client = await this.getClient();
        await client.pauseTorrent(hash);
      } catch {
        // ignore errors from download client
      }
    }
    await this.prisma.download.update({ where: { id }, data: { state: 'paused' } });
    return { status: 'paused' };
  }

  async resume(id: string) {
    const existing = await this.prisma.download.findUnique({ where: { id } });
    if (!existing) return null;
    if (['needs_review', 'imported'].includes(existing.state)) throw new BadRequestException('Download is no longer active');
    const payload = (existing.payload as any) || {};
    const hash = (existing.torrentHash ?? payload.hash) as string | undefined;
    if (hash) {
      try {
        const client = await this.getClient();
        await client.resumeTorrent(hash);
      } catch {
        // ignore errors from download client
      }
    }
    await this.prisma.download.update({ where: { id }, data: { state: 'queued' } });
    return { status: 'resumed' };
  }

  async remove(id: string) {
    const existing = await this.prisma.download.findUnique({ where: { id } });
    if (!existing) return null;
    if (['needs_review', 'imported'].includes(existing.state)) throw new BadRequestException('Resolve the import before removing this download');
    const payload = (existing.payload as any) || {};
    const hash = (existing.torrentHash ?? payload.hash) as string | undefined;
    if (hash) {
      try {
        const client = await this.getClient();
        await client.removeTorrent(hash);
      } catch {
        // ignore errors from download client
      }
    }
    await this.prisma.download.delete({ where: { id } });
    return { status: 'removed' };
  }

  async test(opts?: {
    baseUrl?: string;
    username?: string;
    password?: string;
    category?: string;
  }) {
    try {
      let client: QbitClient;
      if (opts?.baseUrl && opts?.username && opts?.password) {
        client = new QbitClient({
          baseURL: opts.baseUrl,
          username: opts.username,
          password: opts.password,
          category: opts.category,
        });
      } else {
        client = await this.getClient();
      }
      await client.listTorrents();
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err.message };
    }
  }
}
