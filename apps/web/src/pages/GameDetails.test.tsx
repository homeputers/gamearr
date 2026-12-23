import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import i18n from '../lib/i18n';
import { GameDetails } from './GameDetails';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const gameEntry = {
  id: 'game-1:NES',
  gameId: 'game-1',
  platformId: 'NES',
  platform: 'Nintendo Entertainment System',
  emulatorCore: 'nes',
  title: 'Example',
  provider: 'file',
  providerId: 'example',
  year: 1990,
  coverUrl: null,
  description: 'A game',
  available: true,
  releases: [{
    id: 'release-1',
    region: 'USA',
    artifacts: [{ id: 'artifact-1', path: 'Example.nes', available: true, matchSource: 'dat', preferred: true }],
  }],
};

function mockFetch(game: any, emulation: any) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = decodeURIComponent(new URL(url).pathname);
    if (path === '/games/game-1:NES') return Response.json(game);
    if (path === '/downloads') return Response.json([]);
    if (path === '/settings/emulation') return Response.json(emulation);
    throw new Error(`Unexpected request: ${path}`);
  }));
}

function renderGameDetails() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}><I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/games/game-1:NES']}><Routes>
        <Route path="/games/:id" element={<GameDetails />} />
      </Routes></MemoryRouter>
    </I18nextProvider></QueryClientProvider>,
  );
}

test('enables Play and opens the player when core, ROM, and data path are available', async () => {
  mockFetch(gameEntry, { emulation: { enabled: true, dataPath: '/emulatorjs/' } });
  renderGameDetails();
  const play = await screen.findByRole('button', { name: 'Play' });
  expect(play).toBeEnabled();
  await userEvent.click(play);
  expect(await screen.findByRole('button', { name: 'Close' })).toBeInTheDocument();
});

test('disables Play when the platform has no emulator core', async () => {
  mockFetch({ ...gameEntry, emulatorCore: null }, { emulation: { enabled: true, dataPath: '/emulatorjs/' } });
  renderGameDetails();
  const play = await screen.findByRole('button', { name: 'Play' });
  expect(play).toBeDisabled();
});