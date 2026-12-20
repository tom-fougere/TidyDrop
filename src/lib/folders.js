// Dossiers de Téléchargements, relus à chaque proposition : ceux que TidyDrop a
// déjà utilisés (voir known.js) et, si l'accès aux fichiers est autorisé, ceux du disque.
//
// Chrome n'a pas d'API pour lister un dossier, mais une extension autorisée aux
// URL de fichier reçoit, pour file:///dossier/, la page d'index de Chrome.

import { knownFolders } from './known.js';
import { cleanFolder, toFileUrl } from './paths.js';

const MAX_DEPTH = 3;
const MAX_FOLDERS = 400;
const MAX_MS = 2500;

// ---------------------------------------------------- Emplacement de Téléchargements

// Chrome ne donne pas ce chemin. On le lit dans l'historique des téléchargements ;
// à défaut, un minuscule fichier aussitôt supprimé le révèle.
export const PROBE_URL = 'data:text/plain,TidyDrop';
export const PROBE_NAME = 'TidyDrop.tmp';

let searching = null;

async function rootFromHistory() {
  const items = await chrome.downloads.search({ orderBy: ['-startTime'], limit: 300 });
  const roots = items.map(({ filename }) => filename.match(/^(.*[\\/](?:downloads|téléchargements))[\\/]/i)?.[1]);
  for (const root of new Set(roots.filter(Boolean))) {
    try {
      await subfolders(root);
      await chrome.storage.local.set({ downloadsRoot: root });
      return root;
    } catch {
      // Ancien emplacement : on essaie le suivant.
    }
  }
  return null;
}

async function probeRoot() {
  const id = await chrome.downloads.download({ url: PROBE_URL, filename: PROBE_NAME, saveAs: false });
  try {
    for (let i = 0; i < 50; i++) {
      const [item] = await chrome.downloads.search({ id });
      if (item?.state === 'complete') {
        const root = item.filename.replace(/[\\/][^\\/]*$/, '');
        await chrome.storage.local.set({ downloadsRoot: root });
        return root;
      }
      if (!item || item.state === 'interrupted') break;
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    throw new Error('Dossier Téléchargements introuvable. Désactivez « Toujours demander où enregistrer les fichiers » dans les réglages de Chrome.');
  } finally {
    await chrome.downloads.cancel(id).catch(() => {});
    await chrome.downloads.removeFile(id).catch(() => {});
    await chrome.downloads.erase({ id });
  }
}

function findRoot() {
  searching ??= rootFromHistory()
    .then((root) => root ?? probeRoot())
    .finally(() => { searching = null; });
  return searching;
}

/** Suit un changement d'emplacement : `path` vient d'être enregistré dans `folder`. */
export async function learnRoot(path, folder) {
  const dir = path.replace(/[\\/][^\\/]*$/, '');
  if (!folder || !dir.replace(/\\/g, '/').endsWith(`/${folder}`)) return;
  await chrome.storage.local.set({ downloadsRoot: dir.slice(0, -folder.length - 1) });
}

// ------------------------------------------------------------------------- Lecture

/** Lignes de l'index de Chrome : addRow("nom", "url", est_un_dossier, taille, …) */
export function parseListing(html) {
  const row = /addRow\(("(?:[^"\\]|\\.)*"),"(?:[^"\\]|\\.)*",(\d),(\d+)/g;
  return [...html.matchAll(row)]
    .map(([, name, isFolder, size]) => ({ name: JSON.parse(name), isFolder: isFolder === '1', size: Number(size) }))
    .filter(({ name }) => !/^[.$~]/.test(name));
}

async function list(path) {
  const response = await fetch(`${toFileUrl(path)}/`);
  return parseListing(await response.text());
}

async function subfolders(path) {
  return (await list(path)).filter((e) => e.isFolder && e.name !== 'node_modules').map((e) => e.name);
}

/** @returns {Promise<{root: string, folders: string[]}>} chemins relatifs, du moins au plus profond */
async function readDisk() {
  let { downloadsRoot: root } = await chrome.storage.local.get('downloadsRoot');
  root ??= await findRoot();
  let level;
  try {
    level = await subfolders(root);
  } catch {
    // Dossier déplacé ou supprimé depuis la dernière fois.
    root = await findRoot();
    level = await subfolders(root);
  }

  const folders = [...level];
  const end = Date.now() + MAX_MS;
  for (let depth = 2; depth <= MAX_DEPTH && level.length; depth++) {
    const next = [];
    for (let i = 0; i < level.length && folders.length + next.length < MAX_FOLDERS && Date.now() < end; i += 20) {
      const found = await Promise.all(level.slice(i, i + 20).map(async (parent) => {
        const names = await subfolders(`${root}/${parent}`).catch(() => []);
        return names.map((name) => `${parent}/${name}`);
      }));
      next.push(...found.flat());
    }
    folders.push(...next);
    level = next;
  }
  return { root, folders: folders.slice(0, MAX_FOLDERS) };
}

/**
 * Dossiers proposés au LLM : ceux que TidyDrop a déjà utilisés, plus ceux du disque
 * si l'accès aux URL de fichier est autorisé. Sans cet accès, root vaut null.
 * @returns {Promise<{root: string | null, folders: string[]}>}
 */
export async function readFolders() {
  const known = await knownFolders();
  let disk = { root: null, folders: [] };
  if (await chrome.extension.isAllowedFileSchemeAccess()) {
    try {
      disk = await readDisk();
    } catch (error) {
      // Le disque n'est qu'un complément : les dossiers mémorisés suffisent.
      console.warn('TidyDrop', error);
    }
  }
  const extra = known.filter((k) => !disk.folders.some((f) => same(f, k)));
  return { root: disk.root, folders: [...disk.folders, ...extra].slice(0, MAX_FOLDERS) };
}

// ------------------------------------------------------------------ Correspondance

const same = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'accent' }) === 0;

/**
 * Rattache un chemin aux dossiers existants (« factures/2027 » devient « Factures/2027 »).
 * `parent` est la partie qui existe déjà.
 * @returns {{folder: string, parent: string, isNew: boolean}}
 */
export function resolveFolder(wanted, existing) {
  if (existing.includes(wanted)) return { folder: wanted, parent: wanted, isNew: false };
  const cleaned = cleanFolder(wanted);
  let folder = '';
  let parent = '';
  for (const segment of cleaned.split('/').filter(Boolean)) {
    const path = folder ? `${folder}/${segment}` : segment;
    const match = parent === folder && existing.find((e) => same(cleanPath(e), cleanPath(path)));
    folder = match || path;
    if (match) parent = match;
  }
  return { folder, parent, isNew: folder !== parent };
}

const cleanPath = (path) => cleanFolder(path) || path;
