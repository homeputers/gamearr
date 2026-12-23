import { Injectable, Inject, NotFoundException, ForbiddenException } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import { config } from '@gamearr/shared';

const CONTENT_TYPES: Record<string, string> = {
  '.zip': 'application/zip',
  '.7z': 'application/x-7z-compressed',
  '.gz': 'application/gzip',
  '.chd': 'application/octet-stream',
};

export interface RomStream {
  stream: ReturnType<typeof createReadStream>;
  size: number;
  contentType: string;
  filename: string;
}

@Injectable()
export class ArtifactsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getRom(id: string): Promise<RomStream> {
    const artifact = await this.prisma.artifact.findUnique({
      where: { id },
      include: { library: true },
    });
    if (!artifact || !artifact.available) throw new NotFoundException('Artifact not found');

    const fullPath = path.resolve(artifact.library.path, artifact.path);
    let actual: string;
    try {
      actual = await realpath(fullPath);
    } catch {
      throw new NotFoundException('Artifact file is missing');
    }

    if (config.paths.libRoot) {
      try {
        const parent = await realpath(config.paths.libRoot);
        if (actual !== parent && !actual.startsWith(parent + path.sep)) throw new Error();
      } catch {
        throw new ForbiddenException('Artifact is outside the library root');
      }
    }

    const info = await stat(actual);
    const ext = path.extname(actual).toLowerCase();
    return {
      stream: createReadStream(actual),
      size: info.size,
      contentType: CONTENT_TYPES[ext] ?? 'application/octet-stream',
      filename: path.basename(actual),
    };
  }
}