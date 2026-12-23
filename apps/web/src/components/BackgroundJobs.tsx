import { useApiMutation, useApiQuery } from '../lib/api';

interface Entry {
  id: string;
  type: string;
  status?: string;
  message?: string;
  timestamp: string;
  details?: { file?: string; files?: number; games?: number };
  retry?: { path: string };
}

export function BackgroundJobs() {
  const { data, refetch } = useApiQuery<Entry[]>({
    queryKey: ['activity'], path: '/imports/activity', refetchInterval: 3000,
  });
  const retry = useApiMutation<unknown, string>(path => ({ path, init: { method: 'POST' } }), {
    onSuccess: () => refetch(),
  });

  if (data?.length === 0) return <p>No activity yet</p>;

  return (
    <table className="w-full text-left text-sm">
      <thead><tr>{['Time', 'Operation', 'Details', 'Status', 'Message', ''].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead>
      <tbody>{data?.slice().sort((a, b) => b.timestamp.localeCompare(a.timestamp)).map(row =>
        <tr key={row.id} className="border-t">
          <td className="p-2">{new Date(row.timestamp).toLocaleString()}</td>
          <td className="p-2">{row.type}</td>
          <td className="p-2">{row.details?.file ?? row.details?.files ?? row.details?.games ?? ''}</td>
          <td className="p-2">{row.status}</td>
          <td className="p-2">{row.message}</td>
          <td className="p-2">{row.status === 'failed' && row.retry && <button onClick={() => retry.mutate(row.retry!.path)}>Retry</button>}</td>
        </tr>)}</tbody>
    </table>
  );
}

export default BackgroundJobs;