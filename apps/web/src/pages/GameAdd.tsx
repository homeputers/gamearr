import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, useApiQuery } from '../lib/api';
import { GameEntry } from '../lib/game';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useTranslation } from 'react-i18next';

type MetadataProvider = 'tgdb' | 'rawg' | 'igdb';
interface MetadataResult { provider: MetadataProvider; id: string; title: string; year?: number; coverUrl?: string; description?: string }

export function GameAdd() {
  const { t } = useTranslation('games');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [platformId, setPlatformId] = useState('');
  const [name, setName] = useState('');
  const [searched, setSearched] = useState('');
  const [results, setResults] = useState<MetadataResult[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [selected, setSelected] = useState<MetadataResult | null>(null);
  const [matches, setMatches] = useState<GameEntry[]>([]);
  const [linkId, setLinkId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [matching, setMatching] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const platforms = useApiQuery<{ id: string; name: string }[]>({ queryKey: ['platforms'], path: '/platforms' });

  useEffect(() => {
    if (selected) dialogRef.current?.focus();
  }, [selected]);

  async function search(event: React.FormEvent) {
    event.preventDefault(); setError(''); setWarnings([]); setSelected(null); setBusy(true);
    try {
      const data = await apiFetch<{ results: MetadataResult[]; warnings: string[] }>(`/games/metadata/search?platformId=${encodeURIComponent(platformId)}&q=${encodeURIComponent(name)}`);
      setResults(data.results); setWarnings(data.warnings); setSearched(name);
    } catch (cause) { setError((cause as Error).message); setResults([]); }
    finally { setBusy(false); }
  }
  async function choose(result: MetadataResult) {
    setSelected(result); setLinkId(''); setMatches([]); setError(''); setMatching(true);
    try { setMatches((await apiFetch<GameEntry[]>(`/games/possible-matches?platformId=${encodeURIComponent(platformId)}&title=${encodeURIComponent(result.title)}`)).filter((entry) => !(entry.provider === result.provider && entry.providerId === result.id))); }
    catch (cause) { setError((cause as Error).message); }
    finally { setMatching(false); }
  }
  async function add() {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      const matched = matches.find((entry) => entry.id === linkId);
      const game = await apiFetch<GameEntry>('/games', { method: 'POST', body: JSON.stringify({
        platformId, provider: selected.provider, providerId: selected.id, title: selected.title, year: selected.year, coverUrl: selected.coverUrl,
        description: selected.description, linkReleaseIds: matched?.releases.map((release) => release.id),
      }) });
      await queryClient.invalidateQueries({ queryKey: ['games'] });
      navigate(`/games/${encodeURIComponent(game.id)}`);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  return <div className="max-w-4xl space-y-5">
    <h1 className="text-xl font-semibold">{t('addGame')}</h1>
    <form onSubmit={search} className="flex flex-wrap items-end gap-2">
      <label className="text-sm">{t('platform')}<select required className="mt-1 block rounded border bg-white px-3 py-2 dark:bg-gray-800" value={platformId} onChange={(event) => setPlatformId(event.target.value)}><option value="">{t('choosePlatform')}</option>{platforms.data?.map((platform) => <option key={platform.id} value={platform.id}>{platform.name}</option>)}</select></label>
      <label className="flex-1 text-sm">{t('gameName')}<Input required value={name} onChange={(event) => setName(event.target.value)} /></label>
      <Button disabled={busy || !platformId || !name.trim()} type="submit">{t('searchMetadata')}</Button>
    </form>
    {error && !selected && <p role="alert" className="text-red-600">{error}</p>}
    {warnings.map((warning) => <p key={warning} role="status" className="text-amber-600">{warning}</p>)}
    {searched && <h2 className="text-lg font-medium">{t('resultsFor', { name: searched })}</h2>}
    <div className="space-y-2">{results.map((result) => <button key={`${result.provider}:${result.id}`} className="flex w-full gap-3 rounded border p-3 text-left hover:border-blue-500" onClick={() => choose(result)}>
      {result.coverUrl && <img src={result.coverUrl} alt="" className="h-20 w-14 object-cover" />}
      <span><strong>{result.title}</strong><br /><small>{result.provider.toUpperCase()} · {result.year}</small></span>
    </button>)}</div>
    {searched && !busy && results.length === 0 && !error && <p>{t('noResults')}</p>}
    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !busy && setSelected(null)}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="add-game-prompt" tabIndex={-1} onKeyDown={(event) => { if (event.key === 'Escape' && !busy) setSelected(null); }} onClick={(event) => event.stopPropagation()} className="max-h-full w-full max-w-lg overflow-y-auto rounded bg-white p-5 text-gray-900 shadow-lg outline-none dark:bg-gray-800 dark:text-gray-100">
      <h2 id="add-game-prompt" className="font-medium">{t('addPrompt', { name: selected.title })}</h2>
      {error && <p role="alert" className="mt-3 text-red-600">{error}</p>}
      {matches.length > 0 && <div><p className="text-sm">{t('possibleMatch')}</p>
        <label className="block text-sm">{t('scannedGame')}<select className="mt-1 block rounded border bg-white px-2 py-1 dark:bg-gray-800" value={linkId} onChange={(event) => setLinkId(event.target.value)}><option value="">{t('keepSeparate')}</option>{matches.map((match) => <option key={match.id} value={match.id}>{match.title} · {t('fileCount', { count: match.releases.reduce((count, release) => count + release.artifacts.length, 0) })}</option>)}</select></label>
      </div>}
      <div className="mt-4 flex gap-2"><Button disabled={busy || matching || !!error} onClick={add}>{t('confirmAdd')}</Button><Button variant="outline" disabled={busy} onClick={() => setSelected(null)}>{t('cancel')}</Button></div>
      </div>
    </div>}
  </div>;
}
