import { Injectable, Inject, ServiceUnavailableException } from '@nestjs/common';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { config } from '@gamearr/shared';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class LibraryService {
  private readonly scanQueue?: Queue;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    if (config.redisUrl) {
      this.scanQueue = new Queue('scan', { connection: { url: config.redisUrl } });
    }
  }

  private async checkedPath(value: string) {
    try {
      if (!path.isAbsolute(value)) throw new Error();
      const actual = await realpath(value);
      if (config.paths.libRoot) {
        const parent = await realpath(config.paths.libRoot);
        if (actual !== parent && !actual.startsWith(parent + path.sep)) throw new Error();
      }
      if (!(await stat(actual)).isDirectory()) throw new Error();
      return actual;
    } catch {
      throw new BadRequestException('Library must be an accessible directory under LIB_ROOT');
    }
  }

  async create(data: { path: string; platformId: string; autoOrganizeOnImport?: boolean }) {
    return this.prisma.library.create({ data: { ...data, path: await this.checkedPath(data.path) } });
  }

  async findAll() {
    const libs = await this.prisma.library.findMany({
      include: { _count: { select: { artifacts: true } } },
    });
    return Promise.all(
      libs.map(async (lib: any) => {
        const unmatched = await this.prisma.artifact.count({
          where: { libraryId: lib.id, matchSource: 'filename', available: true },
        });
        const { _count, ...rest } = lib as any;
        return {
          ...rest,
          artifactCount: _count.artifacts,
          unmatchedCount: unmatched,
        };
      }),
    );
  }

  async update(
    id: string,
    data: { path?: string; platformId?: string; autoOrganizeOnImport?: boolean },
  ) {
    return this.prisma.library.update({ where: { id }, data: { ...data, path: data.path === undefined ? undefined : await this.checkedPath(data.path) } });
  }

  remove(id: string) {
    return this.prisma.library.delete({ where: { id } });
  }

  async scan(id: string) {
    if (!this.scanQueue) throw new ServiceUnavailableException('Scan queue unavailable');
    await this.prisma.library.findUniqueOrThrow({ where: { id } });
    const job = await this.scanQueue.add('scan', { libraryId: id });
    return { status: 'queued', jobId: job.id };
  }
}
