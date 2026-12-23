export interface ManualImportMatch {
  source: 'dat' | 'filename';
  platformId: string;
  libraryId?: string;
  gameId?: string;
  title: string;
  provider?: string;
  providerId?: string;
  region?: string;
  confidence: number;
}

export interface ManualImportPreviewItem {
  path: string;
  name: string;
  size: number;
  format: string | null;
  innerName?: string;
  hashes?: { crc32: string; sha1: string };
  parsed?: { title: string; region?: string };
  match: ManualImportMatch | null;
}

export interface ManualImportPreview {
  root: string;
  items: ManualImportPreviewItem[];
}

export interface ManualImportItemInput {
  sourcePath: string;
  libraryId: string;
  gameId?: string;
  title?: string;
  provider?: string;
  providerId?: string;
  year?: number;
  coverUrl?: string;
  region?: string;
}

export interface ManualImportLibrary {
  id: string;
  platformId: string;
  path: string;
}