// Propositions en cours. Sans téléchargement à ranger, la page montre l'accueil (popup.js).

import { resolveFolder } from '../lib/folders.js';
import { localizePage, t } from '../lib/i18n.js';

const review = document.querySelector('#review');
const list = document.querySelector('#cards');
const template = document.querySelector('#card');
localizePage(template.content);
const home = document.querySelector('#home');
const cards = new Map();
let port;

function connect() {
  port = chrome.runtime.connect({ name: 'review' });
  port.onMessage.addListener(render);
  // Le service worker a redémarré : la reconnexion renvoie l'état réel.
  port.onDisconnect.addListener(() => setTimeout(connect, 300));
}

function createCard(job) {
  const form = template.content.firstElementChild.cloneNode(true);
  const $ = (selector) => form.querySelector(selector);
  const send = (type) => port.postMessage({
    type, id: job.id, folder: form.elements.folder.value, name: form.elements.name.value,
  });
  $('.original').textContent = job.original;
  $('.host').textContent = job.host;
  $('.ext').textContent = job.extension;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!$('.accept').disabled) send('accept');
  });
  $('.refuse').addEventListener('click', () => send('refuse'));
  $('.save-as').addEventListener('click', () => send('saveAs'));
  // La croix refuse le dossier : le fichier, renommé, ira à la racine de Téléchargements.
  $('.clear').addEventListener('click', () => {
    form.elements.folder.value = '';
    form.elements.name.focus();
    showFolderStatus(cards.get(job.id));
    send('edit');
  });
  // Le compte à rebours continue : il appliquera ce qui est saisi.
  $('.proposal').addEventListener('input', () => {
    showFolderStatus(cards.get(job.id));
    send('edit');
  });
  // Les champs ont une valeur utile même si l'on choisit pendant l'analyse.
  form.elements.name.value = job.name;
  list.append(form);
  return { form, $, job };
}

function render({ jobs }) {
  // Tout est décidé : la page se referme, comme elle s'était ouverte.
  if (cards.size && !jobs.length) return window.close();
  home.hidden = jobs.length > 0;
  review.hidden = !jobs.length;
  for (const [id, card] of cards) {
    if (!jobs.some((job) => job.id === id)) {
      card.form.remove();
      cards.delete(id);
    }
  }
  for (const job of jobs) {
    const card = cards.get(job.id) ?? createCard(job);
    const isFirstProposal = card.job.status === 'analyzing' && job.status !== 'analyzing';
    const isNew = !cards.has(job.id);
    cards.set(job.id, card);
    card.job = job;
    if (job.status !== 'analyzing' && (isFirstProposal || isNew)) showProposal(card);
  }
  tick();
}

function showProposal({ form, $, job }) {
  $('.analyzing').hidden = true;
  $('.proposal').hidden = false;
  form.elements.folder.value = job.folder;
  form.elements.name.value = job.name;
  document.querySelector('#folders').replaceChildren(...job.folders.map((folder) => new Option('', folder)));
  showFolderStatus({ form, $, job });
  $('.reason').textContent = job.reason;
  form.classList.toggle('error', job.status === 'error');
  $('.accept').disabled = false;
}

/** Dit toujours si le fichier rejoint un dossier existant ou si un dossier va être créé. */
function showFolderStatus({ form, $, job }) {
  const { folder, parent, isNew } = resolveFolder(form.elements.folder.value, job.folders);
  const status = $('.status');
  status.classList.toggle('new', isNew);
  status.classList.toggle('root', !folder);
  if (!folder) status.textContent = t('statusRoot');
  else if (!isNew) status.textContent = t('statusExisting');
  else if (parent) status.textContent = t('statusNewIn', parent);
  else status.textContent = t('statusNew');
}

function tick() {
  for (const { $, job } of cards.values()) {
    const left = job.expiresAt === null ? null : Math.max(0, job.expiresAt - Date.now());
    $('.label').textContent = left === null ? t('accept') : t('acceptIn', Math.ceil(left / 1000));
    $('.fill').style.transform = `scaleX(${left === null ? 0 : left / job.countdown})`;
  }
}

setInterval(tick, 100);
connect();
