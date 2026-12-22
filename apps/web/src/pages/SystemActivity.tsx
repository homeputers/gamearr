import { useApiMutation, useApiQuery } from '../lib/api';
import { useTranslation } from 'react-i18next';

interface Entry {
  id: string;
  type: string;
  status?: string;
  message?: string;
  timestamp: string;
  details?: { file?: string };
  retry?: { path: string };
}

export function SystemActivity() {
  const { t } = useTranslation('flow');
  const { data, refetch } = useApiQuery<Entry[]>({
    queryKey: ['activity'], path: '/imports/activity', refetchInterval: 3000,
  });
  const retry = useApiMutation<unknown, string>(path => ({ path, init: { method: 'POST' } }), {
    onSuccess: () => refetch(),
  });
  return <section className="p-4">
    <h1 className="text-xl">{t('systemActivity')}</h1>
    {data?.length === 0 && <p>No activity yet</p>}
    <table className="w-full text-left text-sm">
      <thead><tr>{['Time', 'Operation', 'File or library', 'Status', 'Details', ''].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{data?.slice().sort((a,b) => b.timestamp.localeCompare(a.timestamp)).map(row =>
        <tr key={row.id}><td>{new Date(row.timestamp).toLocaleString()}</td><td>{row.type}</td>
          <td>{row.details?.file}</td><td>{row.status}</td><td>{row.message}</td>
          <td>{row.status === 'failed' && row.retry && <button onClick={() => retry.mutate(row.retry!.path)}>Retry</button>}</td>
        </tr>)}</tbody>
    </table>
  </section>;
}
