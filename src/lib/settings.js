export const DEFAULTS = {
  enabled: true,
  provider: 'claude',
  keys: { claude: '', openai: '' },
  models: { claude: 'claude-haiku-5-5', openai: 'gpt-6-luna' },
  namingRule: 'Nom court et lisible en français, par exemple « Facture EDF mars 2026 ».',
  readContent: false,
  contentKinds: ['pdf', 'image', 'text'],
  excludedSites: [],
  excludedExtensions: [],
};

export async function getSettings() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  return {
    ...DEFAULTS,
    ...settings,
    keys: { ...DEFAULTS.keys, ...settings.keys },
    models: { ...DEFAULTS.models, ...settings.models },
  };
}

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
