import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { realpath, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Job } from 'bullmq';
import { prisma } from '@gamearr/storage';
import { scanProcessor } from './scan.js';

const run = promisify(execFile);
const importer = fileURLToPath(new URL('../../../../infra/release/import-set.py', import.meta.url));

export async function importProcessor(job: Job<{ downloadId: string; source: string; name: string }>) {
  const { downloadId, source, name } = job.data;
  if (!downloadId) throw new Error('Legacy import has no tracked download. Select a destination in Downloads.');
  const download = await prisma.download.findUniqueOrThrow({ where: { id: downloadId }, include: { library: true } });
  if (download.state === 'imported' || download.state === 'needs_review') return;
  if (!download.library) throw new Error('Select a destination library');
  const remote = process.env.QBIT_REMOTE_ROOT || '/downloads';
  const rel = path.relative(remote, source);
  if (!rel || rel === '..' || rel.startsWith('../') || !path.isAbsolute(source)) throw new Error('Download is outside the configured client root');
  const root = await realpath(process.env.QBIT_LOCAL_ROOT || '/downloads');
  const file = await realpath(path.join(root, rel));
  const library = await realpath(download.library.path);
  const libRoot = await realpath(process.env.LIB_ROOT || '/library');
  if (!file.startsWith(root + path.sep) || (library !== libRoot && !library.startsWith(libRoot + path.sep))) throw new Error('Invalid storage mapping');
  await run('python3', [importer, file, library, name, downloadId]);
  await scanProcessor({ data: { libraryId: download.library.id } });
  if (download.gameId && download.platformId) {
    const receipt = JSON.parse(await readFile(path.join(library, name, '.gamearr-import.json'), 'utf8')) as { files: Record<string, string> };
    const paths = Object.keys(receipt.files).map(relative => path.join(name, relative));
    const artifacts = await prisma.artifact.findMany({
      where: { libraryId: download.library.id, path: { in: paths } },
      include: { release: true },
    });
    const conflicts = artifacts.filter(artifact => artifact.release && artifact.release.gameId !== download.gameId);
    if (conflicts.length) {
      await prisma.download.update({ where: { id: downloadId }, data: {
        state: 'needs_review', review: { artifactIds: artifacts.map(artifact => artifact.id), conflictIds: conflicts.map(artifact => artifact.id) },
      } });
      return;
    }
    const release = await prisma.release.findFirstOrThrow({ where: { gameId: download.gameId, platformId: download.platformId } });
    await prisma.artifact.updateMany({ where: { id: { in: artifacts.map(artifact => artifact.id) } }, data: { releaseId: release.id, matchSource: 'manual' } });
  }
  await prisma.download.update({ where: { id: downloadId }, data: { state: 'imported', importedAt: new Date(), review: undefined } });
}
