import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { GamePlayer } from './GamePlayer';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  for (const key of ['EJS_player', 'EJS_gameName', 'EJS_core', 'EJS_gameUrl', 'EJS_biosUrl', 'EJS_pathtodata', 'EJS_startOnLoaded', 'EJS_threads', 'EJS_emulator']) {
    delete (window as any)[key];
  }
});

const props = {
  gameName: 'Example',
  core: 'nes',
  romUrl: 'http://example.test/rom',
  dataPath: '/emulatorjs/',
  onClose: vi.fn(),
};

test('renders the game name and reports the close click', async () => {
  render(<GamePlayer {...props} />);
  expect(screen.getByText('Example')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(props.onClose).toHaveBeenCalled();
});

test('sets EmulatorJS globals and injects loader.js on mount', () => {
  render(<GamePlayer {...props} />);
  expect((window as any).EJS_player).toMatch(/^#ejs-game-/);
  expect((window as any).EJS_core).toBe('nes');
  expect((window as any).EJS_gameUrl).toBe('http://example.test/rom');
  expect((window as any).EJS_pathtodata).toBe('/emulatorjs/');
  expect(document.querySelector('script[src="/emulatorjs/loader.js"]')).toBeTruthy();
});

test('exits the emulator and clears globals on unmount', () => {
  const { unmount } = render(<GamePlayer {...props} />);
  const callEvent = vi.fn();
  (window as any).EJS_emulator = { callEvent };
  unmount();
  expect(callEvent).toHaveBeenCalledWith('exit');
  expect((window as any).EJS_player).toBeUndefined();
  expect((window as any).EJS_emulator).toBeUndefined();
});