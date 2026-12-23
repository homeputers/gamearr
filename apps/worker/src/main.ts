import { importProcessor } from './processors/import.js';
import { startWatchQbittorrent } from './watchQbittorrent.js';
import { Queue, Worker } from 'bullmq';
import { mkdirSync } from 'node:fs';
import { config, logger, withCorrelationId } from '@gamearr/shared';
import { scanProcessor } from './processors/scan.js';
import { hashProcessor } from './processors/hash.js';
import { datProcessor } from './processors/dat.js';
import { startDatPrune } from './watchDat.js';
import { manualImportProcessor } from './processors/manualImport.js';
import { refreshMetadataProcessor } from './processors/refreshMetadata.js';

if (!config.redisUrl) {
  logger.warn('REDIS_URL is not set, worker disabled');
  process.exit(0);
}

mkdirSync(config.paths.datRoot, { recursive: true });
logger.info({ datRoot: config.paths.datRoot }, 'using dat root');

const connection = { connection: { url: config.redisUrl } };

export const scanQueue = new Queue('scan', connection);
export const hashQueue = new Queue('hash', connection);
export const importQueue = new Queue('import', connection);
export const datQueue = new Queue('dat', connection);
export const manualImportQueue = new Queue('manual-import', connection);
export const metadataQueue = new Queue('metadata', connection);

new Worker(
  scanQueue.name,
  (job: any) => withCorrelationId(() => scanProcessor(job), job.id),
  connection,
);
new Worker(
  hashQueue.name,
  (job: any) => withCorrelationId(() => hashProcessor(job), job.id),
  connection,
);
new Worker(
  datQueue.name,
  (job: any) => withCorrelationId(() => datProcessor(job), job.id),
  connection,
);
new Worker(
  manualImportQueue.name,
  (job: any) => withCorrelationId(() => manualImportProcessor(job), job.id),
  connection,
);
new Worker(
  metadataQueue.name,
  (job: any) => withCorrelationId(() => refreshMetadataProcessor(job), job.id),
  connection,
);

logger.info({ queues: [scanQueue.name, hashQueue.name, importQueue.name, datQueue.name, manualImportQueue.name, metadataQueue.name] }, 'worker started');
startDatPrune(datQueue);

const importWorker = new Worker(importQueue.name, importProcessor, connection);
importWorker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, err }, 'Import job failed');
});
startWatchQbittorrent(importQueue);

async function heartbeat() {
  try {
    const client = await scanQueue.client;
    await client.set('gamearr:worker:alive', String(Date.now()), 'EX', 30);
  } catch (err) {
    logger.error({ err }, 'Worker heartbeat failed');
  }
}
void heartbeat();
setInterval(heartbeat, 10000);
