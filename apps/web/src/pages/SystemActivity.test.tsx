import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import '../lib/i18n';
import { SystemActivity } from './SystemActivity';

afterEach(() => vi.unstubAllGlobals());

test('retrying a failed import refreshes its status', async () => {
  const retryPath = '/imports/activity/import-1/retry';
  let retried = false;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith(retryPath) && init?.method === 'POST') {
      retried = true;
      return Response.json({ status: 'queued' });
    }
    expect(url).toMatch(/\/imports\/activity$/);
    return Response.json([{
      id: 'import-1',
      type: 'import',
      timestamp: '2026-12-18T20:00:00Z',
      status: retried ? 'queued' : 'failed',
      details: { file: 'sample.zip' },
      message: retried ? 'Waiting for worker' : 'Destination already exists',
      retry: retried ? undefined : { path: retryPath },
    }]);
  });
  vi.stubGlobal('fetch', fetch);

  const client = new QueryClient();
  const { unmount } = render(<QueryClientProvider client={client}><SystemActivity /></QueryClientProvider>);
  try {
    const row = await screen.findByRole('row', { name: /sample\.zip.*failed/ });
    expect(within(row).getByText('Destination already exists')).toBeInTheDocument();
    await userEvent.click(within(row).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Waiting for worker')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  } finally {
    unmount();
    client.clear();
  }
});
