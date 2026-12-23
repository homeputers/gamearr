---
"@gamearr/api": minor
"@gamearr/web": minor
"@gamearr/storage": minor
"@gamearr/shared": minor
---

Add in-browser game playback via EmulatorJS. Games with an available ROM and a platform mapped to an emulator core get a Play button that opens a full-screen player streaming the ROM from the API. Adds a per-platform `emulatorCore`, an authenticated `GET /artifacts/:id/rom` streaming endpoint, and configurable emulation settings (enabled + data path, self-hosted `/emulatorjs/` by default with CDN fallback). Cartridge systems first; EmulatorJS assets are user-supplied and documented in `docs/emulation.md`.