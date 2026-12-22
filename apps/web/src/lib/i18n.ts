import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enCommon from '../locales/en/common.json';
import enNav from '../locales/en/nav.json';
import enSettings from '../locales/en/settings.json';
import enGames from '../locales/en/games.json';
import enFlow from '../locales/en/flow.json';
import esCommon from '../locales/es/common.json';
import esNav from '../locales/es/nav.json';
import esSettings from '../locales/es/settings.json';
import esGames from '../locales/es/games.json';
import esFlow from '../locales/es/flow.json';

const resources = {
  en: {
    common: enCommon,
    nav: enNav,
    settings: enSettings,
    games: enGames,
    flow: enFlow,
  },
  es: {
    common: esCommon,
    nav: esNav,
    settings: esSettings,
    games: esGames,
    flow: esFlow,
  },
};

const storedLng = typeof window !== 'undefined' ? localStorage.getItem('lang') : undefined;

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: storedLng || 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    ns: ['common', 'nav', 'settings', 'games', 'flow'],
    defaultNS: 'common',
  });

if (typeof window !== 'undefined') {
  i18n.on('languageChanged', (lng) => {
    localStorage.setItem('lang', lng);
  });
}

export default i18n;
