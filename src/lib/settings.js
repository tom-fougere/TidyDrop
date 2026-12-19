export const DEFAULTS = {
  enabled: true,
  provider: 'claude',
  keys: { claude: '', openai: '' },
  models: { claude: 'claude-haiku-5-5', openai: 'gpt-6-luna' },
  categories: [
    'Factures', 'Administratif', 'Travail', 'Documents', 'Images',
    'Vidéos', 'Musique', 'Logiciels', 'Archives', 'Livres',
  ],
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

/** Dossiers déjà utilisés par TidyDrop (Chrome ne permet pas de lister le disque). */
export async function getUsedFolders() {
  const { usedFolders = [] } = await chrome.storage.local.get('usedFolders');
  return usedFolders;
}

const same = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;

export async function rememberFolder(folder) {
  if (!folder) return;
  const used = await getUsedFolders();
  await chrome.storage.local.set({
    usedFolders: [folder, ...used.filter((f) => !same(f, folder))].slice(0, 200),
  });
}

/** Liste unique : dossiers utilisés d'abord, puis catégories des réglages. */
export function mergeFolders(used, categories) {
  const out = [];
  for (const f of [...used, ...categories]) {
    if (f && !out.some((o) => same(o, f))) out.push(f);
  }
  return out;
}

/** Réutilise l'orthographe d'un dossier connu (« factures » devient « Factures »). */
export function canonicalFolder(folder, known) {
  return known.find((k) => same(k, folder)) ?? folder;
}

const HISTORY_SIZE = 30;

export async function addHistory(entry) {
  const { history = [] } = await chrome.storage.local.get('history');
  await chrome.storage.local.set({
    history: [{ date: Date.now(), ...entry }, ...history].slice(0, HISTORY_SIZE),
  });
}
