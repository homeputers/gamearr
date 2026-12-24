import { useEffect, useRef } from 'react';
import { Button } from './ui/button';

declare global {
  interface Window {
    EJS_player?: string;
    EJS_gameName?: string;
    EJS_core?: string;
    EJS_gameUrl?: string;
    EJS_pathtodata?: string;
    EJS_biosUrl?: string;
    EJS_startOnLoaded?: boolean;
    EJS_threads?: boolean;
    EJS_emulator?: { callEvent?: (event: string, data?: unknown) => number };
  }
}

interface GamePlayerProps {
  gameName: string;
  core: string;
  romUrl: string;
  dataPath: string;
  onClose: () => void;
}

function joinUrl(base: string, segment: string) {
  return base.replace(/\/?$/, '/') + segment;
}

export function GamePlayer({ gameName, core, romUrl, dataPath, onClose }: GamePlayerProps) {
  const containerId = useRef(`ejs-game-${Math.random().toString(36).slice(2)}`).current;
  const scriptRef = useRef<HTMLScriptElement | null>(null);

  useEffect(() => {
    window.EJS_player = `#${containerId}`;
    window.EJS_gameName = gameName;
    window.EJS_core = core;
    window.EJS_gameUrl = romUrl;
    window.EJS_biosUrl = '';
    window.EJS_pathtodata = dataPath;
    window.EJS_startOnLoaded = true;
    window.EJS_threads = false;

    // Inject loader.js exactly once per component instance. The ref survives
    // React StrictMode's simulated remount (mount -> cleanup -> mount), so the
    // second effect pass skips injection instead of creating a duplicate emulator.
    if (!scriptRef.current) {
      const script = document.createElement('script');
      script.src = joinUrl(dataPath, 'loader.js');
      script.async = true;
      document.body.appendChild(script);
      scriptRef.current = script;
    }

    return () => {
      try {
        window.EJS_emulator?.callEvent?.('exit');
      } catch {
        // ignore cleanup failures from the emulator internals
      }
      delete window.EJS_emulator;
      delete window.EJS_player;
      delete window.EJS_gameName;
      delete window.EJS_core;
      delete window.EJS_gameUrl;
      delete window.EJS_biosUrl;
      delete window.EJS_pathtodata;
      delete window.EJS_startOnLoaded;
      delete window.EJS_threads;
      // Note: intentionally leave the script tag in the DOM and do not null
      // scriptRef. A real unmount destroys this instance (so the next play gets
      // a fresh ref), while StrictMode's cleanup keeps the ref intact so the
      // remount does not inject a second loader.js.
    };
  }, [containerId, gameName, core, romUrl, dataPath]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="flex items-center justify-between bg-gray-900 px-4 py-2 text-white">
        <span className="truncate text-sm font-medium">{gameName}</span>
        <Button variant="ghost" size="sm" onClick={onClose} className="text-white" aria-label="Close">
          ✕
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <div id={containerId} className="h-full w-full" />
      </div>
    </div>
  );
}