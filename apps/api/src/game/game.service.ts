import { Injectable, Inject, BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pickWinner } from '@gamearr/domain';
import { rawg, igdb, searchGameMetadata, type MetadataProvider } from '@gamearr/adapters';
import { config } from '@gamearr/shared';
import { Queue } from 'bullmq';

interface GameFilters {
  platforms?: string[];
  regions?: string[];
  yearStart?: number;
  yearEnd?: number;
  q?: string;
}

@Injectable()
export class GameService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findAll(filters: GameFilters) {
    const { platforms, regions, q, yearStart, yearEnd } = filters;
    const releases = await this.prisma.release.findMany({
      where: {
        OR: [
          { platformId: { not: null } },
          { artifacts: { some: {} } },
        ],
        ...(regions && regions.length ? { region: { in: regions } } : {}),
        ...((q || yearStart || yearEnd) ? { game: {
          ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
          ...(yearStart || yearEnd ? { year: { ...(yearStart ? { gte: yearStart } : {}), ...(yearEnd ? { lte: yearEnd } : {}) } } : {}),
        } } : {}),
      },
      include: {
        game: true,
        artifacts: {
          include: {
            library: {
              include: { platform: true },
            },
          },
        },
      },
    });
    const grouped = new Map<string, any>();
    for (const release of releases as any[]) {
      const artifactsByPlatform = new Map<string, any[]>();
      for (const artifact of release.artifacts) {
        if (artifact.multiPartGroup && !['cue', 'gdi'].includes(artifact.format)) continue;
        const id = artifact.library.platformId;
        artifactsByPlatform.set(id, [...(artifactsByPlatform.get(id) ?? []), artifact]);
      }
      const ids = new Set([...(release.platformId && release.artifacts.length === 0 ? [release.platformId] : []), ...artifactsByPlatform.keys()]);
      for (const platformId of ids) {
        if (platforms?.length && !platforms.includes(platformId)) continue;
        const artifacts = artifactsByPlatform.get(platformId) ?? [];
        const key = `${release.gameId}:${platformId}`;
        const entry = grouped.get(key) ?? {
          id: key, gameId: release.gameId, platformId, title: release.game.title,
          year: release.game.year, coverUrl: release.game.coverUrl,
          description: release.game.description, provider: release.game.provider,
          providerId: release.game.providerId, available: false, releases: [],
        };
        entry.available ||= artifacts.some((artifact: any) => artifact.available);
        entry.releases.push({ id: release.id, region: release.region, language: release.language,
          artifacts: artifacts.map((artifact: any) => ({ id: artifact.id, path: artifact.path, available: artifact.available, matchSource: artifact.matchSource, preferred: artifact.preferred ?? false })) });
        grouped.set(key, entry);
      }
    }
    const platformsById = new Map((await this.prisma.platform.findMany()).map((platform) => [platform.id, platform]));
    return [...grouped.values()]
      .map((entry) => {
        const platform = platformsById.get(entry.platformId);
        return { ...entry, platform: platform?.name ?? entry.platformId, emulatorCore: platform?.emulatorCore ?? null };
      })
      .sort((a, b) => a.title.localeCompare(b.title) || a.platform.localeCompare(b.platform));
  }

  async findOne(id: string) {
    const entries = await this.findAll({});
    const entry = entries.find((item) => item.id === id);
    if (!entry) throw new NotFoundException('Game not found');
    return entry;
  }

  async searchMetadata(platformId: string, name: string) {
    if (!name?.trim()) throw new BadRequestException('Enter a game name');
    const platform = await this.prisma.platform.findUnique({ where: { id: platformId } });
    if (!platform) throw new NotFoundException('Platform not found');
    const { results, warnings } = await searchGameMetadata(platform, name);
    if (warnings.length && results.length === 0) throw new BadRequestException(warnings.join(' '));
    return { results, warnings };
  }

  async refreshMetadata(body: { ids?: string[]; all?: boolean }) {
    let targets: { gameId: string; platformId: string }[];
    if (body.all) {
      const entries = await this.findAll({});
      targets = entries.map((entry) => ({ gameId: entry.gameId, platformId: entry.platformId }));
    } else {
      targets = (body.ids ?? [])
        .map((id) => {
          const idx = id.lastIndexOf(':');
          if (idx <= 0) return null;
          return { gameId: id.slice(0, idx), platformId: id.slice(idx + 1) };
        })
        .filter((target): target is { gameId: string; platformId: string } => target != null);
    }
    const seen = new Set<string>();
    targets = targets.filter((target) => !seen.has(target.gameId) && seen.add(target.gameId));
    if (!targets.length) throw new BadRequestException('No games to refresh');
    if (!config.redisUrl) throw new ServiceUnavailableException('Metadata queue unavailable');

    const queue = new Queue('metadata', { connection: { url: config.redisUrl } });
    try {
      const job = await queue.add('refresh', { targets });
      return { status: 'queued', jobId: job.id, count: targets.length };
    } finally {
      await queue.close();
    }
  }

  async possibleMatches(platformId: string, title: string) {
    const entries = await this.findAll({ platforms: [platformId] });
    return entries.filter((entry) => entry.title.toLowerCase().trim() === title.toLowerCase().trim());
  }

  async add(body: { platformId: string; provider: MetadataProvider; providerId: string; title: string; year?: number; coverUrl?: string; description?: string; linkReleaseIds?: string[] }) {
    const platform = await this.prisma.platform.findUnique({ where: { id: body.platformId } });
    if (!platform) throw new NotFoundException('Platform not found');
    if (!['tgdb', 'rawg', 'igdb'].includes(body.provider) || !/^\d+$/.test(body.providerId) || !body.title?.trim()) throw new BadRequestException('Choose a metadata result');
    const existing = await this.prisma.game.findUnique({ where: { provider_providerId: { provider: body.provider, providerId: body.providerId } } });
    if (existing) {
      const entry = (await this.findAll({ platforms: [body.platformId] })).find((item) => item.gameId === existing.id);
      if (entry) return { ...entry, alreadyAdded: true };
    }
    const releasesToLink = body.linkReleaseIds?.length ? await this.prisma.release.findMany({
      where: { id: { in: body.linkReleaseIds } }, include: { artifacts: { include: { library: true } } },
    }) : [];
    if (body.linkReleaseIds?.length && (releasesToLink.length !== body.linkReleaseIds.length || releasesToLink.some((release) =>
      release.artifacts.some((artifact) => artifact.library.platformId !== body.platformId) ||
      (release.platformId !== body.platformId && !release.artifacts.some((artifact) => artifact.library.platformId === body.platformId))
    ))) throw new BadRequestException('Selected releases do not belong to this platform');
    const metadata = !existing && body.provider !== 'tgdb'
      ? await (body.provider === 'rawg' ? rawg.getGame(body.providerId) : igdb.getGame(body.providerId))
      : undefined;
    const game = existing ?? await this.prisma.game.upsert({
      where: { provider_providerId: { provider: body.provider, providerId: body.providerId } },
      create: { title: (metadata?.title ?? body.title).trim(), provider: body.provider, providerId: body.providerId,
        year: metadata?.year ?? body.year, coverUrl: metadata?.coverUrl ?? body.coverUrl, description: metadata?.description ?? body.description },
      update: {},
    });
    if (body.linkReleaseIds?.length) {
      await this.prisma.release.updateMany({ where: { id: { in: body.linkReleaseIds } }, data: { gameId: game.id, platformId: body.platformId } });
    } else {
      await this.prisma.release.create({ data: { gameId: game.id, platformId: body.platformId } });
    }
    return this.findOne(`${game.id}:${body.platformId}`);
  }

  async findDuplicates() {
    const games = await this.prisma.game.findMany({
      include: {
        releases: { include: { artifacts: true } },
      },
    });

    return games
      .map((g: any) => ({
        id: g.id,
        title: g.title,
        artifacts: g.releases.flatMap((r: any) =>
          r.artifacts.map((a: any) => ({
            id: a.id,
            preferred: a.preferred ?? false,
            region: r.region ?? undefined,
            revision: (r as any).revision ?? undefined,
            verified: (a as any).verified ?? undefined,
          })),
        ),
      }))
      .filter((g: any) => g.artifacts.length > 1);
  }

  async applyOneGameOneRom(
    overrides: Record<string, string>,
    dryRun: boolean,
  ) {
    const games = await this.findDuplicates();
    const prefs = {
      regionPriority: ['USA', 'Europe', 'Japan'],
      preferVerified: true,
      preferHighestRevision: true,
    };
    const changes: { artifactId: string; preferred: boolean }[] = [];
    for (const game of games as any[]) {
      let winnerId: string | undefined = overrides[game.id];
      if (!winnerId) {
        const mapped = game.artifacts.map((a: any) => ({
          id: a.id,
          release: { region: a.region },
          verified: a.verified,
          revision: a.revision,
        }));
        const { winner } = pickWinner(mapped, prefs);
        winnerId = winner?.id;
      }
      for (const art of game.artifacts) {
        const preferred = art.id === winnerId;
        if (art.preferred !== preferred) {
          changes.push({ artifactId: art.id, preferred });
          if (!dryRun) {
            await this.prisma.artifact.update({
              where: { id: art.id },
              data: { preferred } as any,
            });
          }
        }
      }
    }
    return { changes };
  }
}

