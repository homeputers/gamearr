# In-browser emulation

gamearr can play imported ROMs directly in the browser using [EmulatorJS](https://emulatorjs.org/), a self-hostable WebAssembly frontend for libretro cores.

## Licensing

EmulatorJS and its cores are licensed under the **GPL-3.0**. gamearr is licensed under the **Apache-2.0**. The emulator assets are therefore **not** distributed with gamearr and are not part of this repository. You download and host them yourself, exactly like your ROM and BIOS files. Use them only with games you legally own.

## How it works

Each platform has an optional **Emulator core** mapping (e.g. `NES → nes`, `SNES → snes`, `N64 → n64`, `GEN → segaMD`). When a game has an available ROM file and its platform maps to a core, the game details page shows a **Play** button. Clicking it opens a full-screen player that streams the ROM from the API and boots it in EmulatorJS.

Cartridge-based systems (NES, SNES, N64, Mega Drive/Genesis, Game Boy, Game Boy Advance, Master System, Game Gear, and similar single-file or zipped ROMs) are supported. CD-based systems (PlayStation, Sega CD, Saturn, Dreamcast) that need multi-file `.cue`/`.bin` tracks and BIOS files are not yet supported.

## Configure the emulator data location

The emulator data path defaults to `/emulatorjs/` (self-hosted). Change it under **Settings → Providers → Emulation**, or by editing `settings.json`:

```json
{
  "emulation": {
    "enabled": true,
    "dataPath": "/emulatorjs/"
  }
}
```

To use the official EmulatorJS CDN instead (requires internet at play time), set `dataPath` to `https://cdn.emulatorjs.org/stable/data/`.

## Host the EmulatorJS data

The `dataPath` directory must contain EmulatorJS's `loader.js`, `emulator.min.js`, `emulator.css`, and a `cores/` directory with the WASM core `.data` files for the systems you want to play.

Where you put these files depends on how you run gamearr. The `dataPath` `/emulatorjs/` is relative to the site origin, and each serving setup exposes a different on-disk directory at that path.

### Docker (Compose)

The web container (Caddy) serves the built app from `/srv`. The Compose stack mounts `./emulatorjs` (or `EMULATORJS_ROOT`) read-only at `/srv/emulatorjs`, so it is served at `/emulatorjs/`.

Create `emulatorjs/` in the same directory as `docker-compose.yml` (the repository root), so that `./emulatorjs/loader.js` exists:

```sh
mkdir -p emulatorjs
```

### Local development (`pnpm dev:local`)

In development the web app is served by **Vite**, which serves the `apps/web/public/` directory at the site root. Put the EmulatorJS data in `apps/web/public/emulatorjs/` so that `apps/web/public/emulatorjs/loader.js` exists and is served at `/emulatorjs/`:

```sh
mkdir -p apps/web/public/emulatorjs
```

Both directories are listed in `.gitignore` so the GPL-licensed files are never committed. If you prefer not to host the files at all, skip this and set `dataPath` to the CDN URL above.

### Populating the directory

Download and extract the EmulatorJS `data/` folder into the directory you chose above, using one of:

- **Official release** — download the latest `4.x.x.7z` from the [EmulatorJS releases](https://github.com/EmulatorJS/EmulatorJS/releases) and extract its `data/` directory so that `loader.js`, `emulator.min.js`, `emulator.css`, and `cores/` end up directly inside your chosen directory.

- **npm** — install the frontend and only the cores you need:

  ```sh
  # inside your chosen directory (emulatorjs/ or apps/web/public/emulatorjs/)
  npm pack @emulatorjs/emulatorjs && tar -xzf emulatorjs-emulatorjs-*.tgz --strip-components=2 package/data
  npm pack @emulatorjs/core-fceumm @emulatorjs/core-snes9x @emulatorjs/core-mupen64plus_next @emulatorjs/core-genesis_plus_gx
  # place each core's *.data files into cores/ (see the core package README)
  ```

The official release bundles all cores and is the simplest option, but it is large (~300 MB). Installing individual core packages keeps the footprint small.

### BIOS files

Some cores require BIOS files (for example, several arcade and handheld systems). Cartridge cores covered by this release generally do not. When a core needs a BIOS, place the BIOS file alongside your ROMs or consult the [EmulatorJS documentation](https://emulatorjs.org/docs/) for the specific system.

## Map platforms to cores

The preloaded platforms come with cores already assigned. To map another platform, open **Settings → Platforms**, select the platform, and set its **Emulator core**. Common cartridge core aliases include `nes`, `snes`, `n64`, `segaMD`, `gb`, `gba`, `segaMS`, `segaGG`, `sega32x`, `vb`, `atari2600`, `atari7800`, `atari5200`, `lynx`, `ngp`, `ws`, `pce`, and `coleco`.