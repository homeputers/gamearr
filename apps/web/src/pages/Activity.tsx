import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApiQuery } from '../lib/api';
import { Downloads } from './Downloads';
import { BackgroundJobs } from '../components/BackgroundJobs';

interface Download { id: string; name?: string; gameId?: string; platformId?: string; gameTitle?: string; state: string; importedAt?: string; review?: { resolvedChoice?: string }; detectedGames?: string[] }

export function Activity() {
  const { t } = useTranslation('flow');
  const [tab, setTab] = useState<'queue' | 'history' | 'jobs'>('queue');
  const downloads = useApiQuery<Download[]>({ queryKey: ['downloads'], path: '/downloads', refetchInterval: 3000 });
  const history = downloads.data?.filter(download => download.state === 'imported').sort((a, b) => (b.importedAt ?? '').localeCompare(a.importedAt ?? '')) ?? [];
  return <section className="space-y-4"><h1 className="text-xl font-semibold">{t('activity')}</h1>
    <div role="tablist" className="flex gap-2"><button role="tab" aria-selected={tab === 'queue'} className="rounded border px-3 py-1" onClick={() => setTab('queue')}>{t('queue')}</button><button role="tab" aria-selected={tab === 'jobs'} className="rounded border px-3 py-1" onClick={() => setTab('jobs')}>{t('jobs')}</button><button role="tab" aria-selected={tab === 'history'} className="rounded border px-3 py-1" onClick={() => setTab('history')}>{t('history')}</button></div>
    {tab === 'queue' ? <Downloads /> : tab === 'jobs' ? <BackgroundJobs /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">{t('downloadName')}</th><th className="p-2">{t('game')}</th><th className="p-2">{t('imported')}</th></tr></thead><tbody>{history.map(download => <tr key={download.id} className="border-t"><td className="p-2">{download.name}</td><td className="p-2">{download.review?.resolvedChoice === 'detected' ? download.detectedGames?.join(', ') : download.gameId && download.platformId ? <Link className="underline" to={`/games/${encodeURIComponent(`${download.gameId}:${download.platformId}`)}`}>{download.gameTitle}</Link> : '—'}</td><td className="p-2">{download.importedAt ? new Date(download.importedAt).toLocaleString() : '—'}</td></tr>)}</tbody></table>{downloads.isSuccess && history.length === 0 && <p>{t('noHistory')}</p>}</div>}
  </section>;
}
