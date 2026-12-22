export interface GameEntry {
  id: string;
  gameId: string;
  platformId: string;
  platform: string;
  title: string;
  provider: string;
  providerId: string;
  year?: number;
  coverUrl?: string;
  description?: string;
  available: boolean;
  releases: { id: string; region?: string; language?: string; artifacts: { id: string; path: string; available: boolean; matchSource: string }[] }[];
  alreadyAdded?: boolean;
}
