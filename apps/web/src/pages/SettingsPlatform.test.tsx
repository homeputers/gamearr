import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import { SettingsPlatform } from './SettingsPlatform';

afterEach(() => vi.unstubAllGlobals());

test('saves the selected emulator core', async () => {
  let patched: any;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === '/platforms/NES' && init?.method === 'PATCH') {
      patched = JSON.parse(String(init.body));
      return Response.json({ id: 'NES', name: 'Nintendo Entertainment System', emulatorCore: 'nes' });
    }
    if (path === '/platforms/NES') {
      return Response.json({ id: 'NES', name: 'Nintendo Entertainment System', emulatorCore: null, datFiles: [] });
    }
    throw new Error(`Unexpected request: ${path} ${init?.method ?? ''}`);
  }));

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/settings/platforms/NES']}><Routes>
        <Route path="/settings/platforms/:id" element={<SettingsPlatform />} />
      </Routes></MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByText('Nintendo Entertainment System');
  await userEvent.selectOptions(screen.getByLabelText('Emulator core'), 'nes');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(patched).toMatchObject({ emulatorCore: 'nes' }));
});