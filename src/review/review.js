import { getSettings, getUsedFolders, mergeFolders } from '../lib/settings.js';

const list = document.querySelector('#jobs');
const template = document.querySelector('#card');
const cards = new Map();
let countdown = 10_000;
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
  // Dès que l'utilisateur corrige, on lui laisse tout son temps.
  $('.proposal').addEventListener('pointerdown', () => send('hold'));
  $('.proposal').addEventListener('input', () => {
    $('.new').hidden = true;
    send('hold');
  });
  // Les champs ont une valeur utile même si l'on choisit pendant l'analyse.
  form.elements.name.value = job.name;
  list.append(form);
  return { form, $, job };
}

function render({ jobs, countdown: total }) {
  countdown = total;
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
  $('.new').hidden = !job.isNewFolder;
  $('.reason').textContent = job.reason;
  form.classList.toggle('error', job.status === 'error');
  $('.accept').disabled = false;
}

function tick() {
  for (const { $, job } of cards.values()) {
    const left = job.expiresAt === null ? null : Math.max(0, job.expiresAt - Date.now());
    $('.label').textContent = left === null ? 'Valider' : `Valider (${Math.ceil(left / 1000)} s)`;
    $('.fill').style.transform = `scaleX(${left === null ? 0 : left / countdown})`;
  }
}

setInterval(tick, 100);
connect();

const folders = mergeFolders(await getUsedFolders(), (await getSettings()).categories);
document.querySelector('#folders').append(...folders.map((folder) => new Option('', folder)));
