import { LANG } from './i18n.js';

/** Consignes par défaut, dans la langue de Chrome. */
const RULES = {
  fr: {
    naming: 'Nom court et lisible en français, par exemple « 202603 Facture EDF ».',
    folder: 'Un thème large en un seul mot courant, au pluriel si possible, avec une majuscule : Factures, Voyages, Santé, Banque, Photos, Logiciels, Recettes. Le dossier doit pouvoir accueillir des dizaines de fichiers différents. Jamais de marque, de date, de nom de site ni de type de fichier. Pas de sous-dossier, sauf s’il existe déjà.',
  },
  en: {
    naming: 'Short, readable name in English, for example "202603 Electricity bill".',
    folder: 'A broad theme in one common word, plural if possible, capitalized: Invoices, Travel, Health, Bank, Photos, Software, Recipes. The folder must be able to hold dozens of different files. Never a brand, a date, a site name or a file type. No subfolder, unless it already exists.',
  },
};

export const DEFAULTS = {
  enabled: true,
  provider: 'claude',
  keys: { claude: '', openai: '' },
  // Accord de l'utilisateur pour envoyer les informations des téléchargements à chaque fournisseur.
  consent: { claude: false, openai: false },
  models: { claude: 'claude-haiku-5-5', openai: 'gpt-6-luna' },
  namingRule: RULES[LANG].naming,
  folderRule: RULES[LANG].folder,
  // Secondes avant que la proposition ne soit appliquée d'elle-même.
  countdown: 10,
  readContent: false,
  contentKinds: ['pdf', 'image', 'text'],
  excludedSites: [],
  excludedExtensions: [],
};

// Anciennes consignes par défaut, remplacées par la nouvelle si l'utilisateur ne les a pas modifiées.
const OLD_NAMING_RULES = ['Nom court et lisible en français, par exemple « Facture EDF mars 2026 ».'];

export async function getSettings() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  if (OLD_NAMING_RULES.includes(settings.namingRule)) delete settings.namingRule;
  return {
    ...DEFAULTS,
    ...settings,
    keys: { ...DEFAULTS.keys, ...settings.keys },
    models: { ...DEFAULTS.models, ...settings.models },
    consent: { ...DEFAULTS.consent, ...settings.consent },
  };
}

/** Durée du compte à rebours, bornée même si le réglage enregistré est incohérent. */
export const countdownMs = (settings) => Math.min(120, Math.max(3, Number(settings.countdown) || DEFAULTS.countdown)) * 1000;

/** Rien ne part chez le fournisseur sans clé ni accord explicite. */
export const isReady = (settings) => Boolean(settings.keys[settings.provider] && settings.consent[settings.provider]);

export async function saveSettings(patch) {
  const settings = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ settings });
  return settings;
}

const HISTORY_SIZE = 30;

/** entry : { id: identifiant Chrome, from: nom d'origine, to: chemin final } */
export async function addHistory(entry) {
  const { history = [] } = await chrome.storage.local.get('history');
  await chrome.storage.local.set({
    history: [{ date: Date.now(), ...entry }, ...history].slice(0, HISTORY_SIZE),
  });
}
