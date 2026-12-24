import { Injectable, BadRequestException } from '@nestjs/common';
import { readSettings, writeSettings, config } from '@gamearr/shared';
import { renderTemplate } from '@gamearr/domain';
import { Queue } from 'bullmq';

@Injectable()
export class SettingsService {
  private async clearSearchCache() {
    if (!config.redisUrl) return;
    const queue = new Queue('settings-cache-clear', {
      connection: { url: config.redisUrl },
    });
    try {
      const client = await queue.client;
      const keys = await client.keys('search:*');
      if (keys.length) {
        await client.del(keys);
      }
    } finally {
      await queue.disconnect();
    }
  }
  async getOrganize() {
    const settings = await readSettings();
    return { template: settings.organizeTemplate };
  }

  async setOrganize(template: string) {
    try {
      renderTemplate({ game: 'Game', platform: 'Platform', disc: '', ext: '.bin' }, template);
    } catch (err: any) {
      throw new BadRequestException(err.message);
    }
    const settings = await readSettings();
    const updated = { ...settings, organizeTemplate: template };
    await writeSettings(updated);
    await this.clearSearchCache();
    return { template };
  }

  async getProviders() {
    const settings = await readSettings();
    const { providers, downloads, features } = settings;
    return {
      providers: {
        igdbClientId: providers.igdbClientId,
        rawgKeyConfigured: !!providers.rawgKey,
        igdbClientSecretConfigured: !!providers.igdbClientSecret,
        tgdbApiKeyConfigured: !!providers.tgdbApiKey,
      },
      downloads: Object.fromEntries(Object.entries(downloads).map(([name, value]) => {
        const { password, ...client } = value;
        return [name, { ...client, passwordConfigured: !!password }];
      })),
      features,
    };
  }

  async setProviders(body: { providers: Record<string, string>; downloads?: Record<string, any>; features: Record<string, boolean> }) {
    const settings = await readSettings();
    for (const key of ['rawgKey', 'igdbClientId', 'igdbClientSecret', 'tgdbApiKey'] as const) {
      if (body.providers?.[key]) settings.providers[key] = body.providers[key];
    }
    for (const name of ['transmission', 'sab'] as const) {
      const input = body.downloads?.[name];
      if (input) settings.downloads[name] = { ...input, password: input.password || settings.downloads[name].password };
    }
    settings.features = body.features ?? settings.features;
    await writeSettings(settings);
    await this.clearSearchCache();
    return this.getProviders();
  }

  async getQbit() {
    return (await this.getProviders()).downloads.qbittorrent;
  }

  async setQbit(body: any) {
    const settings = await readSettings();
    const old = settings.downloads.qbittorrent;
    settings.downloads.qbittorrent = { ...old, ...body, password: body.password || old.password };
    await writeSettings(settings);
    return this.getQbit();
  }

  async getEmulation() {
    const settings = await readSettings();
    return { emulation: settings.emulation };
  }

  async setEmulation(body: { emulation?: { enabled?: boolean; dataPath?: string } }) {
    const settings = await readSettings();
    if (body.emulation) {
      settings.emulation = {
        enabled: body.emulation.enabled ?? settings.emulation.enabled,
        dataPath: body.emulation.dataPath ?? settings.emulation.dataPath,
      };
    }
    await writeSettings(settings);
    return this.getEmulation();
  }
}
