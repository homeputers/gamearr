import { prisma } from '@gamearr/storage';
import { searchGameMetadata } from '@gamearr/adapters';

export interface EnrichableGame {
  id: string;
  title: string;
  year?: number | null;
  coverUrl?: string | null;
  description?: string | null;
}

export interface EnrichPlatform {
  id: string;
  name: string;
  aliases: string[];
}

export async function enrichGame(
  game: EnrichableGame,
  platform: EnrichPlatform,
  options: { overwrite?: boolean } = {},
) {
  const overwrite = options.overwrite ?? false;
  if (!overwrite && game.coverUrl && game.year) return game;
  try {
    const { results } = await searchGameMetadata(platform, game.title);
    if (!results.length) return game;
    const exact = results.find((result) => result.title.toLowerCase() === game.title.toLowerCase());
    const best = exact ?? results[0];
    const data: Record<string, unknown> = {};
    if (best.year != null && (overwrite || game.year == null)) data.year = best.year;
    if (best.coverUrl != null && (overwrite || game.coverUrl == null)) data.coverUrl = best.coverUrl;
    if (best.description != null && (overwrite || game.description == null)) data.description = best.description;
    if (Object.keys(data).length === 0) return game;
    return await prisma.game.update({ where: { id: game.id }, data });
  } catch {
    return game;
  }
}