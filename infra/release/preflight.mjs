import { access, readdir, realpath, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { prisma } from '@gamearr/storage';
import { readSettings } from '@gamearr/shared';

try {
  const root = await realpath(process.env.LIB_ROOT);
  await access(root, constants.R_OK);
  await access(process.env.DATA_ROOT, constants.R_OK | constants.W_OK);
  await readSettings();
  const [tables] = await prisma.$queryRaw`SELECT to_regclass('"Library"')::text AS lib,
    to_regclass('"DatFile"')::text AS dat, to_regclass('_prisma_migrations')::text AS migrations`;
  if (tables.migrations) {
    const migrations = await prisma.$queryRaw`SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at`;
    if (migrations.some(m => !m.finished_at && !m.rolled_back_at)) throw new Error('Unresolved migration. Inspect prisma migrate status before restarting.');
    console.log('Latest applied migration:', migrations.filter(m => m.finished_at).at(-1)?.migration_name);
  }
  if (tables.lib) {
    for (const lib of await prisma.$queryRaw`SELECT path FROM "Library"`) {
      const directory = await realpath(lib.path);
      if (directory !== root && !directory.startsWith(root + path.sep)) throw new Error('Library outside LIB_ROOT: ' + directory);
      await readdir(directory);
      console.log('Library:', directory);
    }
  }
  if (tables.dat) {
    for (const dat of await prisma.$queryRaw`SELECT path, source FROM "DatFile"`) {
      if (dat.source === 'legacy') continue;
      if (!(await stat(dat.path)).isFile()) throw new Error('Missing DAT: ' + dat.path);
      console.log('DAT:', dat.path);
    }
  }
  console.log('Storage and settings readable');
} finally {
  await prisma.$disconnect();
}
