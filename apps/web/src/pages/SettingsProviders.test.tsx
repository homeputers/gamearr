import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { SettingsProviders } from './SettingsProviders';

afterEach(() => vi.unstubAllGlobals());

test('saves emulation settings', async () => {
  let emulationPut: any;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === '/settings/providers') {
      return Response.json(init?.method === 'PUT'
        ? { providers: {}, downloads: {}, features: {} }
        : { providers: {}, downloads: { transmission: {}, sab: {} }, features: {} });
    }
    if (path === '/settings/downloads/qbit') {
      return Response.json({});
    }
    if (path === '/settings/emulation') {
      if (init?.method === 'PUT') {
        emulationPut = JSON.parse(String(init.body));
      }
      return Response.json({ emulation: { enabled: true, dataPath: '/emulatorjs/' } });
    }
    throw new Error(`Unexpected request: ${path} ${init?.method ?? ''}`);
  }));

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SettingsProviders />
    </QueryClientProvider>,
  );

  const checkbox = await screen.findByRole('checkbox', { name: 'Enable in-browser playback' });
  expect(checkbox).toBeChecked();
  await userEvent.click(checkbox);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(emulationPut).toMatchObject({ emulation: { enabled: false, dataPath: '/emulatorjs/' } }));
});