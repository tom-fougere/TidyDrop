import { readFolders } from '../lib/folders.js';
import { listModels, PROVIDERS } from '../lib/providers.js';
import { countdownMs, DEFAULTS, getSettings, saveSettings } from '../lib/settings.js';
import { reportPageTheme } from '../lib/offscreen.js';
import { localizePage, t } from '../lib/i18n.js';

localizePage();
reportPageTheme();

const form = document.querySelector('#form');
const f = form.elements;
const $ = (selector) => document.querySelector(selector);
const lines = (text) => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))];

const settings = await getSettings();
// Clé et modèle de chaque fournisseur, gardés quand on passe de l'un à l'autre.
const keys = { ...settings.keys };
const models = { ...settings.models };
const consent = { ...settings.consent };
const NAMES = { claude: 'Anthropic (Claude)', openai: 'OpenAI' };
$('#privacy').href = t('privacyUrl');
let provider = settings.provider;

const CHEAPEST = [DEFAULTS.models.claude, DEFAULTS.models.openai];

function showModels(list) {
  const selected = models[provider];
  // Un modèle enregistré mais absent de la liste reste visible : on ne le change pas en silence.
  const all = list.some((m) => m.id === selected) ? list : [{ id: selected, label: selected }, ...list];
  f.model.replaceChildren(...all.map(({ id, label }) => new Option(
    CHEAPEST.includes(id) ? t('cheap', label) : label, id, false, id === selected,
  )));
}

let request = 0;

/** Charge les modèles du compte. Sans clé valide, la liste de base reste affichée. */
async function loadModels() {
  const out = $('#models-status');
  const key = f.key.value.trim();
  const current = ++request;
  out.className = 'muted';
  if (!key) {
    out.textContent = t('enterKey');
    return;
  }
  out.textContent = t('loadingModels');
  try {
    const list = await listModels(provider, key);
    // Clé ou fournisseur changés entre-temps : cette réponse ne vaut plus.
    if (current !== request) return;
    showModels(list);
    const known = list.some((m) => m.id === models[provider]);
    out.className = known ? 'muted' : 'bad';
    out.textContent = known
      ? t('keyValid', list.length)
      : t('keyValidMissing');
  } catch (error) {
    if (current !== request) return;
    out.className = 'bad';
    out.textContent = error.message;
  }
}

function showProvider() {
  f.provider.value = provider;
  f.key.value = keys[provider];
  f.key.placeholder = provider === 'claude' ? 'sk-ant-…' : 'sk-…';
  f.consent.checked = consent[provider];
  $('#sent-intro').textContent = t('sentIntro', NAMES[provider]);
  $('#consent-label').textContent = t('consent', NAMES[provider]);
  showModels(PROVIDERS[provider].models);
  loadModels();
}

function keepProvider() {
  keys[provider] = f.key.value.trim();
  models[provider] = f.model.value;
  consent[provider] = f.consent.checked;
}

async function showFolders() {
  try {
    const { root, folders } = await readFolders();
    const count = folders.length > 1 ? t('foldersFound', folders.length) : folders.length ? t('folderFound') : t('noFolders');
    $('#folders').textContent = root ? t('foldersIn', count, root) : t('foldersKnown', count);
  } catch (error) {
    $('#folders').textContent = error.message;
  }
}

showProvider();
f.countdown.value = settings.countdown;
f.namingRule.value = settings.namingRule;
f.folderRule.value = settings.folderRule;
f.readContent.checked = settings.readContent;
for (const box of f.contentKinds) box.checked = settings.contentKinds.includes(box.value);
$('#kinds').disabled = !settings.readContent;
f.excludedSites.value = settings.excludedSites.join('\n');
f.excludedExtensions.value = settings.excludedExtensions.join(', ');
showFolders();
$('#file-access').hidden = await chrome.extension.isAllowedFileSchemeAccess();

f.provider.addEventListener('change', () => {
  keepProvider();
  provider = f.provider.value;
  showProvider();
});
f.readContent.addEventListener('change', () => { $('#kinds').disabled = !f.readContent.checked; });
form.addEventListener('input', () => { $('#saved').textContent = ''; });
$('#open-details').addEventListener('click', () => {
  chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
});
f.model.addEventListener('change', () => { models[provider] = f.model.value; });
f.key.addEventListener('change', loadModels);
$('#refresh').addEventListener('click', loadModels);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  keepProvider();
  await saveSettings({
    provider,
    keys,
    models,
    consent,
    countdown: countdownMs({ countdown: f.countdown.value }) / 1000,
    namingRule: f.namingRule.value.trim() || DEFAULTS.namingRule,
    folderRule: f.folderRule.value.trim() || DEFAULTS.folderRule,
    readContent: f.readContent.checked,
    contentKinds: [...f.contentKinds].filter((box) => box.checked).map((box) => box.value),
    excludedSites: lines(f.excludedSites.value)
      .map((site) => site.toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '').replace(/^(\*\.|www\.)/, '')),
    excludedExtensions: f.excludedExtensions.value.toLowerCase().split(/[\s,;]+/).map((e) => e.replace(/^\./, '')).filter(Boolean),
  });
  f.countdown.value = countdownMs({ countdown: f.countdown.value }) / 1000;
  for (const rule of ['namingRule', 'folderRule']) {
    if (!f[rule].value.trim()) f[rule].value = DEFAULTS[rule];
  }
  $('#saved').textContent = t(!keys[provider] ? 'savedNoKey' : !consent[provider] ? 'savedNoConsent' : 'saved');
});
