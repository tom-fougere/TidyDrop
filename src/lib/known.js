// Dossiers où TidyDrop a déjà rangé des fichiers, mémorisés sans lire le disque.
//
// Lire les dossiers sur le disque demande « Autoriser l'accès aux URL de fichier »,
// qu'une extension ne peut pas activer seule. TidyDrop retient donc les dossiers
// qu'il utilise, avec quelques-uns des téléchargements qu'il y a rangés : quand
// Chrome signale qu'aucun d'eux n'existe plus, le dossier est oublié.

const KEY = 'knownFolders';
const IDS_PER_FOLDER = 5;
const MAX_FOLDERS = 400;

// Les écritures passent une par une, sinon elles s'écraseraient.
let queue = Promise.resolve();
function serialized(task) {
  const run = queue.then(task);
  queue = run.catch((error) => console.error('TidyDrop', error));
  return run;
}

const load = async () => (await chrome.storage.local.get(KEY))[KEY] ?? {};
const store = (known) => chrome.storage.local.set({ [KEY]: known });
const same = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'accent' }) === 0;

/** `folder` vient de recevoir le téléchargement `id`. Ses dossiers parents sont retenus avec lui. */
export function rememberFolder(folder, id) {
  if (!folder) return Promise.resolve();
  return serialized(async () => {
    const known = await load();
    const segments = folder.split('/');
    for (let depth = 1; depth <= segments.length; depth++) {
      const path = segments.slice(0, depth).join('/');
      // Garde l'écriture déjà connue : « factures » ne doit pas créer un doublon de « Factures ».
      const key = Object.keys(known).find((k) => same(k, path)) ?? path;
      known[key] = [id, ...(known[key] ?? []).filter((i) => i !== id)].slice(0, IDS_PER_FOLDER);
    }
    const keys = Object.keys(known);
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_FOLDERS))) delete known[key];
    await store(known);
  });
}

/** Dossiers connus, du moins au plus profond. Oublie ceux dont tous les fichiers ont disparu. */
export function knownFolders() {
  return serialized(async () => {
    const known = await load();
    let changed = false;
    for (const [folder, ids] of Object.entries(known)) {
      // search() relance aussi la vérification de présence du fichier par Chrome.
      const items = await Promise.all(ids.map(async (id) => (await chrome.downloads.search({ id }))[0]));
      // Un téléchargement effacé de l'historique ne dit rien : on le garde.
      const kept = ids.filter((id, i) => !items[i] || items[i].exists);
      if (kept.length < ids.length) {
        changed = true;
        if (kept.length) known[folder] = kept;
        else delete known[folder];
      }
    }
    if (changed) await store(known);
    return Object.keys(known).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b, 'fr'));
  });
}
