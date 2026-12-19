import { cleanFolder } from '../lib/paths.js';
import { listModels } from '../lib/providers.js';
import { DEFAULTS, getSettings, getUsedFolders, saveSettings } from '../lib/settings.js';

const form = document.querySelector('#form');
const f = form.elements;
const $ = (selector) => document.querySelector(selector);
const lines = (text) => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))];

const settings = await getSettings();
// Clé et modèle de chaque fournisseur, gardés quand on passe de l'un à l'autre.
const keys = { ...settings.keys };
const models = { ...settings.models };
let provider = settings.provider;

function showProvider() {
  f.provider.value = provider;
  f.key.value = keys[provider];
  f.key.placeholder = provider === 'claude' ? 'sk-ant-…' : 'sk-…';
  f.model.value = models[provider];
  $('#models').replaceChildren();
  $('#test-result').textContent = '';
}

function keepProvider() {
  keys[provider] = f.key.value.trim();
  models[provider] = f.model.value.trim() || DEFAULTS.models[provider];
}

async function showUsedFolders() {
  const { length } = await getUsedFolders();
  $('#used').textContent = length ? `${length} dossier${length > 1 ? 's' : ''} en mémoire` : 'Aucun dossier en mémoire';
  $('#forget').disabled = !length;
}

showProvider();
f.categories.value = settings.categories.join('\n');
f.namingRule.value = settings.namingRule;
f.readContent.checked = settings.readContent;
for (const box of f.contentKinds) box.checked = settings.contentKinds.includes(box.value);
$('#kinds').disabled = !settings.readContent;
f.excludedSites.value = settings.excludedSites.join('\n');
f.excludedExtensions.value = settings.excludedExtensions.join(', ');
showUsedFolders();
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
$('#forget').addEventListener('click', async () => {
  await chrome.storage.local.remove('usedFolders');
  showUsedFolders();
});

$('#test').addEventListener('click', async () => {
  const out = $('#test-result');
  out.className = '';
  if (!f.key.value.trim()) {
    out.className = 'bad';
    out.textContent = 'Saisissez d’abord une clé API.';
    return;
  }
  out.textContent = 'Test en cours…';
  try {
    const ids = await listModels(provider, f.key.value.trim());
    $('#models').replaceChildren(...ids.map((id) => new Option('', id)));
    const known = ids.includes(f.model.value.trim());
    out.className = known ? '' : 'bad';
    out.textContent = known
      ? `Clé valide, ${ids.length} modèles disponibles.`
      : `Clé valide, mais « ${f.model.value} » n’est pas dans la liste. Choisissez un autre modèle.`;
  } catch (error) {
    out.className = 'bad';
    out.textContent = error.message;
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  keepProvider();
  await saveSettings({
    provider,
    keys,
    models,
    categories: lines(f.categories.value).map(cleanFolder).filter(Boolean),
    namingRule: f.namingRule.value.trim() || DEFAULTS.namingRule,
    readContent: f.readContent.checked,
    contentKinds: [...f.contentKinds].filter((box) => box.checked).map((box) => box.value),
    excludedSites: lines(f.excludedSites.value)
      .map((site) => site.toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '').replace(/^(\*\.|www\.)/, '')),
    excludedExtensions: f.excludedExtensions.value.toLowerCase().split(/[\s,;]+/).map((e) => e.replace(/^\./, '')).filter(Boolean),
  });
  $('#saved').textContent = keys[provider] ? 'Réglages enregistrés.' : 'Enregistré. Sans clé API, les téléchargements ne sont pas rangés.';
});
