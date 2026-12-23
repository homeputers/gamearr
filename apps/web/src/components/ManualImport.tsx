import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { apiFetch, useApiQuery, useApiMutation } from '../lib/api';
import {
  ManualImportPreview,
  ManualImportLibrary,
  ManualImportItemInput,
} from '../lib/manualImport';
import { GameEntry } from '../lib/game';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface EditableItem {
  sourcePath: string;
  name: string;
  size: number;
  format: string | null;
  libraryId: string;
  gameId?: string;
  title: string;
  provider?: string;
  providerId?: string;
  year?: number;
  coverUrl?: string;
  region?: string;
  match: { source: 'dat' | 'filename'; platformId: string; libraryId?: string; gameId?: string; title: string; provider?: string; providerId?: string; region?: string; confidence: number } | null;
}

interface MetadataResult {
  provider: 'tgdb' | 'rawg' | 'igdb';
  id: string;
  title: string;
  year?: number;
  coverUrl?: string;
  description?: string;
}

export function ManualImport({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('flow');
  const [path, setPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<EditableItem[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [mappingIndex, setMappingIndex] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<{ existing: GameEntry[]; metadata: MetadataResult[] }>({ existing: [], metadata: [] });
  const [searching, setSearching] = useState(false);
  const [batchLibraryId, setBatchLibraryId] = useState('');

  const libraries = useApiQuery<ManualImportLibrary[]>({ queryKey: ['libraries'], path: '/libraries' });
  const platforms = useApiQuery<{ id: string; name: string }[]>({ queryKey: ['platforms'], path: '/platforms' });

  const libraryPlatform = (libraryId: string) =>
    libraries.data?.find((library) => library.id === libraryId)?.platformId;

  const platformName = (platformId: string) =>
    platforms.data?.find((platform) => platform.id === platformId)?.name ?? platformId;

  const libraryLabel = (library: ManualImportLibrary) => {
    const name = platformName(library.platformId);
    const siblings = libraries.data?.filter((item) => item.platformId === library.platformId).length ?? 0;
    return siblings > 1 ? `${name} · ${library.path}` : name;
  };

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function load() {
    setError('');
    setLoading(true);
    setItems([]);
    setSelected([]);
    try {
      const preview = await apiFetch<ManualImportPreview>('/imports/manual/preview', {
        method: 'POST',
        body: JSON.stringify({ path }),
      });
      const editable: EditableItem[] = preview.items.map((item) => ({
        sourcePath: item.path,
        name: item.name,
        size: item.size,
        format: item.format,
        libraryId: item.match?.libraryId ?? '',
        gameId: item.match?.gameId,
        title: item.match?.title ?? item.name,
        provider: item.match?.provider,
        providerId: item.match?.providerId,
        region: item.match?.region ?? '',
        match: item.match,
      }));
      setItems(editable);
      setSelected(editable.map((_, index) => index));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const importMutation = useApiMutation<{ status: string; jobId: string }, ManualImportItemInput[]>(
    (payload) => ({
      path: '/imports/manual/import',
      init: { method: 'POST', body: JSON.stringify({ items: payload }) },
    }),
    {
      onSuccess: () => {
        toast.success(t('importQueued'));
        onClose();
      },
      onError: (err) => toast.error(err.message),
    },
  );

  function patch(index: number, update: Partial<EditableItem>) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...update } : item)));
  }

  function importItems() {
    const toImport = items
      .filter((item, index) => selected.includes(index))
      .filter((item) => item.libraryId && (item.gameId || item.title.trim()));
    if (toImport.length === 0) {
      toast.error(t('noFiles'));
      return;
    }
    const payload: ManualImportItemInput[] = toImport.map((item) => ({
      sourcePath: item.sourcePath,
      libraryId: item.libraryId,
      gameId: item.gameId,
      title: item.title,
      provider: item.provider,
      providerId: item.providerId,
      year: item.year,
      coverUrl: item.coverUrl,
      region: item.region || undefined,
    }));
    importMutation.mutate(payload);
  }

  async function runSearch(platformId: string, term: string) {
    setSearching(true);
    try {
      const existing = await apiFetch<GameEntry[]>(`/games?platform=${encodeURIComponent(platformId)}&q=${encodeURIComponent(term)}`);
      let metadata: MetadataResult[] = [];
      try {
        const meta = await apiFetch<{ results: MetadataResult[] }>(`/games/metadata/search?platformId=${encodeURIComponent(platformId)}&q=${encodeURIComponent(term)}`);
        metadata = meta.results;
      } catch {
        metadata = [];
      }
      setSearchResults({ existing, metadata });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSearching(false);
    }
  }

  function openMapping(index: number) {
    const platformId = libraryPlatform(items[index].libraryId) ?? '';
    setMappingIndex(index);
    setSearchTerm(items[index].title || '');
    setSearchResults({ existing: [], metadata: [] });
    if (platformId) void runSearch(platformId, items[index].title || '');
  }

  function applyGame(gameId: string | undefined, title: string, provider?: string, providerId?: string, year?: number, coverUrl?: string) {
    if (mappingIndex != null) {
      patch(mappingIndex, { gameId, title, provider, providerId, year, coverUrl });
    }
    setMappingIndex(null);
  }

  function applyBatchLibrary() {
    if (!batchLibraryId) return;
    setItems((current) =>
      current.map((item, i) =>
        selected.includes(i)
          ? { ...item, libraryId: batchLibraryId, gameId: undefined, provider: undefined, providerId: undefined, year: undefined, coverUrl: undefined }
          : item,
      ),
    );
  }

  const toggleSelected = (index: number) =>
    setSelected((current) => (current.includes(index) ? current.filter((i) => i !== index) : [...current, index]));

  const allSelected = items.length > 0 && items.every((_, index) => selected.includes(index));

  const statusOf = (index: number, item: EditableItem) => {
    if (!selected.includes(index)) return t('excluded');
    if (item.gameId || item.provider) return t('mapped');
    if (item.match) return item.match.source === 'dat' ? 'DAT' : t('filename');
    return t('unmapped');
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={t('manualImport')} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded bg-white text-gray-900 shadow-xl dark:bg-gray-900 dark:text-gray-100">
        <div className="flex items-center justify-between border-b p-4">
          <h2 className="text-xl font-semibold">{t('manualImport')}</h2>
          <Button variant="ghost" onClick={onClose}>{t('close')}</Button>
        </div>
        <div className="flex items-center gap-2 border-b p-4">
          <Input
            aria-label={t('sourceDirectory')}
            placeholder="/import/pending"
            value={path}
            onChange={(event) => setPath(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') void load(); }}
            className="flex-1"
          />
          <Button onClick={() => void load()} disabled={loading || !path.trim()}>{t('loadFiles')}</Button>
        </div>
        {error && <p role="alert" className="px-4 pt-3 text-red-600">{error}</p>}
        {loading && <p className="px-4 pt-3">{t('searching')}</p>}

        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            <label className="text-sm">{t('mapToLibrary')}</label>
            <select className="rounded border bg-white px-2 py-1 dark:bg-gray-800" value={batchLibraryId} onChange={(event) => setBatchLibraryId(event.target.value)}>
              <option value="">{t('selectLibrary')}</option>
              {libraries.data?.map((library) => (
                <option key={library.id} value={library.id}>{libraryLabel(library)}</option>
              ))}
            </select>
            <Button variant="outline" onClick={applyBatchLibrary} disabled={!batchLibraryId || selected.length === 0}>{t('apply')}</Button>
            <Button variant="outline" onClick={() => setSelected([])} disabled={selected.length === 0}>{t('exclude')}</Button>
            <div className="ml-auto">
              <Button onClick={importItems} disabled={importMutation.isPending || selected.length === 0}>{t('importSelected')}</Button>
            </div>
          </div>
        )}

        {items.length > 0 && (
          <div className="overflow-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-2"><input type="checkbox" checked={allSelected} onChange={(event) => setSelected(event.target.checked ? items.map((_, index) => index) : [])} /></th>
                  <th className="p-2">{t('file')}</th>
                  <th className="p-2">{t('size')}</th>
                  <th className="p-2">{t('library')}</th>
                  <th className="p-2">{t('game')}</th>
                  <th className="p-2">{t('region')}</th>
                  <th className="p-2">{t('status')}</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => {
                  const platformId = libraryPlatform(item.libraryId);
                  const included = selected.includes(index);
                  return (
                    <tr key={item.sourcePath} className={`border-b ${included ? '' : 'opacity-50'}`}>
                      <td className="p-2"><input type="checkbox" checked={included} onChange={() => toggleSelected(index)} /></td>
                      <td className="break-all p-2">{item.name}{item.format === 'zip' && <span className="text-xs text-gray-500"> (.zip)</span>}</td>
                      <td className="p-2">{(item.size / 1024).toFixed(1)} KB</td>
                      <td className="p-2">
                        <select
                          className="rounded border bg-white px-1 py-1 dark:bg-gray-800"
                          value={item.libraryId}
                          onChange={(event) => patch(index, { libraryId: event.target.value, gameId: undefined, provider: undefined, providerId: undefined, year: undefined, coverUrl: undefined })}
                        >
                          <option value="">{t('selectLibrary')}</option>
                          {libraries.data?.map((library) => (
                            <option key={library.id} value={library.id}>{libraryLabel(library)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2">
                        <Input value={item.title} onChange={(event) => patch(index, { title: event.target.value, gameId: undefined })} className="min-w-[10rem]" />
                      </td>
                      <td className="p-2">
                        <Input value={item.region ?? ''} onChange={(event) => patch(index, { region: event.target.value })} className="w-24" />
                      </td>
                      <td className="p-2 text-xs text-gray-500">{statusOf(index, item)}</td>
                      <td className="p-2">
                        <Button variant="ghost" onClick={() => openMapping(index)} disabled={!platformId}>{t('mapGame')}</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {mappingIndex != null && (
          <div className="border-t p-4">
            <div className="flex items-center gap-2">
              <Input
                aria-label={t('searchGames')}
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    const platformId = libraryPlatform(items[mappingIndex].libraryId);
                    if (platformId) void runSearch(platformId, searchTerm);
                  }
                }}
                className="flex-1"
              />
              <Button
                onClick={() => {
                  const platformId = libraryPlatform(items[mappingIndex].libraryId);
                  if (platformId) void runSearch(platformId, searchTerm);
                }}
                disabled={searching}
              >
                {t('search')}
              </Button>
              <Button variant="outline" onClick={() => setMappingIndex(null)}>{t('cancel')}</Button>
            </div>
            {searching && <p className="mt-2">{t('searching')}</p>}
            <div className="mt-3 grid max-h-64 grid-cols-1 gap-2 overflow-auto md:grid-cols-2">
              {searchResults.existing.map((game) => (
                <button key={game.id} className="rounded border p-2 text-left hover:border-blue-500" onClick={() => applyGame(game.gameId, game.title)}>
                  <div className="font-medium">{game.title}</div>
                  <div className="text-xs text-gray-500">{game.platform} · {t('existingGame')}</div>
                </button>
              ))}
              {searchResults.metadata.map((result) => (
                <button key={`${result.provider}:${result.id}`} className="rounded border p-2 text-left hover:border-blue-500" onClick={() => applyGame(undefined, result.title, result.provider, result.id, result.year, result.coverUrl)}>
                  <div className="font-medium">{result.title}</div>
                  <div className="text-xs text-gray-500">{result.provider.toUpperCase()} · {result.year}</div>
                </button>
              ))}
            </div>
            {!searching && searchResults.existing.length === 0 && searchResults.metadata.length === 0 && (
              <p className="mt-2 text-sm text-gray-500">{t('noResults')}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default ManualImport;