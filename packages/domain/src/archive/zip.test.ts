// @ts-nocheck
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { listZipEntries, pickPrimaryRom, hashZipEntry } from './zip.js';
import { hashFile } from '../hash/hasher.js';

const execFileAsync = promisify(execFile);

async function makeZip(entries: { name: string; content: Buffer | string }[]): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zip-'));
  const zipPath = path.join(dir, 'fixture.zip');
  for (const entry of entries) {
    await fs.writeFile(path.join(dir, entry.name), entry.content);
  }
  const args = ['-j', zipPath, ...entries.map((entry) => path.join(dir, entry.name))];
  await execFileAsync('zip', args);
  return zipPath;
}

test('pickPrimaryRom chooses the single ROM inside a zip', () => {
  assert.equal(pickPrimaryRom(['Game.nfo', 'Game (USA).nes']), 'Game (USA).nes');
  assert.equal(pickPrimaryRom(['folder/']), null);
  assert.equal(pickPrimaryRom(['rom1.bin', 'rom2.bin']), 'rom1.bin');
});

test('listZipEntries and hashZipEntry read a real zip', async () => {
  const content = Buffer.from('hello gamearr rom');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zip-'));
  const zipPath = await makeZip([{ name: 'Game (USA).nes', content }]);
  const entries = await listZipEntries(zipPath);
  assert.equal(entries.length, 1);
  assert.equal(entries[0], 'Game (USA).nes');

  const direct = path.join(dir, 'direct.bin');
  await fs.writeFile(direct, content);
  const expected = await hashFile(direct);

  const hash = await hashZipEntry(zipPath, 'Game (USA).nes');
  assert.equal(hash.size, expected.size);
  assert.equal(hash.crc32, expected.crc32);
  assert.equal(hash.sha1, expected.sha1);
  await fs.rm(dir, { recursive: true, force: true });
});