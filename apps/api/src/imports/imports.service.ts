import { Injectable, NotFoundException } from '@nestjs/common';
import { moveArtifact } from '@gamearr/domain';
import { config, readActivity } from '@gamearr/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { Queue } from 'bullmq';
import path from 'node:path';

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService) {}

  async organize(artifactId: string, template: string, romsRoot = '/roms') {
    const artifact = await this.prisma.artifact.findUnique({
      where: { id: artifactId },
      include: {
        library: { include: { platform: true } },
        release: { include: { game: true } },
      },
    });
    if (!artifact) {
      throw new NotFoundException('Artifact not found');
    }
    if (!artifact.library.autoOrganizeOnImport) {
      const src = path.join(artifact.library.path, artifact.path);
      return { path: src };
    }
    const organized = await moveArtifact(artifact as any, template, romsRoot);
    return { path: organized };
  }

  async activity() {
    const history = await readActivity();
    if (!config.redisUrl) return history;
    const rows = await Promise.all(['scan', 'dat', 'import'].map(async name => {
      const queue = new Queue(name, { connection: { url: config.redisUrl } });
      try {
        const jobs = await queue.getJobs(['waiting', 'active', 'failed', 'completed', 'delayed'], 0, 99);
        return await Promise.all(jobs.map(async job => {
          const state = await job.getState();
          const id = name + '-' + job.id;
          const status = ({ active: 'running', completed: 'succeeded', waiting: 'queued', delayed: 'queued' } as Record<string,string>)[state] ?? state;
          return { id, type: name, status, timestamp: new Date(job.timestamp).toISOString(),
            message: job.failedReason || job.name, details: { file: job.data.source ?? job.data.libraryId ?? job.data.platformId },
            retry: state === 'failed' ? { path: '/imports/activity/' + id + '/retry' } : undefined };
        }));
      } finally {
        // getState uses the queue connection too.
        await queue.close();
      }
    }));
    return [...rows.flat(), ...history];
  }

  async retry(id: string) {
    const match = /^(scan|dat|import)-([a-zA-Z0-9_-]+)$/.exec(id);
    if (!match || !config.redisUrl) throw new NotFoundException('Job not found');
    const queue = new Queue(match[1], { connection: { url: config.redisUrl } });
    try {
      const job = await queue.getJob(match[2]);
      if (!job) throw new NotFoundException('Job not found');
      await job.retry('failed');
      return { status: 'queued', jobId: job.id };
    } finally {
      await queue.close();
    }
  }
}
