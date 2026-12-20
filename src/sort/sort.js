import { looseFiles, readFolders, resolveFolder } from '../lib/folders.js';
import { cleanStem, hostOf, isExcluded, splitExtension } from '../lib/paths.js';
import { describeFiles, systemPrompt } from '../lib/prompt.js';
import { classifyMany } from '../lib/providers.js';
import { getSettings } from '../lib/settings.js';
import { reportPageTheme } from '../lib/offscreen.js';
import { moveExisting, StopError } from './move-existing.js';

reportPageTheme();

const BATCH = 25;
const MAX_SIZE = 1024 ** 3;
const $ = (selector) => document.querySelector(selector);
const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

const settings = await getSettings();
const providerName = { claude: 'Claude', openai: 'OpenAI' }[settings.provider];
let existing = [];
let rows = [];
let running = false;
let stopped = false;

function fail(error) {
  $('#message').textContent = error.message;
  $('#message').hidden = false;
}

// ---------------------------------------------------------------------- Lecture

/** Fichiers que Chrome connaît : leur site d'origine aide à les classer. */
async function knownDownloads() {
  const items = await chrome.downloads.search({ state: 'complete', orderBy: ['startTime'], limit: 0 });
  return new Map(items.map((item) => [item.filename.toLowerCase(), item]));
}

async function start() {
  const { root, folders } = await readFolders();
  existing = folders;
  const known = await knownDownloads();
  const separator = root.includes('\\') ? '\\' : '/';
  const files = await looseFiles(root);

  rows = files.flatMap(({ name, size }) => {
    const path = root + separator + name;
    const item = known.get(path.toLowerCase());
    const hosts = item ? [item.finalUrl, item.url, item.referrer].map((u) => hostOf(u ?? '')).filter(Boolean) : [];
    const [stem, extension] = splitExtension(name);
    if (size > MAX_SIZE || isExcluded({ hosts, extension }, settings)) return [];
    return [{ path, original: name, size, stem, extension, host: hosts[0] ?? '', downloadId: item?.id }];
  });
  rows.forEach(addRow);

  const ignored = files.length - rows.length;
  const note = ignored ? ` Laissés de côté (plus de 1 Go ou exclus par vos options) : ${ignored}.` : '';
  if (!rows.length) {
    $('#intro').textContent = `Aucun fichier à trier directement dans ${root}.${note}`;
    return;
  }
  $('#intro').textContent = `${plural(rows.length, 'fichier')} dans ${root}. L’analyse envoie à ${providerName} leurs noms, leur site d’origine et les noms de vos dossiers. Vous vérifierez tout avant le moindre déplacement.${note}`;
  $('#table').hidden = false;
  refresh();
  if (settings.keys[settings.provider]) $('#analyze').hidden = false;
  else fail(new Error('Ajoutez d’abord une clé API dans les options de TidyDrop.'));
}

// --------------------------------------------------------------------- Affichage

function addRow(row) {
  const tr = $('#row').content.firstElementChild.cloneNode(true);
  const q = (selector) => tr.querySelector(selector);
  Object.assign(row, {
    tr, box: q('.pick input'), folder: q('.folder'), name: q('.stem'), status: q('.status'), result: q('.result'),
  });
  q('.original').textContent = row.original;
  q('.ext').textContent = row.extension;
  row.box.setAttribute('aria-label', `Trier ${row.original}`);
  row.name.value = row.stem;
  row.box.addEventListener('change', refresh);
  row.folder.addEventListener('input', refresh);
  row.name.addEventListener('input', refresh);
  $('#rows').append(tr);
}

function target(row) {
  return {
    ...resolveFolder(row.folder.value, existing),
    filename: cleanStem(row.name.value, row.extension, row.stem) + row.extension,
  };
}

const selected = () => rows.filter((row) => row.box.checked && !row.done);

function changes(row) {
  const { folder, filename } = target(row);
  return Boolean(folder) || filename !== row.original;
}

function refresh() {
  const chosen = selected();
  for (const row of rows) {
    if (row.done) continue;
    const { folder, isNew, parent } = target(row);
    row.tr.classList.toggle('off', !row.box.checked);
    row.status.classList.toggle('new', isNew);
    if (!folder) row.status.textContent = 'Reste dans Téléchargements';
    else if (!isNew) row.status.textContent = 'Dossier existant';
    else row.status.textContent = parent ? `Nouveau dossier dans « ${parent} »` : 'Nouveau dossier';
  }
  $('#all').checked = chosen.length > 0 && chosen.length === rows.filter((row) => !row.done).length;
  $('#analyze').textContent = `Analyser ${plural(chosen.length, 'fichier')}`;
  $('#analyze').disabled = running || !chosen.length;
  const moving = chosen.filter(changes);
  $('#apply').textContent = moving.length ? `Ranger ${plural(moving.length, 'fichier')}` : 'Rien à ranger';
  $('#apply').disabled = running || !moving.length;
}

