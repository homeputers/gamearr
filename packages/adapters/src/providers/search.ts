import { readSettings } from '@gamearr/shared';
import * as rawgModule from './rawg.js';
import * as igdbModule from './igdb.js';
import * as tgdbModule from './tgdb.js';

export type MetadataProvider = 'tgdb' | 'rawg' | 'igdb';

export interface MetadataSearchResult {
  provider: MetadataProvider;
  id: string;
  title: string;
  year?: number;
  coverUrl?: string;
  description?: string;
}

export interface MetadataPlatform {
  id: string;
  name: string;
  aliases: string[];
}

export const PLATFORM_IDS: Record<string, { rawg: string; igdb: string }> = {
  NES: { rawg: '49', igdb: '18' },
  SNES: { rawg: '79', igdb: '19' },
  N64: { rawg: '83', igdb: '4' },
  GEN: { rawg: '167', igdb: '29' },
};

// Resolving a platform to a provider id can be a large network call (e.g. TGDB
// lists every platform). Cache the promise per platform+provider so a batch
// import resolves only once; a rejected promise is evicted so a later call retries.
const resolveCache = new Map<string, Promise<string>>();

function resolveProviderPlatform(provider: MetadataProvider, platform: MetadataPlatform): Promise<string> {
  const mapped = PLATFORM_IDS[platform.id];
  if (provider === 'rawg' && mapped?.rawg) return Promise.resolve(mapped.rawg);
  if (provider === 'igdb' && mapped?.igdb) return Promise.resolve(mapped.igdb);

  const key = `${platform.id}:${provider}`;
  const existing = resolveCache.get(key);
  if (existing) return existing;

  const platformNames = [platform.id, platform.name, ...platform.aliases];
  const promise = provider === 'tgdb'
    ? tgdbModule.resolvePlatform(platformNames)
    : provider === 'rawg'
      ? rawgModule.resolvePlatform(platformNames)
      : igdbModule.resolvePlatform(platformNames);

  promise.catch(() => resolveCache.delete(key));
  resolveCache.set(key, promise);
  return promise;
}

export async function searchGameMetadata(
  platform: MetadataPlatform,
  name: string,
): Promise<{ results: MetadataSearchResult[]; warnings: string[] }> {
  const settings = await readSettings();
  const configured = settings.providers;
  const searches: { provider: MetadataProvider; run: () => Promise<Omit<MetadataSearchResult, 'provider'>[]> }[] = [];

  if (configured.tgdbApiKey) {
    searches.push({
      provider: 'tgdb',
      run: async () => {
        const id = await resolveProviderPlatform('tgdb', platform);
        return tgdbModule.searchGame(name.trim(), id);
      },
    });
  }
  if (configured.rawgKey) {
    searches.push({
      provider: 'rawg',
      run: async () => {
        const id = await resolveProviderPlatform('rawg', platform);
        return rawgModule.searchGame({ title: name.trim(), platform: id });
      },
    });
  }
  if (configured.igdbClientId && configured.igdbClientSecret) {
    searches.push({
      provider: 'igdb',
      run: async () => {
        const id = await resolveProviderPlatform('igdb', platform);
        return igdbModule.searchGame({ title: name.trim(), platform: `igdb:${id}` });
      },
    });
  }

  if (!searches.length) {
    return { results: [], warnings: ['Configure a metadata provider for this platform in Settings.'] };
  }

  const settled = await Promise.allSettled(searches.map(({ run }) => run()));
  const results: MetadataSearchResult[] = [];
  const warnings: string[] = [];
  settled.forEach((outcome, index) => {
    const provider = searches[index].provider;
    if (outcome.status === 'fulfilled') {
      results.push(...outcome.value.map((result) => ({ ...result, provider })));
    } else {
      warnings.push(`${provider.toUpperCase()}: ${(outcome.reason as Error).message}`);
    }
  });

  return { results, warnings };
}