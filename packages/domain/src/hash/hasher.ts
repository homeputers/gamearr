// @ts-nocheck
import { createHash } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import type { Readable } from 'node:stream';

export interface HashResult {
  size: number;
  crc32: string;
  sha1: string;
}

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[i] = c >>> 0;
}

function updateCrc(crc: number, buf: Buffer): number {
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return crc;
}

export function hashStream(stream: Readable): Promise<HashResult> {
  const sha1 = createHash('sha1');
  let crc = 0xffffffff;
  let size = 0;

  return new Promise<HashResult>((resolve, reject) => {
    stream.on('data', (chunk: Buffer) => {
      sha1.update(chunk);
      crc = updateCrc(crc, chunk);
      size += chunk.length;
    });
    stream.on('error', reject);
    stream.on('end', () => {
      const crcHex = ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
      resolve({ size, crc32: crcHex, sha1: sha1.digest('hex') });
    });
  });
}

export async function hashFile(filePath: string): Promise<HashResult> {
  const stat = await fs.stat(filePath);
  const result = await hashStream(createReadStream(filePath));
  return { ...result, size: stat.size };
}