import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useApiMutation, useApiQuery } from '../lib/api';
import { GameEntry } from '../lib/game';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface Result { indexer: string; id: string; title: string; sizeBytes?: number; seeders?: number; link?: string; score: number }

export function InteractiveSearch({ game, onClose }: { game: GameEntry; onClose: () => void }) {
  const { t } = useTranslation('flow');
  const [title, setTitle] = useState(game.title);
  const [term, setTerm] = useState(game.title);
  const [destination, setDestination] = useState('');
  const libraries = useApiQuery<{ id: string; path: string; platformId: string }[]>({ queryKey: ['libraries'], path: '/libraries' });
  const compatible = libraries.data?.filter(library => library.platformId === game.platformId) ?? [];
  const libraryId = compatible.length === 1 ? compatible[0].id : destination;
  const query = new URLSearchParams({ title: term, platform: game.platformId });
  const results = useApiQuery<{ results: Result[] }>({ queryKey: ['interactive-search', game.id, term], path: `/search?${query}`, enabled: !!term });
  const add = useApiMutation<unknown, Result>(result => ({ path: '/downloads/from-search', init: { method: 'POST', body: JSON.stringify({ libraryId, gameId: game.gameId, platformId: game.platformId, title: result.title, indexerKey: result.indexer, id: result.id, link: result.link }) } }), {
    onSuccess: () => { toast.success(t('addedToQueue')); onClose(); },
    onError: error => toast.error(error.message),
  });
  return <div role="dialog" aria-modal="true" aria-label={t('interactiveSearch')} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
    <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded bg-white p-5 text-gray-900 shadow-xl dark:bg-gray-900 dark:text-gray-100">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">{t('interactiveSearch')} · {game.title} · {game.platform}</h2><Button variant="ghost" onClick={onClose}>{t('close')}</Button></div>
      <form className="mb-4 flex gap-2" onSubmit={event => { event.preventDefault(); setTerm(title.trim()); }}><Input aria-label={t('searchTitle')} value={title} onChange={event => setTitle(event.target.value)} /><Button type="submit">{t('search')}</Button></form>
      {compatible.length > 1 && <label className="mb-4 block">{t('destinationLibrary')} <select className="ml-2 rounded border bg-transparent p-2" value={destination} onChange={event => setDestination(event.target.value)}><option value="">{t('selectLibrary')}</option>{compatible.map(library => <option key={library.id} value={library.id}>{library.path}</option>)}</select></label>}
      {libraries.isSuccess && compatible.length === 0 && <p>{t('noLibrary')}</p>}
      {results.isFetching && <p>{t('searching')}</p>}
      {results.isSuccess && results.data.results.length === 0 && <p>{t('noResults')}</p>}
      {results.error && <p role="alert">{results.error.message}</p>}
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['title', 'indexer', 'size', 'seeders', 'score', ''].map(label => <th className="p-2" key={label}>{t(label)}</th>)}</tr></thead><tbody>{results.data?.results.map(result => <tr className="border-t" key={`${result.indexer}:${result.id}`}><td className="p-2">{result.title}</td><td className="p-2">{result.indexer}</td><td className="p-2">{result.sizeBytes ? `${(result.sizeBytes / 1024 / 1024).toFixed(1)} MB` : '—'}</td><td className="p-2">{result.seeders ?? '—'}</td><td className="p-2">{result.score.toFixed(1)}</td><td className="p-2"><Button disabled={!libraryId || add.isPending} onClick={() => add.mutate(result)}>{t('download')}</Button></td></tr>)}</tbody></table></div>
    </div>
  </div>;
}
