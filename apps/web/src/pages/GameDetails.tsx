import { Link, useParams } from 'react-router-dom';
import { apiFetch, useApiQuery, API_BASE } from '../lib/api';
import { GameEntry } from '../lib/game';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { toast } from 'sonner';
import { InteractiveSearch } from '../components/InteractiveSearch';
import { GamePlayer } from '../components/GamePlayer';
import { Button } from '../components/ui/button';

export function GameDetails() {
  const { t } = useTranslation('games');
  const { id } = useParams();
  const [searchOpen, setSearchOpen] = useState(false);
  const [playing, setPlaying] = useState<{ artifactId: string; name: string } | null>(null);
  const game = useApiQuery<GameEntry>({ queryKey: ['game', id], path: `/games/${encodeURIComponent(id ?? '')}`, enabled: !!id });
  const downloads = useApiQuery<{ id: string; name?: string; gameId?: string; platformId?: string; state: string }[]>({ queryKey: ['downloads'], path: '/downloads', refetchInterval: 3000 });
  const emulation = useApiQuery<{ emulation: { enabled: boolean; dataPath: string } }>({ queryKey: ['emulation'], path: '/settings/emulation' });
  if (game.isLoading) return <p>{t('loadingGame')}</p>;
  if (game.error || !game.data) return <p>{t('gameNotFound')}</p>;
  const entry = game.data;
  const artifacts = entry.releases.flatMap((release) => release.artifacts);
  const playArtifact = artifacts.find((artifact) => artifact.available && artifact.preferred) ?? artifacts.find((artifact) => artifact.available);
  const canPlay = !!entry.emulatorCore && !!playArtifact && emulation.data?.emulation.enabled !== false && !!emulation.data?.emulation.dataPath;
  async function refreshMetadata() {
    try {
      await apiFetch('/games/refresh-metadata', { method: 'POST', body: JSON.stringify({ ids: [entry.id] }) });
      toast.success(t('metadataRefreshQueued'));
    } catch (cause) { toast.error((cause as Error).message); }
  }
  return <div className="max-w-5xl space-y-5">
    <Link className="text-sm underline" to="/games">← {t('games')}</Link>
    <div className="flex gap-5">{entry.coverUrl && <img src={entry.coverUrl} alt="" className="w-32 rounded object-cover" />}
      <div><h1 className="text-2xl font-semibold">{entry.title}</h1><p>{entry.platform}{entry.year ? ` · ${entry.year}` : ''}</p><p className="text-sm">{entry.available ? t('available') : t('noFiles')}</p></div>
    </div>
    <div className="flex gap-2"><Button disabled={!canPlay} onClick={() => playArtifact && setPlaying({ artifactId: playArtifact.id, name: entry.title })}>{t('play')}</Button><Button onClick={() => setSearchOpen(true)}>{t('interactiveSearch', { ns: 'flow' })}</Button><Button variant="outline" onClick={() => refreshMetadata()}>{t('refreshMetadata')}</Button></div>
    {searchOpen && <InteractiveSearch game={entry} onClose={() => setSearchOpen(false)} />}
    {playing && entry.emulatorCore && <GamePlayer gameName={playing.name} core={entry.emulatorCore} romUrl={`${API_BASE}/artifacts/${playing.artifactId}/rom`} dataPath={emulation.data!.emulation.dataPath} onClose={() => setPlaying(null)} />}
    {downloads.data?.filter(download => download.gameId === entry.gameId && download.platformId === entry.platformId && download.state !== 'imported').map(download => <p key={download.id} className="text-sm">Download: {download.name} · {download.state}</p>)}
    {entry.description && <p>{entry.description}</p>}
    <section><h2 className="text-lg font-medium">{t('releasesFiles')}</h2>
      {entry.releases.every((release) => release.artifacts.length === 0) && <p className="text-gray-500">{t('noFilesYet')}</p>}
      {entry.releases.map((release) => <div key={release.id} className="mt-2 rounded border p-3">
        <div className="text-sm">{[release.region, release.language].filter(Boolean).join(' · ') || t('release')}</div>
        {release.artifacts.map((artifact) => <div className="break-all text-sm" key={artifact.id}>{artifact.path} · {artifact.available ? t('available') : t('missing')}</div>)}
      </div>)}
    </section>
  </div>;
}
