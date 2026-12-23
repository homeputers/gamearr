import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, useApiQuery } from '../lib/api';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { GameEntry } from '../lib/game';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent } from '../components/ui/dropdown-menu';

interface Filters { search: string; region: string; yearStart: string; yearEnd: string }
interface SavedView { name: string; filters: Filters; platformId: string }
const emptyFilters: Filters = { search: '', region: '', yearStart: '', yearEnd: '' };

export function Games() {
  const { t } = useTranslation('games');
  const [platformId, setPlatformId] = useState('');
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [layout, setLayout] = useState<'tiles' | 'rows'>('tiles');
  const [viewName, setViewName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [savedViews, setSavedViews] = useState<SavedView[]>(() => {
    try {
      const current = localStorage.getItem('gameViewsV2');
      if (current) return JSON.parse(current);
      const old = JSON.parse(localStorage.getItem('gameViews') || '[]') as { name: string; filters: { search: string; regionsText: string; yearStart: string; yearEnd: string; platforms: string[] } }[];
      return old.map((view) => ({ name: view.name, filters: { search: view.filters.search, region: view.filters.regionsText, yearStart: view.filters.yearStart, yearEnd: view.filters.yearEnd }, platformId: view.filters.platforms[0] ?? '' }));
    } catch { return []; }
  });
  const platforms = useApiQuery<{ id: string; name: string }[]>({ queryKey: ['platforms'], path: '/platforms' });
  const path = useMemo(() => {
    const params = new URLSearchParams();
    if (platformId) params.set('platform', platformId);
    if (filters.search) params.set('q', filters.search);
    if (filters.region) params.set('regions', filters.region);
    if (filters.yearStart) params.set('yearStart', filters.yearStart);
    if (filters.yearEnd) params.set('yearEnd', filters.yearEnd);
    return `/games?${params}`;
  }, [platformId, filters]);
  const games = useApiQuery<GameEntry[]>({ queryKey: ['games', path], path });

  function saveView() {
    if (!viewName.trim()) return;
    const next = [...savedViews.filter((view) => view.name !== viewName), { name: viewName, filters, platformId }];
    setSavedViews(next);
    localStorage.setItem('gameViewsV2', JSON.stringify(next));
  }
  function deleteView(name: string) {
    const next = savedViews.filter((view) => view.name !== name);
    setSavedViews(next);
    localStorage.setItem('gameViewsV2', JSON.stringify(next));
  }
  async function bulk(action: 'rescan' | 'organize' | 'export') {
    const selected = games.data?.filter((game) => selectedIds.includes(game.id)) ?? [];
    const ids = selected.flatMap((game) => game.releases.flatMap((release) => release.artifacts.map((artifact) => artifact.id)));
    try {
      if (action === 'export') await apiFetch('/exports', { method: 'POST', body: JSON.stringify({ ids }) });
      else await Promise.all(selected.flatMap((game) => game.releases.map((release) => apiFetch(`/games/${release.id}/${action}`, { method: 'POST' }))));
      toast.success(`${action} requested`);
    } catch (error) { toast.error((error as Error).message); }
  }

  async function refreshMetadata(ids?: string[]) {
    try {
      const result = await apiFetch<{ count: number }>('/games/refresh-metadata', {
        method: 'POST',
        body: JSON.stringify(ids ? { ids } : { all: true }),
      });
      toast.success(t('metadataRefreshQueuedCount', { count: result.count }));
    } catch (error) { toast.error((error as Error).message); }
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-xl font-semibold">{t('games')}</h1><div className="flex gap-2"><Button variant="outline" onClick={() => refreshMetadata()}>{t('refreshAllMetadata')}</Button><Link to="/games/add"><Button>{t('addNew')}</Button></Link></div></div>
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={t('platform')} className="rounded border bg-white px-3 py-2 text-sm dark:bg-gray-800" value={platformId} onChange={(event) => setPlatformId(event.target.value)}>
        <option value="">{t('allPlatforms')}</option>
        {platforms.data?.map((platform) => <option key={platform.id} value={platform.id}>{platform.name}</option>)}
      </select>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline">{t('filters')}</Button></DropdownMenuTrigger>
        <DropdownMenuContent className="w-72 space-y-2 p-3" align="start" onClick={(event) => event.stopPropagation()}>
          <label className="block text-sm">{t('search')}<Input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} /></label>
          <label className="block text-sm">{t('regions')}<Input placeholder={t('commaSeparated')} value={filters.region} onChange={(event) => setFilters({ ...filters, region: event.target.value })} /></label>
          <div className="flex gap-2">
            <label className="text-sm">{t('yearFrom')}<Input type="number" value={filters.yearStart} onChange={(event) => setFilters({ ...filters, yearStart: event.target.value })} /></label>
            <label className="text-sm">{t('yearTo')}<Input type="number" value={filters.yearEnd} onChange={(event) => setFilters({ ...filters, yearEnd: event.target.value })} /></label>
          </div>
          <div className="border-t pt-2"><p className="text-sm font-medium">{t('savedViews')}</p>
            <div className="flex gap-1"><Input aria-label={t('viewName')} value={viewName} onChange={(event) => setViewName(event.target.value)} /><Button onClick={saveView}>{t('save')}</Button></div>
            {savedViews.map((view) => <div className="flex items-center justify-between" key={view.name}>
              <button className="text-sm underline" onClick={() => { setFilters(view.filters); setPlatformId(view.platformId); }}>{view.name}</button>
              <button aria-label={`Delete ${view.name}`} onClick={() => deleteView(view.name)}>×</button>
            </div>)}
          </div>
          <Button variant="ghost" onClick={() => setFilters(emptyFilters)}>{t('clearFilters')}</Button>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="ml-auto flex gap-1" role="group" aria-label="Layout">
        <Button variant={layout === 'tiles' ? 'default' : 'outline'} onClick={() => setLayout('tiles')}>{t('tiles')}</Button>
        <Button variant={layout === 'rows' ? 'default' : 'outline'} onClick={() => setLayout('rows')}>{t('rows')}</Button>
      </div>
    </div>
    {games.isLoading && <p>{t('loadingGames')}</p>}
    {games.data?.length === 0 && <p className="text-gray-500">{t('noGames')}</p>}
    {games.data && games.data.length > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedIds.length === games.data.length} onChange={(event) => setSelectedIds(event.target.checked ? games.data!.map((game) => game.id) : [])} />{t('selectAll')}</label>}
    {selectedIds.length > 0 && <div className="flex flex-wrap gap-2"><Button onClick={() => toast(`Match ${selectedIds.length} games`)}>{t('matchSelection')}</Button><Button onClick={() => bulk('rescan')}>{t('rescan')}</Button><Button onClick={() => bulk('organize')}>{t('reorganize')}</Button><Button onClick={() => bulk('export')}>{t('export')}</Button><Button onClick={() => refreshMetadata(selectedIds)}>{t('refreshMetadata')}</Button></div>}
    <div className={layout === 'tiles' ? 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6' : 'space-y-2'}>
      {games.data?.map((game) => <Link key={game.id} to={`/games/${encodeURIComponent(game.id)}`} className={layout === 'tiles' ? 'relative overflow-hidden rounded border hover:border-blue-500' : 'relative flex items-center gap-4 rounded border p-2 pl-8 hover:border-blue-500'}>
        <input aria-label={`Select ${game.title}`} type="checkbox" checked={selectedIds.includes(game.id)} className="absolute left-2 top-2 z-10" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setSelectedIds((ids) => ids.includes(game.id) ? ids.filter((id) => id !== game.id) : [...ids, game.id]); }} onChange={() => {}} />
        {game.coverUrl ? <img src={game.coverUrl} alt="" className={layout === 'tiles' ? 'aspect-[3/4] w-full object-cover' : 'h-16 w-12 object-cover'} /> : <div className={layout === 'tiles' ? 'flex aspect-[3/4] items-center justify-center bg-gray-100 text-gray-400 dark:bg-gray-800' : 'flex h-16 w-12 items-center justify-center bg-gray-100 text-gray-400 dark:bg-gray-800'}>🎮</div>}
        <div className="min-w-0 p-2"><div className="truncate font-medium">{game.title}</div><div className="text-xs text-gray-500">{game.platform}{game.year ? ` · ${game.year}` : ''}</div><div className="text-xs">{game.available ? t('available') : t('noFiles')}</div></div>
      </Link>)}
    </div>
  </div>;
}
