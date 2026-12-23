import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import '../lib/i18n';
import { ManualImport } from './ManualImport';

afterEach(() => vi.unstubAllGlobals());

test('loads a directory and submits selected items for import', async () => {
  let submitted: any;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/libraries')) {
      return Response.json([{ id: 'lib1', platformId: 'NES', path: '/library/NES' }]);
    }
    if (url.includes('/platforms')) {
      return Response.json([{ id: 'NES', name: 'Nintendo Entertainment System' }]);
    }
    if (url.includes('/imports/manual/preview')) {
      return Response.json({
        root: '/import/pending',
        items: [{
          path: '/import/pending/Sonic.nes',
          name: 'Sonic.nes',
          size: 1024,
          format: 'nes',
          match: { source: 'filename', platformId: 'NES', libraryId: 'lib1', gameId: 'g1', title: 'Sonic The Hedgehog', region: 'USA', confidence: 0.6 },
        }],
      });
    }
    if (url.includes('/imports/manual/import')) {
      submitted = JSON.parse(init?.body as string);
      return Response.json({ status: 'queued', jobId: 'job-1' });
    }
    throw new Error(`Unexpected request: ${url}`);
  }));

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <ManualImport onClose={() => {}} />
    </QueryClientProvider>,
  );
  try {
    await userEvent.type(await screen.findByLabelText('Source directory'), '/import/pending');
    await userEvent.click(screen.getByRole('button', { name: 'Load files' }));

    await waitFor(() => expect(screen.getByText('Sonic.nes')).toBeTruthy());

    await userEvent.click(screen.getByRole('button', { name: 'Import selected' }));

    await waitFor(() => expect(submitted).toBeTruthy());
    expect(submitted.items[0]).toMatchObject({ sourcePath: '/import/pending/Sonic.nes', libraryId: 'lib1', gameId: 'g1' });
  } finally {
    unmount();
    client.clear();
  }
});