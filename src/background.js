import { contentKind, isReadableSize, readContent } from './lib/content.js';
import { rememberFolder } from './lib/known.js';
import { learnRoot, PROBE_NAME, PROBE_URL, readFolders, resolveFolder } from './lib/folders.js';
import {
  basename, cleanStem, hostOf, isExcluded, joinPath, publicUrl, splitExtension,
} from './lib/paths.js';
import { describeFile, systemPrompt } from './lib/prompt.js';
import { classify } from './lib/providers.js';
import { addHistory, getSettings } from './lib/settings.js';
import { destinations, notify, scheduleMove } from './moves.js';
import { ensureOffscreen, updateIcon } from './lib/offscreen.js';

const COUNTDOWN_MS = 10_000;
// Chrome cesse d'attendre le nom au bout de 15 s.
const CHROME_LIMIT_MS = 14_000;
const LLM_TIMEOUT_MS = 25_000;

/** Propositions en cours, par identifiant de téléchargement. */
const jobs = new Map();
/** Dossier relatif où Chrome vient d'être envoyé, par identifiant de téléchargement. */
const placed = new Map();
const ports = new Set();
let windowId = null;
let presenting = null;

// ---------------------------------------------------------------- Interception

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  if (destinations.has(item.url)) {
    suggest(destinations.get(item.url));
    return false;
  }
  if (item.url === PROBE_URL) {
    suggest({ filename: PROBE_NAME, conflictAction: 'uniquify' });
    return false;
  }
  if (item.byExtensionId || item.incognito) {
    suggest();
    return false;
  }
  const deadline = Date.now() + CHROME_LIMIT_MS;
  intercept(item, suggest, deadline).catch((error) => {
    console.error('TidyDrop', error);
    if (!jobs.has(item.id)) suggest();
  });
  return true;
});

async function intercept(item, suggest, deadline) {
  const settings = await getSettings();
  const original = basename(item.filename) || 'fichier';
  const [stem, extension] = splitExtension(original);
  const hosts = [item.finalUrl, item.url, item.referrer].map((u) => hostOf(u ?? '')).filter(Boolean);

  if (!settings.enabled || !settings.keys[settings.provider] || isExcluded({ hosts, extension }, settings)) {
    suggest();
    return;
  }

  const job = {
    id: item.id,
    original,
    stem,
    extension,
    host: hosts[0] ?? '',
    size: item.fileSize > 0 ? item.fileSize : item.totalBytes,
    mime: item.mime,
    source: publicUrl(item.finalUrl || item.url),
    status: 'analyzing',
    folder: '',
    name: stem,
    reason: '',
    folders: [],
    expiresAt: null,
    suggest,
    limitTimer: setTimeout(() => land(job), deadline - Date.now()),
  };
  jobs.set(job.id, job);
  keepAlive();
  const title = activeTabTitle(hosts);
  broadcast();
  present();
  updateBadge();
  await analyze(job, settings, await title);
}

/** Seulement si l'onglet est bien celui du téléchargement : les autres ne regardent pas le LLM. */
async function activeTabTitle(hosts) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return hosts.includes(hostOf(tab?.url ?? '')) ? tab.title.slice(0, 200) : '';
  } catch {
    return '';
  }
}

/** Laisse Chrome enregistrer sous le nom d'origine ; le rangement se fera par déplacement. */
function land(job) {
  if (!job.suggest) return;
  clearTimeout(job.limitTimer);
  job.suggest();
  job.suggest = null;
}

// --------------------------------------------------------------------- Analyse

