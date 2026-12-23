import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from './config.js';

const providerSchema = z.object({
  rawgKey: z.string().optional(),
  igdbClientId: z.string().optional(),
  igdbClientSecret: z.string().optional(),
  tgdbApiKey: z.string().optional(),
});

const downloadClientSchema = z.object({
  baseUrl: z.string().optional(),
  username: z.string().optional(),
  password: z.string().optional(),
  category: z.string().optional(),
  label: z.string().optional(),
});

const emulationSchema = z.object({
  enabled: z.boolean().default(true),
  dataPath: z.string().default('/emulatorjs/'),
});

const settingsSchema = z.object({
  organizeTemplate: z.string().default('${game}${disc? ` (Disc ${disc})`:``}'),
  providers: providerSchema.default({}),
  downloads: z
    .object({
      qbittorrent: downloadClientSchema.default({}),
      transmission: downloadClientSchema.default({}),
      sab: downloadClientSchema.default({}),
    })
    .default({ qbittorrent: {}, transmission: {}, sab: {} }),
  features: z.record(z.string(), z.boolean()).default({}),
  emulation: emulationSchema.default({ enabled: true, dataPath: '/emulatorjs/' }),
});

export type Settings = z.infer<typeof settingsSchema>;

function settingsPath() {
  const root = config.paths.downloadsRoot || '.';
  return path.join(root, 'settings.json');
}

export async function readSettings(): Promise<Settings> {
  try {
    const raw = await fs.readFile(settingsPath(), 'utf8');
    const json = JSON.parse(raw);
    const parsed = settingsSchema.parse(json);
    const pw = parsed.downloads.qbittorrent.password;
    if (pw && /^(v2:|[0-9a-f]{32}:)/.test(pw)) {
      parsed.downloads.qbittorrent.password = decrypt(pw);
    }
    return parsed;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('Cannot read settings.json. Check permissions and JSON format.');
    return settingsSchema.parse({});
  }
}

export async function writeSettings(settings: Settings) {
  const clone = settingsSchema.parse(settings);
  const pw = clone.downloads.qbittorrent.password;
  if (pw) {
    clone.downloads.qbittorrent.password = encrypt(pw);
  }
  const tmp = settingsPath() + '.' + crypto.randomUUID();
  await fs.writeFile(tmp, JSON.stringify(clone, null, 2), { mode: 0o600, flag: 'wx' });
  await fs.rename(tmp, settingsPath());
}

function encrypt(text: string): string {
  const key = crypto.createHash('sha256').update(config.settingsKey).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return ['v2', iv.toString('hex'), cipher.getAuthTag().toString('hex'), encrypted.toString('hex')].join(':');
}

function decrypt(data: string): string {
  const key = crypto.createHash('sha256').update(config.settingsKey).digest();
  if (data.startsWith('v2:')) {
    const [, iv, tag, content] = data.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
    decipher.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(content, 'hex')), decipher.final()]).toString('utf8');
  }
  const [iv, content] = data.split(':');
  const decipher = crypto.createDecipheriv('aes-256-ctr', key, Buffer.from(iv, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(content, 'hex')), decipher.final()]).toString('utf8');
}
