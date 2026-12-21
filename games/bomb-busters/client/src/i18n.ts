// Bomb Busters' texts: the `bomb-busters` namespace on the platform's i18next instance,
// registered as soon as the game's code loads. English only for now (the type needs all three, so Vietnamese and French
// show the English text).
import i18n, { addLocales } from '@platform/ui/i18n';
import en from './locales/en.json';

export const NS = 'bomb-busters';
export const locales = { en, vi: en, fr: en };

addLocales(NS, locales);

/** For code outside React; components use `useTranslation(NS)`. */
export const t = i18n.getFixedT(null, NS);
