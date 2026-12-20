// Textes de l'interface : _locales/<langue>/messages.json, selon la langue de Chrome
// (anglais par défaut, français si Chrome est en français).

/** Texte traduit ; $1, $2… sont remplacés par les arguments. */
export const t = (key, ...substitutions) => chrome.i18n.getMessage(key, substitutions.map(String)) || key;

/** 'fr' ou 'en' : sert aussi à choisir la langue des consignes envoyées au modèle. */
export const LANG = chrome.i18n.getUILanguage().toLowerCase().startsWith('fr') ? 'fr' : 'en';

/** Remplit les éléments marqués data-i18n (texte), data-i18n-title, -placeholder et -aria-label. */
export function localizePage(root = document) {
  document.documentElement.lang = LANG;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const attr of ['title', 'placeholder', 'aria-label']) {
    const data = `i18n${attr.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())}`;
    for (const el of root.querySelectorAll(`[data-i18n-${attr}]`)) el.setAttribute(attr, t(el.dataset[data]));
  }
  const title = document.querySelector('title[data-i18n]');
  if (title) document.title = title.textContent;
}
