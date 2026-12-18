#!/usr/bin/env python3
"""Back up a quiescent Compose instance, or restore into empty storage."""
import argparse
from pathlib import Path
import subprocess

compose = ['docker', 'compose']


def run(*args, **kwargs):
    return subprocess.run([*compose, *args], check=True, **kwargs)


def archive(service, root, file, restore):
    # -T preserves binary streams; write only into an explicitly empty mount.
    script = 'cd "$1" && tar cf - .' if not restore else (
        'cd "$1" && test -z "$(ls -A)" && tar xpf -')
    with file.open('rb' if restore else 'xb') as stream:
        run('run', '--rm', '--no-deps', '-T', '--entrypoint', 'sh', service,
            '-ec', script, 'sh', root, **{'stdin' if restore else 'stdout': stream})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['backup', 'restore'])
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    dst = args.directory
    restore = args.action == 'restore'
    if restore:
        if not (dst / 'COMPLETE').is_file():
            parser.error('Backup is incomplete')
        run('up', '-d', '--wait', 'postgres')
        count = run('exec', '-T', 'postgres', 'psql', '-U', 'gamearr', '-Atc',
                    "SELECT count(*) FROM pg_tables WHERE schemaname='public'",
                    capture_output=True, text=True).stdout.strip()
        if count != '0':
            parser.error('Restore requires an empty database')
    else:
        dst.mkdir(mode=0o700, parents=True, exist_ok=False)
    run('stop', 'web', 'api', 'worker', 'redis')
    # On failure keep writers stopped so the operator can inspect and recover.
    for service, root, filename in [('worker', '/data', 'data.tar'),
                                    ('worker', '/library', 'library.tar'),
                                    ('redis', '/data', 'redis.tar')]:
        archive(service, root, dst / filename, restore)
    with (dst / 'database.dump').open('rb' if restore else 'xb') as stream:
        if restore:
            run('exec', '-T', 'postgres', 'pg_restore', '--single-transaction',
                '--exit-on-error', '-U', 'gamearr', '-d', 'gamearr', stdin=stream)
        else:
            run('exec', '-T', 'postgres', 'pg_dump', '-Fc', '-U', 'gamearr', 'gamearr', stdout=stream)
    if not restore:
        (dst / 'COMPLETE').touch()
    run('up', '-d', '--no-build')


if __name__ == '__main__':
    main()
