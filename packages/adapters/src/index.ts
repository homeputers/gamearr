import * as rawgModule from './providers/rawg.js';
import * as igdbModule from './providers/igdb.js';
import * as tgdbModule from './providers/tgdb.js';
export { QbitClient } from './downloads/qbittorrent.js';
import * as emulationstationModule from './exporters/emulationstation.js';
import * as nointroDatModule from './dat/nointro.js';
import { createTorznabIndexer } from './indexers/torznab.js';
import { createRssMagnetIndexer } from './indexers/rssMagnet.js';

// Create and export the rawg object
export const rawg = {
  searchGame: rawgModule.searchGame,
  getGame: rawgModule.getGame,
  resolvePlatform: rawgModule.resolvePlatform,
};

export const igdb = {
  searchGame: igdbModule.searchGame,
  getGame: igdbModule.getGame,
  resolvePlatform: igdbModule.resolvePlatform,
};
export const tgdb = tgdbModule;
export { searchGameMetadata } from './providers/search.js';
export type { MetadataProvider, MetadataSearchResult, MetadataPlatform } from './providers/search.js';
export const emulationstation = {
  exportAll: emulationstationModule.exportEmulationStation,
};

export const dat = {
  nointro: {
    loadDat: nointroDatModule.loadNointroDat,
    parseDat: nointroDatModule.parseNointroDat,
  },
};

export { createTorznabIndexer, createRssMagnetIndexer };
