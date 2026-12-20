// Le document invisible sert à deux choses : copier les fichiers (blob:) et suivre le thème
// clair/sombre de Chrome, qu'un service worker ne peut pas lire. Un seul document à la fois.
let creating = null;

export async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: 'src/offscreen/offscreen.html',
      reasons: ['BLOBS', 'MATCH_MEDIA'],
      justification: 'Copier un fichier téléchargé et adapter l’icône au thème clair ou sombre.',
    })
    .catch((error) => {
      if (!String(error).includes('single offscreen')) throw error;
    })
    .finally(() => (creating = null));
  await creating;
}

/** Ferme le document (libère les copies en mémoire) puis le rouvre pour garder le suivi du thème. */
export async function resetOffscreen() {
  if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
  await ensureOffscreen();
}

// Essai demandé par Tom : icône sombre en permanence. Remettre FORCE_THEME = null pour suivre le thème.
const FORCE_THEME = 'dark';

export function setIconTheme(dark) {
  const theme = FORCE_THEME ?? (dark ? 'dark' : 'light');
  return chrome.action.setIcon({ path: { 16: `/src/icons/${theme}/16.png`, 32: `/src/icons/${theme}/32.png` } });
}
