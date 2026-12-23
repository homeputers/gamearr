"""Exercise locally built release images with disposable storage and credentials."""
import base64
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def main():
    simulated = '--client-fixture' in sys.argv
    full = '--full' in sys.argv or simulated
    tag = os.environ.get('GAMEARR_VERSION', 'dev')
    password = secrets.token_urlsafe()
    hashed = subprocess.check_output(['docker', 'run', '--rm', '-i', '--entrypoint', 'caddy',
                                      'acwilan/gamearr-web:' + tag, 'hash-password'],
                                     input=password.encode()).decode().strip()
    with tempfile.TemporaryDirectory(prefix='gamearr-smoke-') as tmp:
        root = Path(tmp)
        for folder in ('library', 'data', 'downloads', 'import'):
            (root / folder).mkdir()
        fixture = root / 'library' / 'sample.nes'
        fixture.write_bytes(b'Synthetic NES fixture')
        env = dict(os.environ, DATA_ROOT=str(root / 'data'), LIB_ROOT=str(root / 'library'),
                   DOWNLOADS_ROOT=str(root / 'downloads'), IMPORT_ROOT=str(root / 'import'),
                   WEB_PORT='0', WEB_BIND='127.0.0.1',
                   POSTGRES_PASSWORD=secrets.token_hex(), AUTH_TOKEN=secrets.token_hex(),
                   SETTINGS_KEY=secrets.token_hex(), ADMIN_PASSWORD_HASH=hashed)
        compose = ['docker', 'compose', '--env-file', '/dev/null', '-p', 'gamearr-test-' + secrets.token_hex(4)]
        if full:
            fixture_compose = 'client-compose.yml' if simulated else 'compose.yml'
            compose.extend(['-f', 'docker-compose.yml', '-f', 'infra/release/test/' + fixture_compose])
        def command(*args):
            return subprocess.check_output(compose + list(args), env=env, text=True, timeout=600 if args[0] == "build" else 120)
        try:
            if full and not simulated:
                command('build', 'fixture')
            command('up', '-d', '--no-build', '--wait', '--wait-timeout', '90')
            for service in ('api', 'worker'):
                command('exec', '-T', service, 'node', '-e',
                        "const fs = require('node:fs');"
                        "const buildOnly = /^(vite|vitest|turbo|typescript|openapi-typescript|conventional-changelog-cli)@/;"
                        "if (fs.readdirSync('/app/node_modules/.pnpm').some(name => buildOnly.test(name)))"
                        " throw new Error('Build dependencies shipped in ' + process.argv[1]);",
                        service)
            base = 'http://' + command('port', 'web', '5173').strip() + '/api'
            auth = 'Basic ' + base64.b64encode(('admin:' + password).encode()).decode()
            def request(path, data=None, mime='application/json', method=None):
                if data is not None and not isinstance(data, bytes):
                    data = json.dumps(data).encode()
                req = Request(base + path, data, headers={'Content-Type': mime, 'Authorization': auth}, method=method)
                with urlopen(req, timeout=5) as resp:
                    return json.load(resp)
            def wait(path, predicate):
                for _ in range(90):
                    try:
                        result = request(path)
                        if predicate(result):
                            return result
                    except (HTTPError, URLError, TimeoutError):
                        pass
                    time.sleep(1)
                raise RuntimeError('Timed out waiting for ' + path)
            def has_matched_file(rows, title, source):
                return any(
                    game['title'] == title and
                    any(artifact['matchSource'] == source
                        for release in game['releases'] for artifact in release['artifacts'])
                    for game in rows
                )
            wait('/ready', lambda r: r['db']['status'] == 'ok')
            lib = request('/libraries', {'platformId': 'NES', 'path': '/library'})
            job = request('/libraries/' + lib['id'] + '/scan', {})
            assert job['jobId']
            checksum = hashlib.sha1(fixture.read_bytes()).hexdigest()
            try:
                urlopen(base + '/settings/providers', timeout=5)
                raise AssertionError('Private settings were accessible without authentication')
            except HTTPError as error:
                assert error.code == 401
            wait('/artifacts/unmatched', lambda rows: any(r['sha1'] == checksum for r in rows))
            wait('/imports/activity', lambda rows: any(r['id'] == 'scan-' + job['jobId'] and r['status'] == 'succeeded' for r in rows))
            dat = f'<datafile><header><author>No-Intro</author></header><game name="Sample"><rom name="Sample" sha1="{checksum}"/></game></datafile>'
            boundary = 'gamearr-dat'
            body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="sample.dat"\r\n'
                    f'Content-Type: application/xml\r\n\r\n{dat}\r\n--{boundary}--\r\n').encode()
            upload = request('/platforms/NES/dat/upload', body, 'multipart/form-data; boundary=' + boundary)
            request('/platforms/NES/dat/' + upload['datFileId'] + '/activate', {})
            wait('/games', lambda rows: has_matched_file(rows, 'Sample', 'dat'))
            assert not request('/artifacts/unmatched')
            print('Packaged scan and DAT verification passed', flush=True)
            if '--large-file' in sys.argv:
                large = root / 'library' / 'large.nes'
                with large.open('wb') as stream:
                    stream.truncate(2**31 + 1)
                request('/libraries/' + lib['id'] + '/scan', {})
                wait('/artifacts/unmatched', lambda rows: any(
                    r['path'] == 'large.nes' and r['sha1'] and r['size'] == str(2**31 + 1) for r in rows))
                large.unlink()
                request('/libraries/' + lib['id'] + '/scan', {})
                wait('/games', lambda rows: any(r['title'] == 'large' and not r['available'] for r in rows))
                print('64-bit scan and missing-file reconciliation passed', flush=True)
            if full:
                platform = request('/platforms', {'name': 'Synthetic multi-track platform'})
                discs = root / 'library' / 'discs'
                discs.mkdir()
                disc_lib = request('/libraries', {'platformId': platform['id'], 'path': '/library/discs'})
                request('/settings/downloads/qbit', {'baseUrl': 'http://fixture:8080' if simulated else 'http://qbittorrent:8080', 'username': 'admin', 'password': 'adminadmin', 'category': 'gamearr'}, method='PUT')
                request('/indexers', {'key': 'fixture', 'name': 'Fixture', 'kind': 'rss' if simulated else 'torznab',
                                      'config': {'url': 'http://fixture:8090/'} if simulated else
                                      {'baseUrl': 'http://fixture:8090', 'apiKey': 'fixture'}})
                found = wait('/search?title=Synthetic', lambda r: len(r['results']) == 1)['results'][0]
                conflict = discs / 'Synthetic.zip'
                conflict.mkdir()
                (conflict / 'existing.txt').write_text('preserve')
                download = request('/downloads/from-search', {'indexerKey': 'fixture', 'link': found['link'], 'id': found['id'], 'libraryId': disc_lib['id']})
                failed = wait('/imports/activity', lambda rows: any(r['id'] == 'import-' + download['id'] and r['status'] == 'failed' for r in rows))
                assert (conflict / 'existing.txt').read_text() == 'preserve'
                conflict.rename(root / 'existing-set')
                command('restart', 'worker')
                retry = next(r['retry']['path'] for r in failed if r['id'] == 'import-' + download['id'])
                assert request(retry, {})['jobId'] == download['id']
                def imported(rows):
                    if any(r['id'] == download['id'] and r['state'] == 'imported' for r in rows):
                        return True
                    activity = next((r for r in request('/imports/activity') if r['id'] == 'import-' + download['id']), None)
                    if activity and activity['status'] == 'failed':
                        raise RuntimeError('Retried import failed: ' + str(activity['message']))
                    return False
                wait('/downloads', imported)
                for track, value in [('track 01.bin', b'A'), ('track 02.bin', b'B')]:
                    assert (discs / 'Synthetic.zip' / 'disc' / track).read_bytes() == value * 65536
                assert (root / 'downloads' / 'Synthetic.zip').is_file()
                assert len([r for r in request('/games') if r['platform'] == 'Synthetic multi-track platform']) == 1
                command('stop', 'redis')
                try:
                    request('/ready')
                    raise AssertionError('Readiness succeeded while Redis was stopped')
                except HTTPError as error:
                    assert error.code == 503
                command('start', 'redis')
                wait('/ready', lambda r: r['db']['status'] == 'ok')
                print('Packaged multi-track import passed with ' + ('qBittorrent API fixture' if simulated else 'qBittorrent'), flush=True)
            if full or '--recover' in sys.argv:
                project = compose[5]
                backup = root / 'backup'
                manage_env = dict(env, COMPOSE_PROJECT_NAME=project)
                subprocess.run([sys.executable, 'infra/release/manage.py', 'backup', str(backup)], env=manage_env, check=True)
                restore_project = project + '-restore'
                restore = root / 'restore'
                for folder in ('library', 'data', 'downloads'):
                    (restore / folder).mkdir(parents=True)
                restore_env = dict(env, COMPOSE_PROJECT_NAME=restore_project, LIB_ROOT=str(restore / 'library'),
                                   DATA_ROOT=str(restore / 'data'), DOWNLOADS_ROOT=str(restore / 'downloads'))
                restored = ['docker', 'compose', '--env-file', '/dev/null', '-p', restore_project]
                try:
                    subprocess.run([sys.executable, 'infra/release/manage.py', 'restore', str(backup)], env=restore_env, check=True)
                    address = subprocess.check_output(restored + ['port', 'web', '5173'], env=restore_env, text=True).strip()
                    base = 'http://' + address + '/api'
                    wait('/games', lambda rows: has_matched_file(rows, 'Sample', 'dat'))
                    assert hashlib.sha1((restore / 'library' / 'sample.nes').read_bytes()).hexdigest() == checksum
                    if full:
                        assert request('/settings/downloads/qbit')['passwordConfigured']
                    print('Backup restored into a fresh Compose project', flush=True)
                finally:
                    subprocess.run(restored + ['down', '-v', '--remove-orphans'], env=restore_env, check=True)
        except Exception:
            print(command('logs', '--tail=25', 'api', 'worker', 'migrate', 'web', *(['fixture'] if full else []), *(['qbittorrent'] if full and not simulated else [])))
            raise
        finally:
            try:
                command('down', '-v', '--remove-orphans')
            finally:
                if sys.platform == 'linux':
                    # Native bind mounts retain container ownership, including restored files.
                    subprocess.run(['docker', 'run', '--rm', '--network', 'none',
                                    '--mount', f'type=bind,src={root},dst=/fixtures',
                                    '--entrypoint', 'chown', 'acwilan/gamearr-worker:' + tag,
                                    '-Rh', f'{os.getuid()}:{os.getgid()}', '/fixtures'],
                                   check=True, timeout=30)

if __name__ == '__main__':
    main()
