"""Verify the historic DAT upgrade with duplicate names and real PostgreSQL."""
from pathlib import Path
import subprocess

root = Path('packages/storage/prisma/migrations')
statements = []
for migration in sorted(root.glob('*/migration.sql')):
    if migration.parent.name.startswith('20250917999999'):
        statements.append('''INSERT INTO "DatEntry"(id,canonical_name,source,"platformId")
          VALUES ('legacy-test-1','ROM','no-intro','NES'), ('legacy-test-2','ROM','no-intro','NES');''')
    statements.append(migration.read_text())
statements.append('''DO $$ BEGIN
  IF (SELECT COUNT(*) FROM "DatEntry" e JOIN "DatFile" f ON f.id = e.dat_file_id
      WHERE e.id LIKE 'legacy-test-%' AND f."platformId"='NES') <> 2
  THEN RAISE EXCEPTION 'Legacy rows lost'; END IF;
END $$;''')
subprocess.run(['docker', 'run', '--rm', '-i', '--network', 'none', '--user', 'postgres',
                '--entrypoint', 'bash', 'postgres:16', '-ec',
                'initdb -D /tmp/pg >/dev/null && pg_ctl -D /tmp/pg -l /tmp/pg.log -w start >/dev/null && psql -q -v ON_ERROR_STOP=1'],
               input='\n'.join(statements), text=True, check=True)
