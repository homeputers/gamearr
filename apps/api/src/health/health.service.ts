import { Injectable, Inject, ServiceUnavailableException } from '@nestjs/common';
import { logger, config } from '@gamearr/shared';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class HealthService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async checkDb() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch (err) {
      logger.error(err, 'db check failed');
      return { status: 'error' };
    }
  }

  private async checkRedis() {
    if (!config.redisUrl) {
      return { status: 'skipped' };
    }
    const queue = new Queue('health', { connection: { url: config.redisUrl, connectTimeout: 1500, maxRetriesPerRequest: 1, retryStrategy: () => null } });
    queue.on('error', err => logger.debug({ err }, 'Readiness Redis connection error'));
    try {
      const client = await queue.client;
      await client.ping();

      return { status: await client.exists('gamearr:worker:alive') ? 'ok' : 'worker offline' };
    } catch (err) {
      logger.error(err, 'redis check failed');
      return { status: 'error' };
    } finally {
      await queue.disconnect().catch(() => {});
    }
  }

  async readiness() {
    const [db, redis] = await Promise.all([this.checkDb(), this.checkRedis()]);
    if (db.status !== 'ok' || redis.status !== 'ok') throw new ServiceUnavailableException({ db, redis });
    return { db, redis };
  }

  async liveness() {
    return { status: 'ok' };
  }

  async check() {
    return this.readiness();
  }
}
