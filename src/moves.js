// Déplacement d'un fichier déjà arrivé dans Téléchargements.
//
// Chrome n'offre pas de « déplacer ». On relit donc le fichier local, on
// l'enregistre à destination, puis on supprime l'original une fois la copie
// terminée et sa taille vérifiée. Le détour par une URL blob: est nécessaire :
// pour une source file://, Chrome ignore le nom et le dossier demandés.
// L'état vit dans storage.session, car un gros téléchargement peut durer plus
// longtemps que le service worker.

import { basename, joinPath, toFileUrl } from './lib/paths.js';
import { addHistory } from './lib/settings.js';

const KEY = 'moves';

// Les lectures et écritures de l'état passent une par une, sinon elles s'écraseraient.
let queue = Promise.resolve();
function serialized(task) {
  const run = queue.then(task);
  queue = run.catch((error) => console.error('TidyDrop', error));
  return run;
}

async function load() {
  return (await chrome.storage.session.get(KEY))[KEY] ?? [];
}
const store = (moves) => chrome.storage.session.set({ [KEY]: moves });

/** Destination de nos copies, à redonner dans onDeterminingFilename : sinon Chrome l'ignore. */
export const destinations = new Map();

const find = async (id) => (await chrome.downloads.search({ id }))[0];

export function notify(message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('src/icons/128.png'),
    title: 'TidyDrop',
    message,
  });
}

/** move : { id, original, folder, filename, saveAs } */
export function scheduleMove(move) {
  return serialized(async () => {
    await store([...(await load()), move]);
    await advance(await find(move.id), move.id);
  });
}

// La page de tri enregistre elle-même ses copies, mais seul le service worker peut leur donner un dossier.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.target !== 'background') return;
  if (message.destination) destinations.set(message.url, message.destination);
  else destinations.delete(message.url);
  reply(true);
});

chrome.downloads.onChanged.addListener((delta) => {
  if (delta.state) serialized(async () => advance(await find(delta.id), delta.id));
});

async function advance(item, id) {
  const moves = await load();
  const move = moves.find((m) => m.id === id || (item && m.copyUrl === item.url));
  if (!move || item?.state === 'in_progress') return;

  if (item && move.copyUrl === item.url) {
    await forget(move);
    return finishCopy(move, item);
  }
  if (move.copyUrl) return;
  if (!item || item.state === 'interrupted') return forget(move);
  await startCopy(move, item, moves);
}

/** Renvoie false si le déplacement était déjà clos. */
async function forget(move) {
  const moves = await load();
  const rest = moves.filter((m) => m.id !== move.id);
  await store(rest);
  destinations.delete(move.copyUrl);
  // Fermer le document libère aussi les copies en mémoire.
  if (!rest.length && (await chrome.offscreen.hasDocument())) await chrome.offscreen.closeDocument();
  return rest.length < moves.length;
}

async function readLocal(path) {
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({
      url: 'src/offscreen/offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Copier un fichier téléchargé vers le dossier choisi.',
    });
  }
  const copy = await chrome.runtime.sendMessage({ target: 'offscreen', fileUrl: toFileUrl(path) });
  if (copy.error) throw new Error(copy.error);
  return copy;
}

async function startCopy(move, item, moves) {
  if (!(await chrome.extension.isAllowedFileSchemeAccess())) {
    await forget(move);
    notify(`« ${basename(item.filename)} » est resté dans Téléchargements. Autorisez l’accès aux URL de fichier dans les options de TidyDrop.`);
    return;
  }
  const filename = joinPath(move.folder, move.filename);
  try {
    const { url, size } = await readLocal(item.filename);
    Object.assign(move, { copyUrl: url, size });
    await store(moves);
    // « Enregistrer sous » demande lui-même confirmation avant de remplacer un fichier.
    destinations.set(url, { filename, conflictAction: move.saveAs ? 'overwrite' : 'uniquify' });
  } catch (error) {
    await forget(move);
    return keepOriginal(move, error.message);
  }
  // Avec « Enregistrer sous », la réponse n'arrive qu'après le choix de
  // l'utilisateur : on ne l'attend pas, la fin est signalée par onChanged.
  chrome.downloads
    .download({ url: move.copyUrl, ...destinations.get(move.copyUrl), saveAs: Boolean(move.saveAs) })
    .catch((error) => serialized(async () => {
      if (await forget(move)) keepOriginal(move, error.message);
    }));
}

async function finishCopy(move, copy) {
  if (copy?.state !== 'complete' || copy.fileSize !== move.size) {
    return keepOriginal(move, copy?.error);
  }
  const original = await find(move.id);
  // Dans « Enregistrer sous », on peut choisir de remplacer l'original : le supprimer perdrait le fichier.
  const replaced = original?.filename.toLowerCase() === copy.filename.toLowerCase();
  try {
    if (!replaced) await chrome.downloads.removeFile(move.id);
    await chrome.downloads.erase({ id: move.id });
  } catch {
    notify(`« ${move.filename} » est rangé, mais l’original n’a pas pu être supprimé de Téléchargements.`);
  }
  await addHistory({
    id: copy.id,
    from: move.original,
    to: move.saveAs ? copy.filename : [move.folder, basename(copy.filename)].filter(Boolean).join('/'),
  });
}

function keepOriginal(move, error) {
  const cancelled = /cancel/i.test(error ?? '');
  notify(
    cancelled
      ? `Enregistrement annulé. « ${move.original} » reste dans Téléchargements.`
      : `« ${move.original} » n’a pas pu être rangé. Il reste dans Téléchargements.`,
  );
}
