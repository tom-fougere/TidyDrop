// Déplacement d'un fichier déjà arrivé dans Téléchargements.
//
// Chrome n'offre pas de « déplacer » : on télécharge file://original vers la
// destination, puis on supprime l'original une fois la copie terminée et vérifiée.
// L'état vit dans storage.session, car un gros téléchargement peut durer plus
// longtemps que le service worker.

import { basename, toFileUrl } from './lib/paths.js';
import { addHistory, rememberFolder } from './lib/settings.js';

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

chrome.downloads.onChanged.addListener((delta) => {
  if (delta.state) serialized(async () => advance(await find(delta.id), delta.id));
});

async function advance(item, id) {
  const moves = await load();
  const move = moves.find((m) => m.id === id || m.copyId === id);
  if (!move || item?.state === 'in_progress') return;
  const drop = () => store(moves.filter((m) => m !== move));

  if (move.copyId === id) {
    await drop();
    return finishCopy(move, item);
  }
  if (move.copyId) return;
  if (!item || item.state === 'interrupted') return drop();
  await startCopy(move, item, moves, drop);
}

async function startCopy(move, item, moves, drop) {
  if (!(await chrome.extension.isAllowedFileSchemeAccess())) {
    await drop();
    notify(`« ${basename(item.filename)} » est resté dans Téléchargements. Autorisez l’accès aux URL de fichier dans les options de TidyDrop.`);
    return;
  }
  const options = { url: toFileUrl(item.filename), conflictAction: 'uniquify' };
  // Avec « Enregistrer sous », la réponse n'arrive qu'après le choix de
  // l'utilisateur : on ne bloque donc pas la file.
  const started = chrome.downloads.download(
    move.saveAs
      ? { ...options, filename: move.filename, saveAs: true }
      : { ...options, filename: move.folder ? `${move.folder}/${move.filename}` : move.filename },
  );
  move.copyId = -1;
  await store(moves);
  started.then(
    (copyId) => serialized(async () => {
      const current = await load();
      const mine = current.find((m) => m.id === move.id);
      if (!mine) return;
      mine.copyId = copyId;
      mine.size = item.fileSize;
      await store(current);
      await advance(await find(copyId), copyId);
    }),
    (error) => serialized(async () => {
      await store((await load()).filter((m) => m.id !== move.id));
      keepOriginal(move, error.message);
    }),
  );
}

async function finishCopy(move, copy) {
  if (copy?.state !== 'complete' || copy.fileSize !== move.size) {
    return keepOriginal(move, copy?.error);
  }
  try {
    await chrome.downloads.removeFile(move.id);
    await chrome.downloads.erase({ id: move.id });
  } catch {
    notify(`« ${move.filename} » est rangé, mais l’original n’a pas pu être supprimé de Téléchargements.`);
  }
  if (!move.saveAs) await rememberFolder(move.folder);
  await addHistory({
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
