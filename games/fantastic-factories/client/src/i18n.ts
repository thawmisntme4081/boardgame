// Fantastic Factories' texts: the `fantastic-factories` namespace on the platform's i18next
// instance, registered as soon as the game's code loads. English only until Fantastic
// Factories 07: Vietnamese and French fall back to it.
import i18n, { addLocales } from '@platform/ui/i18n';
import en from './locales/en.json';

export const NS = 'fantastic-factories';
export const locales = { en, vi: {}, fr: {} };

addLocales(NS, locales);

/** For code outside React (card and recipe lines); components use `useTranslation(NS)`. */
export const t = i18n.getFixedT(null, NS);
