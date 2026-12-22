import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import i18n from '../lib/i18n';
import { GameAdd } from './GameAdd';

afterEach(() => vi.unstubAllGlobals());

test('adds a metadata result and links a confirmed scanned game', async () => {
  await i18n.changeLanguage('en');
  const requests: { path: string; body?: any }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ path, body });
    if (path === '/platforms') return Response.json([{ id: 'platform-1', name: 'Console' }]);
    if (path === '/games/metadata/search') return Response.json({ results: [
      { provider: 'rawg', id: '42', title: 'Example', year: 2001 },
      { provider: 'tgdb', id: '42', title: 'Example', year: 2001 },
    ], warnings: [] });
    if (path === '/games/possible-matches') return Response.json([{
      id: 'old-game:platform-1', gameId: 'old-game', platformId: 'platform-1',
      platform: 'Console', title: 'Example', provider: 'file', providerId: 'sha1',
      available: true, releases: [{ id: 'release-1', artifacts: [{ id: 'artifact-1' }] }],
    }]);
    if (path === '/games' && init?.method === 'POST') return Response.json({ id: 'new-game:platform-1' });
    throw new Error(`Unexpected request: ${path}`);
  }));

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { unmount } = render(
    <QueryClientProvider client={client}><I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/games/add']}><Routes>
        <Route path="/games/add" element={<GameAdd />} />
        <Route path="/games/:id" element={<p>Game details opened</p>} />
      </Routes></MemoryRouter>
    </I18nextProvider></QueryClientProvider>,
  );
  try {
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Console' });
    await user.selectOptions(screen.getByLabelText('Platform'), 'platform-1');
    await user.type(screen.getByLabelText('Game name'), 'Example');
    await user.click(screen.getByRole('button', { name: 'Search metadata' }));
    await user.click(await screen.findByRole('button', { name: /Example.*RAWG.*2001/ }));
    expect(screen.getByRole('dialog', { name: 'Add Example?' })).toBeInTheDocument();
    await screen.findByRole('option', { name: /Example.*1 files/ });
    await user.selectOptions(screen.getByLabelText('Scanned game'), 'old-game:platform-1');
    await user.click(screen.getByRole('button', { name: 'Add game' }));
    expect(await screen.findByText('Game details opened')).toBeInTheDocument();
    expect(requests.find((request) => request.path === '/games' && request.body)?.body).toMatchObject({
      platformId: 'platform-1', provider: 'rawg', providerId: '42', linkReleaseIds: ['release-1'],
    });
  } finally {
    unmount();
    client.clear();
  }
});
