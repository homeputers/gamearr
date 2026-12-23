import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useApiQuery } from '../lib/api';
import { GameEntry } from '../lib/game';
import { InteractiveSearch } from '../components/InteractiveSearch';
import { ManualImport } from '../components/ManualImport';
import { Button } from '../components/ui/button';

export function Missing() {
  const { t } = useTranslation('flow');
  const games = useApiQuery<GameEntry[]>({ queryKey: ['games', 'missing'], path: '/games' });
  const [selected, setSelected] = useState<GameEntry | null>(null);
  const [manualImportOpen, setManualImportOpen] = useState(false);
  const missing = games.data?.filter(game => !game.available) ?? [];
  return <section className="space-y-4"><div className="flex items-center justify-between"><h1 className="text-xl font-semibold">{t('wanted')} · {t('missing')}</h1><Button variant="outline" onClick={() => setManualImportOpen(true)}>{t('manualImport')}</Button></div>
    {games.isLoading && <p>{t('loadingGames')}</p>}
    {games.isSuccess && missing.length === 0 && <p>{t('noMissing')}</p>}
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">{t('game')}</th><th className="p-2">{t('platform')}</th><th className="p-2">{t('action')}</th></tr></thead><tbody>{missing.map(game => <tr key={game.id} className="border-t"><td className="p-2"><Link className="underline" to={`/games/${encodeURIComponent(game.id)}`}>{game.title}</Link></td><td className="p-2">{game.platform}</td><td className="p-2"><Button onClick={() => setSelected(game)}>{t('interactiveSearch')}</Button></td></tr>)}</tbody></table></div>
    {selected && <InteractiveSearch game={selected} onClose={() => setSelected(null)} />}
    {manualImportOpen && <ManualImport onClose={() => setManualImportOpen(false)} />}
  </section>;
}
