import type { Job } from 'bullmq';
import { prisma } from '@gamearr/storage';
import { config } from '@gamearr/shared';
import { walk, parseCue, parseGdi } from '@gamearr/domain';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { hashProcessor } from './hash.js';

const scans = new Map<string, Promise<void>>();

export async function scanProcessor(job: Pick<Job<{ libraryId: string }>, 'data'>) {
  const { libraryId } = job.data;
  const previous = scans.get(libraryId);
  const current = (previous?.catch(() => {}) ?? Promise.resolve()).then(() => scanLibrary(libraryId));
  scans.set(libraryId, current);
  try {
    await current;
  } finally {
    if (scans.get(libraryId) === current) scans.delete(libraryId);
  }
}

async function scanLibrary(libraryId: string) {
  const library = await prisma.library.findUniqueOrThrow({
    where: { id: libraryId }, include: { platform: true },
  });
  const root = await fs.realpath(library.path);
  if (config.paths.libRoot) {
    const parent = await fs.realpath(config.paths.libRoot);
    if (root !== parent && !root.startsWith(parent + path.sep)) throw new Error('Library outside LIB_ROOT');
  }
  const before = await fs.stat(root);
  const seen = new Set<string>();
  const descriptors: string[] = [];
  for await (const full of walk(root)) {
    const rel = path.relative(root, full);
    if (rel.split(path.sep).some(part => part.startsWith('.gamearr-'))) continue;
    const extensions = library.platform.extensions;
    if (extensions.length && !extensions.includes(path.extname(full).toLowerCase())) continue;
    if (['.cue', '.gdi'].includes(path.extname(rel).toLowerCase())) descriptors.push(rel);
    const stat = await fs.stat(full);
    const where = { libraryId_path: { libraryId, path: rel } };
    const artifact = await prisma.artifact.upsert({
      where, create: { libraryId, path: rel, size: stat.size }, update: {},
    });
    seen.add(artifact.id);
    if (!artifact.sha1 || artifact.size !== BigInt(stat.size) || artifact.modifiedAt?.getTime() !== stat.mtime.getTime()) {
      await hashProcessor({ data: { artifactId: artifact.id } });
    }
    await prisma.artifact.update({ where, data: { size: stat.size, modifiedAt: stat.mtime, available: true } });
  }
  for (const descriptor of descriptors) {
    const text = await fs.readFile(path.join(root, descriptor), 'utf8');
    const members = descriptor.toLowerCase().endsWith('.cue') ? parseCue(text).files : parseGdi(text).tracks;
    const paths = members.map(member => path.normalize(path.join(path.dirname(descriptor), member.filename)));
    if (paths.some(p => p.startsWith('../') || path.isAbsolute(p))) throw new Error('Track outside library');
    const group = descriptor.slice(0, -4);
    await prisma.artifact.updateMany({ where: { libraryId, path: { in: paths } }, data: { multiPartGroup: group } });
  }
  const after = await fs.stat(root);
  if (before.dev !== after.dev || before.ino !== after.ino) throw new Error('Library mount changed during scan');
  if (seen.size === 0 && await prisma.artifact.count({ where: { libraryId, available: true } })) {
    throw new Error('Previously populated library is empty. Check its mount and retry.');
  }
  const previous = await prisma.artifact.findMany({ where: { libraryId, available: true }, select: { id: true } });
  const missing = previous.filter(a => !seen.has(a.id));
  for (let start = 0; start < missing.length; start += 500) {
    await prisma.artifact.updateMany({ where: { id: { in: missing.slice(start, start + 500).map(a => a.id) } }, data: { available: false } });
  }
  await prisma.library.update({ where: { id: libraryId }, data: { lastScannedAt: new Date() } });
}
