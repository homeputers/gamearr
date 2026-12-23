import {
  Injectable,
  Inject,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { Queue } from 'bullmq';
import {
  walk,
  parseRomFilename,
  listZipEntries,
  pickPrimaryRom,
  hashZipEntry,
  hashFile,
} from '@gamearr/domain';
import { config } from '@gamearr/shared';
import { PrismaService } from '../prisma/prisma.service.js';

export interface ManualImportItem {
  path: string;
  name: string;
  size: number;
  format: string | null;
  innerName?: string;
  hashes?: { crc32: string; sha1: string };
  parsed?: { title: string; region?: string };
  match: ManualImportMatch | null;
}

export interface ManualImportMatch {
  source: 'dat' | 'filename';
  platformId: string;
  libraryId?: string;
  gameId?: string;
  title: string;
  provider?: string;
  providerId?: string;
  region?: string;
  confidence: number;
}

export interface ManualImportInput {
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

@Injectable()
export class ManualImportService {
  private readonly manualImportQueue?: Queue;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    if (config.redisUrl) {
      this.manualImportQueue = new Queue('manual-import', {
        connection: { url: config.redisUrl },
      });
    }
  }

  private async checkedSourceDir(value: string): Promise<string> {
    try {
      if (!path.isAbsolute(value)) throw new Error();
      const actual = await realpath(value);
      if (!(await stat(actual)).isDirectory()) throw new Error();
      return actual;
    } catch {
      throw new BadRequestException('Enter an absolute, accessible directory path');
    }
  }

  async preview(dirPath: string) {
    const root = await this.checkedSourceDir(dirPath);
    const platforms = await this.prisma.platform.findMany({
      include: { libraries: true },
    });

    const extToPlatforms = new Map<string, string[]>();
    for (const platform of platforms) {
      for (const ext of platform.extensions) {
        const key = ext.toLowerCase();
        extToPlatforms.set(key, [...(extToPlatforms.get(key) ?? []), platform.id]);
      }
    }

    const items: ManualImportItem[] = [];
    for await (const full of walk(root)) {
      const rel = path.relative(root, full);
      if (rel.split(path.sep).some((part) => part.startsWith('.gamearr-') || part.startsWith('.'))) continue;

      const ext = path.extname(full).toLowerCase();
      const format = ext ? ext.slice(1) : null;
      let candidatePlatformIds = extToPlatforms.get(ext) ?? [];
      let innerName: string | undefined;
      let hashes: { crc32: string; sha1: string } | undefined;
      let parsed: { title: string; region?: string } | undefined;

      if (ext === '.zip') {
        const entries = await listZipEntries(full);
        const entry = pickPrimaryRom(entries);
        if (!entry) continue;
        innerName = path.basename(entry);
        candidatePlatformIds = extToPlatforms.get(path.extname(entry).toLowerCase()) ?? [];
        const hash = await hashZipEntry(full, entry);
        hashes = { crc32: hash.crc32, sha1: hash.sha1 };
        parsed = parseRomFilename(innerName);
      } else if (candidatePlatformIds.length > 0) {
        const hash = await hashFile(full);
        hashes = { crc32: hash.crc32, sha1: hash.sha1 };
        parsed = parseRomFilename(full);
      } else {
        continue;
      }

      const fileStat = await stat(full);
      const match = await this.infer(hashes, parsed, candidatePlatformIds, platforms);
      items.push({
        path: full,
        name: rel,
        size: fileStat.size,
        format,
        innerName,
        hashes,
        parsed,
        match,
      });
    }

    return { root, items };
  }

  private async infer(
    hashes: { crc32: string; sha1: string } | undefined,
    parsed: { title: string; region?: string } | undefined,
    candidatePlatformIds: string[],
    platforms: { id: string; name: string; activeDatFileId: string | null; libraries: { id: string }[] }[],
  ): Promise<ManualImportMatch | null> {
    const byId = new Map(platforms.map((platform) => [platform.id, platform]));
    const defaultLibrary = (platformId: string) => byId.get(platformId)?.libraries[0]?.id;

    if (hashes && candidatePlatformIds.length) {
      for (const platformId of candidatePlatformIds) {
        const platform = byId.get(platformId);
        if (!platform?.activeDatFileId) continue;
        const datEntry = await this.prisma.datEntry.findFirst({
          where: {
            platformId,
            datFileId: platform.activeDatFileId,
            OR: [{ hashCrc: hashes.crc32 }, { hashSha1: hashes.sha1 }],
          },
        });
        if (!datEntry) continue;
        const game = await this.prisma.game.findUnique({
          where: {
            provider_providerId: { provider: datEntry.source, providerId: datEntry.canonicalName },
          },
        });
        return {
          source: 'dat',
          platformId,
          libraryId: defaultLibrary(platformId),
          gameId: game?.id,
          title: datEntry.canonicalName,
          provider: datEntry.source,
          providerId: datEntry.canonicalName,
          region: datEntry.region ?? undefined,
          confidence: 1,
        };
      }
    }

    if (parsed?.title && candidatePlatformIds.length) {
      const game = await this.prisma.game.findFirst({
        where: {
          title: { equals: parsed.title, mode: 'insensitive' },
          releases: {
            some: {
              OR: [
                { platformId: { in: candidatePlatformIds } },
                { artifacts: { some: { library: { platformId: { in: candidatePlatformIds } } } } },
              ],
            },
          },
        },
      });
      if (game) {
        const release = await this.prisma.release.findFirst({
          where: {
            gameId: game.id,
            OR: [
              { platformId: { in: candidatePlatformIds } },
              { artifacts: { some: { library: { platformId: { in: candidatePlatformIds } } } } },
            ],
          },
          include: { artifacts: { include: { library: true } } },
        });
        const platformId =
          release?.platformId ??
          release?.artifacts.find((artifact) => candidatePlatformIds.includes(artifact.library.platformId))?.library.platformId ??
          candidatePlatformIds[0];
        const libraryId =
          release?.artifacts.find((artifact) => artifact.library.platformId === platformId)?.libraryId ??
          defaultLibrary(platformId);
        return {
          source: 'filename',
          platformId,
          libraryId,
          gameId: game.id,
          title: game.title,
          region: parsed.region,
          confidence: 0.6,
        };
      }
      return {
        source: 'filename',
        platformId: candidatePlatformIds[0],
        libraryId: defaultLibrary(candidatePlatformIds[0]),
        title: parsed.title,
        provider: 'manual',
        providerId: parsed.title.toLowerCase().replace(/\s+/g, '-'),
        region: parsed.region,
        confidence: 0.3,
      };
    }

    return null;
  }

  async import(items: ManualImportInput[]) {
    if (!this.manualImportQueue) {
      throw new ServiceUnavailableException('Manual import queue unavailable');
    }
    if (!items?.length) {
      throw new BadRequestException('No items selected');
    }
    for (const item of items) {
      if (!item.sourcePath || !path.isAbsolute(item.sourcePath)) {
        throw new BadRequestException('Every item needs an absolute sourcePath');
      }
      if (!item.libraryId) {
        throw new BadRequestException('Every item needs a libraryId');
      }
      if (!item.gameId && !item.title?.trim()) {
        throw new BadRequestException('Every item needs a gameId or a title');
      }
    }
    const job = await this.manualImportQueue.add('manual-import', { items });
    return { status: 'queued', jobId: job.id };
  }
}