function setRunning(value, max = 1) {
  running = value;
  stopped = false;
  $('#stop').hidden = !value;
  $('#progress').hidden = !value;
  $('#progress').max = max;
  $('#progress').value = 0;
  $('#all').disabled = value;
  for (const row of rows) {
    for (const input of [row.box, row.folder, row.name]) input.disabled = value || Boolean(row.done);
  }
  refresh();
}

function report(row, text, bad = false) {
  row.result.textContent = text;
  row.result.hidden = !text;
  row.result.classList.toggle('bad', bad);
}

// ----------------------------------------------------------------------- Analyse

async function analyze() {
  $('#message').hidden = true;
  const chosen = selected();
  setRunning(true, chosen.length);
  // Les dossiers proposés servent aux lots suivants, pour éviter « Facture » puis « Factures ».
  const folders = [...existing];
  try {
    for (let i = 0; i < chosen.length && !stopped; i += BATCH) {
      const batch = chosen.slice(i, i + BATCH);
      const answers = await classifyMany(settings.provider, {
        key: settings.keys[settings.provider],
        model: settings.models[settings.provider],
        system: systemPrompt(settings),
        text: describeFiles(batch.map((row, j) => ({ number: j + 1, name: row.original, host: row.host })), folders),
        signal: AbortSignal.timeout(120_000),
      });
      batch.forEach((row, j) => {
        const answer = answers.get(j + 1);
        report(row, answer ? '' : 'Pas de proposition', !answer);
        if (!answer) return;
        const { folder } = resolveFolder(answer.folder, folders);
        if (folder && !folders.includes(folder)) folders.push(folder);
        row.folder.value = folder;
        row.name.value = cleanStem(answer.name, row.extension, row.stem);
        row.analyzed = true;
      });
      $('#progress').value = i + batch.length;
    }
  } catch (error) {
    fail(error);
  }
  if (rows.some((row) => row.analyzed)) {
    // Sans proposition reçue, un fichier ne doit pas partir.
    for (const row of rows) row.box.checked = Boolean(row.analyzed);
    $('#table').classList.add('proposed');
    $('#folders').replaceChildren(...folders.map((folder) => new Option('', folder)));
    $('#analyze').hidden = true;
    $('#apply').hidden = false;
    $('#intro').textContent = 'Vérifiez les propositions, corrigez ou décochez, puis lancez le rangement. Les fichiers déplacés prendront la date du jour.';
  }
  setRunning(false);
}

// -------------------------------------------------------------------- Rangement

async function apply() {
  $('#message').hidden = true;
  const chosen = selected().filter(changes);
  setRunning(true, chosen.length);
  let moved = 0;
  let failed = 0;
  for (const row of chosen) {
    if (stopped) break;
    const { folder, filename } = target(row);
    try {
      const name = await moveExisting(row, folder, filename);
      row.done = true;
      moved += 1;
      row.status.hidden = true;
      report(row, `Rangé : ${folder ? `${folder}/` : ''}${name}`);
    } catch (error) {
      report(row, error.message, true);
      if (error instanceof StopError) {
        fail(error);
        break;
      }
      failed += 1;
    }
    row.box.checked = false;
    $('#progress').value += 1;
  }
  existing = await readFolders().then((read) => read.folders, () => existing);
  const left = chosen.length - moved - failed;
  $('#intro').textContent = [
    `${plural(moved, 'fichier rangé', 'fichiers rangés')}.`,
    failed && `${plural(failed, 'échec')}, à lire dans la liste.`,
    left && `${plural(left, 'fichier')} non traité${left > 1 ? 's' : ''}.`,
  ].filter(Boolean).join(' ');
  setRunning(false);
}

$('#analyze').addEventListener('click', analyze);
$('#apply').addEventListener('click', apply);
$('#stop').addEventListener('click', () => {
  stopped = true;
  $('#stop').hidden = true;
});
$('#all').addEventListener('change', (event) => {
  for (const row of rows) if (!row.done) row.box.checked = event.target.checked;
  refresh();
});
addEventListener('beforeunload', (event) => {
  if (running) event.preventDefault();
});

start().catch((error) => {
  $('#intro').textContent = 'Le tri n’a pas pu démarrer.';
  fail(error);
});
