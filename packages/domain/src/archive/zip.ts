// @ts-nocheck
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { hashStream, type HashResult } from '../hash/hasher.js';

const execFileAsync = promisify(execFile);

const ROM_EXTENSIONS = new Set([
  '.nes', '.fds', '.sfc', '.smc', '.z64', '.n64', '.v64', '.gen', '.md', '.smd',
  '.bin', '.iso', '.chd', '.cue', '.gdi', '.gba', '.gbc', '.gb', '.nds', '.a78',
  '.lnx', '.ngp', '.ngc', '.pce', '.sms', '.gg', '.col', '.ws', '.wsc', '.vb',
  '.32x', '.sgb',
]);

const METADATA_EXTENSIONS = new Set([
  '.txt', '.nfo', '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.db', '.xml',
  '.html', '.htm', '.doc', '.pdf', '.ini', '.cfg', '.json', '.md',
]);

export async function listZipEntries(zipPath: string): Promise<string[]> {
  const { stdout } = await execFileAsync('unzip', ['-Z1', zipPath]);
  return stdout
    .toString()
    .split(/\r?\n/)
    .filter(Boolean);
}

export function pickPrimaryRom(entries: string[]): string | null {
  const files = entries.filter((entry) => !entry.endsWith('/'));
  if (files.length === 0) return null;

  const roms = files.filter((entry) => ROM_EXTENSIONS.has(path.extname(entry).toLowerCase()));
  if (roms.length === 1) return roms[0];
  if (roms.length > 1) {
    const primary = roms.find((entry) => !['.cue', '.gdi'].includes(path.extname(entry).toLowerCase()));
    return primary ?? roms[0];
  }

  const nonMeta = files.filter((entry) => !METADATA_EXTENSIONS.has(path.extname(entry).toLowerCase()));
  if (nonMeta.length === 1) return nonMeta[0];
  return nonMeta[0] ?? files[0];
}

export async function hashZipEntry(zipPath: string, entry: string): Promise<HashResult> {
  const child = spawn('unzip', ['-p', zipPath, entry]);
  const exited = new Promise<number>((resolve, reject) => {
    child.on('error', (err) => {
      child.stdout.destroy(err);
      reject(err);
    });
    child.on('close', (code) => resolve(code ?? 1));
  });
  const result = await hashStream(child.stdout);
  const code = await exited;
  if (code !== 0) throw new Error(`unzip exited with code ${code}`);
  return result;
}