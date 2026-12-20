export const DEFAULTS = {
  enabled: true,
  provider: 'claude',
  keys: { claude: '', openai: '' },
  // Accord de l'utilisateur pour envoyer les informations des téléchargements à chaque fournisseur.
  consent: { claude: false, openai: false },
  models: { claude: 'claude-haiku-5-5', openai: 'gpt-6-luna' },
  namingRule: 'Nom court et lisible en français, par exemple « 202603 Facture EDF ».',
  folderRule: 'Un thème large en un seul mot courant, au pluriel si possible, avec une majuscule : Factures, Voyages, Santé, Banque, Photos, Logiciels, Recettes. Le dossier doit pouvoir accueillir des dizaines de fichiers différents. Jamais de marque, de date, de nom de site ni de type de fichier. Pas de sous-dossier, sauf s’il existe déjà.',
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
