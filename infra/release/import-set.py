"""Publish one download as a directory using Linux's no-replace rename."""
import ctypes
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shlex
import stat
import sys
import tempfile
import zipfile

MAX_FILES = 20000
MAX_BYTES = 128 * 1024**3
MARKER = '.gamearr-import.json'


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def publish(source, library, name, download_id):
    if name in ('', '.', '..') or Path(name).name != name or name.startswith('.gamearr'):
        raise ValueError('Invalid download name')
    target = library / name
    if os.path.lexists(target):
        if target.is_symlink() or not target.is_dir():
            raise FileExistsError(target)
        receipt = json.loads((target / MARKER).read_text())
        if receipt['download'] != download_id:
            raise FileExistsError(target)
        for rel, checksum in receipt['files'].items():
            file = (target / rel).resolve(strict=True)
            if not file.is_relative_to(target) or digest(file) != checksum:
                raise ValueError('Previously imported set has changed')
        return
    files = {}
    total = 0
    with tempfile.TemporaryDirectory(prefix='.gamearr-stage-', dir=library) as tmp:
        stage = Path(tmp)
        content = stage / 'content'
        content.mkdir()

        def copy_member(stream, rel):
            nonlocal total
            parts = PurePosixPath(rel).parts
            if not parts or any(p in ('..', '/') or p.startswith('.gamearr') for p in parts):
                raise ValueError('Invalid member path')
            if len(files) >= MAX_FILES:
                raise ValueError('Import exceeds file count limit')
            dest = content.joinpath(*parts)
            dest.parent.mkdir(parents=True, exist_ok=True)
            checksum = hashlib.sha256()
            with dest.open('xb') as out:
                while chunk := stream.read(1024 * 1024):
                    total += len(chunk)
                    if total > MAX_BYTES:
                        raise ValueError('Import exceeds byte limit')
                    checksum.update(chunk)
                    out.write(chunk)
            if digest(dest) != checksum.hexdigest():
                raise IOError('Copy verification failed')
            files[str(dest.relative_to(content))] = checksum.hexdigest()

        def visit(path, rel):
            mode = path.lstat().st_mode
            if stat.S_ISDIR(mode):
                for entry in path.iterdir():
                    visit(entry, rel / entry.name)
            elif not stat.S_ISREG(mode):
                raise ValueError('Only regular files and directories can be imported')
            elif path.suffix.lower() == '.zip':
                with zipfile.ZipFile(path) as archive:
                    if len(archive.infolist()) > MAX_FILES:
                        raise ValueError('ZIP exceeds member limit')
                    for member in archive.infolist():
                        member_path = PurePosixPath(member.filename)
                        if member_path.is_absolute() or '..' in member_path.parts or stat.S_ISLNK(member.external_attr >> 16):
                            raise ValueError('Invalid ZIP member')
                        if not member.is_dir():
                            with archive.open(member) as stream:
                                copy_member(stream, rel.parent / member_path)
            elif path.suffix.lower() == '.7z':
                raise ValueError('Unsupported archive format')
            else:
                with path.open('rb') as stream:
                    copy_member(stream, rel)

        visit(source, Path() if source.is_dir() else Path(source.name))
        if not files:
            raise ValueError('Empty download')
        for rel in files:
            desc = content / rel
            if desc.suffix.lower() not in ('.cue', '.gdi'):
                continue
            if desc.stat().st_size > 4 * 1024**2:
                raise ValueError('Disc descriptor exceeds size limit')
            lines = desc.read_text(encoding='utf-8-sig').splitlines()
            if desc.suffix.lower() == '.cue':
                tracks = [shlex.split(line)[1] for line in lines if re.match(r'^\s*FILE\s', line, re.I)]
            else:
                tracks = [shlex.split(line)[4] for line in lines[1:] if line.strip()]
            if not tracks:
                raise ValueError('Empty disc descriptor')
            for track in tracks:
                member = (desc.parent / track).resolve()
                if not member.is_relative_to(content) or not member.is_file():
                    raise ValueError('Missing or invalid disc track: ' + track)
        (content / MARKER).write_text(json.dumps({'download': download_id, 'files': files}))
        libc = ctypes.CDLL(None, use_errno=True)
        if libc.renameat2(-100, os.fsencode(content), -100, os.fsencode(target), 1):
            code = ctypes.get_errno()
            raise OSError(code, os.strerror(code), target)


if __name__ == '__main__':
    src, dst, name, identity = sys.argv[1:]
    publish(Path(src), Path(dst), name, identity)
