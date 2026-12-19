// Déplacement d'un fichier présent sur le disque, qu'il vienne de Chrome ou non.
//
// Chrome ne supprime que les fichiers de son historique. Pour les autres, on
// réenregistre l'original à l'identique par-dessus lui-même : il entre ainsi
// dans l'historique et devient supprimable. La copie rangée est toujours
// vérifiée avant, donc un échec laisse au pire deux exemplaires.

import { joinPath, toFileUrl } from '../lib/paths.js';

export class StopError extends Error {}

const sameFile = (a, b) => a.toLowerCase() === b.toLowerCase();

async function save(blob, destination) {
  const url = URL.createObjectURL(blob);
  try {
    await chrome.runtime.sendMessage({ target: 'background', url, destination });
    const id = await chrome.downloads.download({ url, ...destination, saveAs: false });
    for (;;) {
      const [item] = await chrome.downloads.search({ id });
      if (item?.state === 'complete') return item;
      if (item?.error === 'USER_CANCELED') {
        throw new StopError('Enregistrement annulé. Si Chrome demande où enregistrer chaque fichier, désactivez ce réglage avant de trier.');
      }
      if (!item || item.state === 'interrupted') {
        throw new Error(`Chrome n’a pas pu enregistrer le fichier (${item?.error ?? 'inconnu'}).`);
      }
      if (!['safe', 'accepted'].includes(item.danger)) {
        await chrome.downloads.cancel(id);
        throw new Error('Chrome juge ce fichier dangereux. Il n’a pas été déplacé.');
      }
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
  } finally {
    URL.revokeObjectURL(url);
    await chrome.runtime.sendMessage({ target: 'background', url });
  }
}

async function discard(id) {
  await chrome.downloads.removeFile(id);
  await chrome.downloads.erase({ id });
}

async function removeOriginal(path, original, blob, downloadId) {
  if (downloadId !== undefined) {
    try {
      await discard(downloadId);
      return;
    } catch {
      // Historique périmé : on passe par le réenregistrement.
    }
  }
  const twin = await save(blob, { filename: original, conflictAction: 'overwrite' });
  await discard(twin.id);
  if (!sameFile(twin.filename, path)) throw new Error('nom refusé par Chrome');
}

/** @returns {Promise<string>} nom final du fichier, numéroté s'il existait déjà */
export async function moveExisting({ path, original, size, downloadId }, folder, filename) {
  const blob = await (await fetch(toFileUrl(path))).blob();
  if (blob.size !== size) throw new Error('Le fichier a changé depuis l’ouverture de cette page.');

  const copy = await save(blob, { filename: joinPath(folder, filename), conflictAction: 'uniquify' });
  if (copy.fileSize !== blob.size || sameFile(copy.filename, path)) {
    throw new Error('La copie n’a pas pu être vérifiée. L’original est intact.');
  }
  // Le tri ne doit pas remplir la liste des téléchargements de Chrome.
  await chrome.downloads.erase({ id: copy.id });
  try {
    await removeOriginal(path, original, blob, downloadId);
  } catch (error) {
    throw new Error(`Copié, mais l’original est resté dans Téléchargements (${error.message}).`);
  }
  return copy.filename.split(/[\\/]/).pop();
}
