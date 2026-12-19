import { getSettings, saveSettings } from '../lib/settings.js';

const $ = (selector) => document.querySelector(selector);
const settings = await getSettings();
const { history = [] } = await chrome.storage.local.get('history');

$('#enabled').checked = settings.enabled;
$('#enabled').addEventListener('change', (event) => saveSettings({ enabled: event.target.checked }));
$('#options').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('#no-key').hidden = Boolean(settings.keys[settings.provider]);
$('#empty').hidden = history.length > 0;
$('#history').append(...history.map(({ from, to }) => {
  const item = document.createElement('li');
  const origin = document.createElement('small');
  origin.className = 'muted';
  origin.textContent = from;
  item.append(to, origin);
  return item;
}));
