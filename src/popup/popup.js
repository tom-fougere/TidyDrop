import { basename } from '../lib/paths.js';
import { getSettings, saveSettings } from '../lib/settings.js';
import { setIconTheme } from '../lib/offscreen.js';

const $ = (selector) => document.querySelector(selector);
setIconTheme(matchMedia('(prefers-color-scheme: dark)').matches);
const settings = await getSettings();
const { downloadsRoot = '' } = await chrome.storage.local.get('downloadsRoot');

function showPause(enabled) {
  $('#pause').title = enabled ? 'Mettre en pause' : 'Reprendre le rangement';
  $('#pause').setAttribute('aria-label', $('#pause').title);
  $('#pause').setAttribute('aria-pressed', String(!enabled));
  $('#state').classList.toggle('off', !enabled);
  $('#state-text').textContent = enabled ? 'Rangement actif' : 'En pause';
}
let enabled = settings.enabled;
showPause(enabled);
$('#pause').addEventListener('click', async () => {
  enabled = !enabled;
  showPause(enabled);
  await saveSettings({ enabled });
});
$('#open-downloads').addEventListener('click', () => chrome.downloads.showDefaultFolder());
$('#no-key').hidden = Boolean(settings.keys[settings.provider]);
$('#options').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('#sort').addEventListener('click', async () => {
  const url = chrome.runtime.getURL('src/sort/sort.html');
  const [tab] = await chrome.tabs.query({ url });
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
  window.close();
});

/** Sous-dossier dans Téléchargements ('' à la racine), ou chemin complet ailleurs. */
function folderOf(path) {
  const dir = path.replace(/[\\/][^\\/]*$/, '');
  if (dir === downloadsRoot) return '';
  const inside = downloadsRoot && dir.startsWith(downloadsRoot) && /^[\\/]/.test(dir.slice(downloadsRoot.length));
  return inside ? dir.slice(downloadsRoot.length + 1).replace(/\\/g, '/') : dir;
}

function line(text, className = '') {
  return Object.assign(document.createElement('span'), { textContent: text, className });
}

const items = (await chrome.downloads.search({ orderBy: ['-startTime'], limit: 30 }))
  .filter((item) => item.filename && item.exists && item.state !== 'interrupted')
  .slice(0, 3);

// Une tuile par dossier : le dossier une seule fois, puis ses fichiers, du plus récent au plus ancien.
const groups = new Map();
for (const item of items) {
  const folder = item.state === 'complete' ? folderOf(item.filename) : 'Téléchargement en cours';
  if (!groups.has(folder)) groups.set(folder, []);
  groups.get(folder).push(item);
}

$('#empty').hidden = items.length > 0;
$('#latest').append(...[...groups].map(([folder, files]) => {
  const li = document.createElement('li');
  if (folder) li.append(line(folder, 'folder'));
  li.append(...files.map((item) => {
    const button = document.createElement('button');
    button.title = `Afficher dans le dossier\n${item.filename}`;
    button.append(line(basename(item.filename)));
    button.addEventListener('click', () => chrome.downloads.show(item.id));
    return button;
  }));
  return li;
}));

// Largeur fixe : un chemin trop long défile au survol pour se lire en entier.
// Mesuré au survol, car l'accueil est encore masqué quand la liste est construite.
function prepareScroll(span) {
  const overflow = span.scrollWidth - span.clientWidth;
  span.classList.toggle('scrolls', overflow > 0);
  span.style.setProperty('--shift', `-${overflow}px`);
  span.style.setProperty('--duration', `${Math.max(1.5, overflow / 45)}s`);
}
for (const li of document.querySelectorAll('#latest li')) {
  const span = li.querySelector('.folder');
  if (!span) continue;
  li.addEventListener('pointerenter', () => prepareScroll(span));
  li.addEventListener('focusin', () => prepareScroll(span));
}
