import { readSettings } from '@gamearr/shared';

const base = 'https://api.thegamesdb.net/v1';

async function request(path: string, params: Record<string, string>) {
  const key = (await readSettings()).providers.tgdbApiKey;
  if (!key) throw new Error('Configure a TGDB API key in Settings > Providers.');
  const url = new URL(base + path);
  url.searchParams.set('apikey', key);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`TGDB request failed (${response.status}).`);
  return response.json() as Promise<any>;
}

function normalized(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export async function resolvePlatform(names: string[]) {
  const data = await request('/Platforms', {});
  const platforms = Object.values(data.data?.platforms ?? {}) as any[];
  const match = platforms.find((platform) => names.some((name) => normalized(name) === normalized(platform.name)));
  if (!match) throw new Error('This platform could not be matched to a TGDB platform. Add a matching platform alias in Settings.');
  return String(match.id);
}

export async function searchGame(name: string, platformId: string) {
  const data = await request('/Games/ByGameName', {
    name,
    'filter[platform]': platformId,
    fields: 'overview,platform',
    include: 'boxart',
  });
  const images = data.include?.boxart?.data ?? {};
  const baseUrl = data.include?.boxart?.base_url?.original ?? '';
  return (data.data?.games ?? []).map((game: any) => {
    const art = (images[String(game.id)] ?? []).find((item: any) => item.type === 'boxart' && item.side === 'front');
    return {
      id: String(game.id),
      title: game.game_title,
      year: game.release_date ? Number(String(game.release_date).slice(0, 4)) : undefined,
      coverUrl: art ? baseUrl + art.filename : undefined,
      description: game.overview ?? undefined,
    };
  });
}
