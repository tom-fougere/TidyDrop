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

// Le document invisible ne voit que le mode de Windows. Les pages de l'extension (popup, options,
// tri) voient le vrai mode de Chrome. Si, la dernière fois qu'une page s'est ouverte, les deux
// différaient, Chrome a un mode forcé (Clair ou Sombre) : on suit la page. Sinon on suit Windows.
export async function updateIcon({ system, page }) {
  const { iconTheme = {} } = await chrome.storage.local.get('iconTheme');
  if (system !== undefined) iconTheme.system = system;
  if (page !== undefined) Object.assign(iconTheme, { page, systemAtPage: iconTheme.system });
  await chrome.storage.local.set({ iconTheme });
  const forced = iconTheme.page !== undefined && iconTheme.systemAtPage !== undefined && iconTheme.page !== iconTheme.systemAtPage;
  const dark = forced ? iconTheme.page : iconTheme.system ?? iconTheme.page ?? false;
  const theme = dark ? 'dark' : 'light';
  return chrome.action.setIcon({ path: { 16: `/src/icons/${theme}/16.png`, 32: `/src/icons/${theme}/32.png` } });
}

/** À appeler depuis une page de l'extension : signale le mode réel de Chrome. */
export function reportPageTheme() {
  chrome.runtime.sendMessage({ type: 'theme-page', dark: matchMedia('(prefers-color-scheme: dark)').matches }).catch(() => {});
}
