import { basename } from '../lib/paths.js';
import { getSettings, saveSettings } from '../lib/settings.js';

const $ = (selector) => document.querySelector(selector);
const settings = await getSettings();
const { history = [], downloadsRoot = '' } = await chrome.storage.local.get(['history', 'downloadsRoot']);

$('#enabled').checked = settings.enabled;
$('#enabled').addEventListener('change', (event) => saveSettings({ enabled: event.target.checked }));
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

function folderOf(path) {
  const dir = path.replace(/[\\/][^\\/]*$/, '');
  if (dir === downloadsRoot) return 'Téléchargements';
  const inside = downloadsRoot && /^[\\/]/.test(dir.slice(downloadsRoot.length)) && dir.startsWith(downloadsRoot);
  return (inside ? dir.slice(downloadsRoot.length + 1) : dir).replace(/\\/g, '/');
}

function line(text, className = '') {
  return Object.assign(document.createElement('span'), { textContent: text, className });
}

const items = (await chrome.downloads.search({ orderBy: ['-startTime'], limit: 30 }))
  .filter((item) => item.filename && item.exists && item.state !== 'interrupted')
  .slice(0, 3);

const last = items.find((item) => item.state === 'complete');
if (last) {
  $('#last-folder').hidden = false;
  $('#last-folder').title = last.filename;
  $('#last-name').textContent = folderOf(last.filename);
  $('#last-folder').addEventListener('click', () => chrome.downloads.show(last.id));
}

$('#empty').hidden = items.length > 0;
$('#latest').append(...items.map((item) => {
  const name = basename(item.filename);
  const original = history.find((entry) => entry.id === item.id)?.from;
  const button = document.createElement('button');
  button.title = `Afficher dans le dossier\n${item.filename}`;
  button.append(line(name), line(item.state === 'complete' ? folderOf(item.filename) : 'Téléchargement en cours', 'muted'));
  if (original && original !== name) button.append(line(`Avant : ${original}`, 'muted'));
  button.addEventListener('click', () => chrome.downloads.show(item.id));
  const li = document.createElement('li');
  li.append(button);
  return li;
}));