async function analyze(job, settings, pageTitle) {
  try {
    job.folders = (await readFolders()).folders;
    const attachment = await loadAttachment(job, settings);
    if (!jobs.has(job.id)) return;
    const result = await classify(settings.provider, {
      key: settings.keys[settings.provider],
      model: settings.models[settings.provider],
      system: systemPrompt(settings),
      text: describeFile({ ...job, pageTitle }, job.folders),
      attachment,
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });
    job.folder = resolveFolder(result.folder, job.folders).folder;
    job.name = cleanStem(result.name, job.extension, job.stem);
    job.reason = result.reason.slice(0, 160);
    job.status = 'ready';
  } catch (error) {
    // Sans proposition, le choix par défaut est le fichier d'origine dans Téléchargements.
    job.status = 'error';
    job.reason = error.message;
  }
  if (!jobs.has(job.id)) return;
  startCountdown(job);
  broadcast();
}

/** Le contenu n'est lisible qu'une fois le fichier enregistré : on le laisse donc arriver. */
async function loadAttachment(job, settings) {
  if (!settings.readContent) return null;
  if (!settings.contentKinds.includes(contentKind(job.extension))) return null;
  if (job.size > 0 && !isReadableSize(job.size)) return null;
  if (!(await chrome.extension.isAllowedFileSchemeAccess())) return null;
  land(job);
  for (let i = 0; i < 40 && jobs.has(job.id); i++) {
    const [item] = await chrome.downloads.search({ id: job.id });
    if (!item || item.state === 'interrupted') return null;
    if (item.state === 'complete') return readContent(item.filename, job.extension);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

function startCountdown(job) {
  job.expiresAt = Date.now() + COUNTDOWN_MS;
  job.countdown = setTimeout(() => accept(job, job.folder, job.name), COUNTDOWN_MS);
}

function holdCountdown(job) {
  clearTimeout(job.countdown);
  job.expiresAt = null;
}

// ------------------------------------------------------------------- Décisions

function close(job) {
  clearTimeout(job.countdown);
  jobs.delete(job.id);
  broadcast();
  updateBadge();
  // La page se referme d'elle-même : elle ne compte plus pour le prochain téléchargement.
  if (!jobs.size) ports.clear();
}

async function accept(job, rawFolder, rawName) {
  close(job);
  const { folder } = resolveFolder(rawFolder, job.folders);
  const filename = cleanStem(rawName, job.extension, job.stem) + job.extension;
  if (!folder && filename === job.original) return land(job);

  if (!job.suggest) {
    await scheduleMove({ id: job.id, original: job.original, folder, filename });
    return;
  }
  clearTimeout(job.limitTimer);
  placed.set(job.id, folder);
  job.suggest({ filename: joinPath(folder, filename), conflictAction: 'uniquify' });
  job.suggest = null;
  await rememberFolder(folder, job.id);
  await addHistory({ id: job.id, from: job.original, to: joinPath(folder, filename) });
}

function refuse(job) {
  close(job);
  land(job);
}

async function saveAs(job, rawName) {
  close(job);
  land(job);
  const filename = cleanStem(rawName, job.extension, job.stem) + job.extension;
  await scheduleMove({ id: job.id, original: job.original, folder: '', filename, saveAs: true });
}

chrome.downloads.onChanged.addListener((delta) => {
  if (delta.filename?.current && placed.has(delta.id)) {
    learnRoot(delta.filename.current, placed.get(delta.id));
    placed.delete(delta.id);
  }
  const job = jobs.get(delta.id);
  if (job && delta.state?.current === 'interrupted') {
    close(job);
    clearTimeout(job.limitTimer);
  }
});

// ------------------------------------------------------------------- Affichage

function view(job) {
  const { id, original, extension, host, status, folder, name, reason, folders, expiresAt } = job;
  return { id, original, extension, host, status, folder, name, reason, folders, expiresAt };
}

function broadcast() {
  const message = { jobs: [...jobs.values()].map(view), countdown: COUNTDOWN_MS };
  for (const port of ports) port.postMessage(message);
  if (!jobs.size) closeWindow();
}

// Fermée d'ici et non par la page : un téléchargement qui arrive au même instant
// rouvre ainsi une fenêtre au lieu de viser celle qui disparaît.
function closeWindow() {
  if (windowId === null) return;
  const id = windowId;
  windowId = null;
  chrome.windows.remove(id).catch(() => {});
}

function present() {
  presenting ??= openPopupOrWindow().finally(() => { presenting = null; });
  return presenting;
}

/** La proposition s'affiche sous l'icône ; une fenêtre séparée ne sert que si Chrome refuse. */
async function openPopupOrWindow() {
  if (ports.size && windowId === null) return;
  if (windowId === null) {
    try {
      await chrome.action.openPopup();
      for (let i = 0; i < 15; i++) {
        if (ports.size || !jobs.size) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    } catch {
      // Aucune fenêtre Chrome active, ou un autre menu est déjà ouvert.
    }
  }
  if (jobs.size) await createOrFocus();
}

async function createOrFocus() {
  const width = 440;
  const height = 430;
  if (windowId !== null) {
    try {
      await chrome.windows.update(windowId, { focused: true, drawAttention: true });
      return;
    } catch {
      windowId = null;
    }
  }
  try {
    const base = await chrome.windows.getLastFocused().catch(() => null);
    const options = { url: 'src/popup/popup.html', type: 'popup', width, height };
    const corner = { left: (base?.left ?? 0) + (base?.width ?? 0) - width - 24, top: (base?.top ?? 0) + 72 };
    // Chrome refuse une position hors écran, par exemple si la fenêtre est réduite.
    const win = await chrome.windows.create({ ...options, ...corner })
      .catch(() => chrome.windows.create(options));
    windowId = win.id;
    if (!jobs.size) closeWindow();
  } catch (error) {
    // Sans fenêtre, rien ne doit être renommé à l'insu de l'utilisateur.
    console.error('TidyDrop', error);
    for (const job of [...jobs.values()]) refuse(job);
    notify('La fenêtre de validation n’a pas pu s’ouvrir. Le fichier garde son nom d’origine.');
  }
}

chrome.windows.onRemoved.addListener((id) => {
  if (id === windowId) windowId = null;
});

/** Fermer la page ne vaut pas refus : une proposition en pause reprend son compte à rebours. */
function resumeCountdowns() {
  for (const job of jobs.values()) {
    if (job.status !== 'analyzing' && job.expiresAt === null) startCountdown(job);
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'review') return;
  ports.add(port);
  port.onDisconnect.addListener(() => {
    ports.delete(port);
    if (!ports.size) resumeCountdowns();
  });
  port.onMessage.addListener((message) => {
    const job = jobs.get(message.id);
    if (!job) return;
    if (message.type === 'hold') {
      holdCountdown(job);
      // Chrome ferme la mini-page au moindre clic ailleurs : on garde la saisie.
      job.folder = message.folder;
      job.name = message.name;
      broadcast();
    } else if (message.type === 'accept') accept(job, message.folder, message.name);
    else if (message.type === 'refuse') refuse(job);
    else if (message.type === 'saveAs') saveAs(job, message.name);
  });
  broadcast();
});

/** Un service worker inactif est arrêté après 30 s ; un appel d'API relance ce délai. */
let aliveTimer = null;
function keepAlive() {
  aliveTimer ??= setInterval(() => {
    if (jobs.size) return chrome.runtime.getPlatformInfo();
    clearInterval(aliveTimer);
    aliveTimer = null;
  }, 20_000);
}

// ---------------------------------------------------------------- Installation

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});

async function updateBadge() {
  const { enabled, keys, provider } = await getSettings();
  const waiting = jobs.size ? String(jobs.size) : '';
  const text = waiting || (!keys[provider] ? '!' : enabled ? '' : 'II');
  await chrome.action.setBadgeBackgroundColor({ color: waiting ? '#166552' : keys[provider] ? '#6b7280' : '#b45309' });
  await chrome.action.setBadgeText({ text });
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) updateBadge();
});
updateBadge();

// Icône claire ou sombre selon le thème (voir updateIcon).
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'theme') updateIcon({ system: message.dark });
  if (message.type === 'theme-page') updateIcon({ page: message.dark });
});
ensureOffscreen();
