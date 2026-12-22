import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import '../lib/i18n';
import { InteractiveSearch } from './InteractiveSearch';
import { GameEntry } from '../lib/game';

afterEach(() => vi.unstubAllGlobals());

test('searches the selected game and submits its association', async () => {
  let submitted: any;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/libraries')) return Response.json([{ id: 'library-1', path: '/games', platformId: 'platform-1' }]);
    if (url.includes('/search?')) {
      expect(url).toContain('platform=platform-1');
      return Response.json({ results: [{ indexer: 'test', id: 'result-1', title: 'A Game release', score: 5 }] });
    }
    if (url.includes('/downloads/from-search')) {
      submitted = JSON.parse(init?.body as string);
      return Response.json({ id: 'download-1' });
    }
    throw new Error(`Unexpected request: ${url}`);
  }));
  const game = { id: 'game-1:platform-1', gameId: 'game-1', platformId: 'platform-1', platform: 'Console', title: 'A Game' } as GameEntry;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { unmount } = render(<QueryClientProvider client={client}><InteractiveSearch game={game} onClose={() => {}} /></QueryClientProvider>);
  try {
    const button = await screen.findByRole('button', { name: 'Download' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await waitFor(() => expect(submitted).toMatchObject({ gameId: 'game-1', platformId: 'platform-1', libraryId: 'library-1', title: 'A Game release' }));
  } finally { unmount(); client.clear(); }
});
