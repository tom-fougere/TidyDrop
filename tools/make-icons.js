// Régénère src/icons/ à partir du dessin ci-dessous :  node tools/make-icons.js
// Le cadre (viewBox) colle au dessin pour qu'il occupe toute l'icône.
// Bac gris + flèche vert sapin, en version claire et sombre (comme les icônes de Chrome).
const { chromium } = require('playwright');
const path = require('path');

const svg = (fg, accent) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2.2 1.6 19.6 19.6">
<path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<g fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11"/><path d="M7.5 9.5 12 14l4.5-4.5"/></g></svg>`;
const THEMES = { light: svg('#474747', '#1d5c43'), dark: svg('#6b7075', '#6fcf9f') };
// Version utilisée pour les icônes du manifest (16/48/128) : sombre pour l'essai en cours.
const ICON_THEME = 'dark';
const ICONS = path.join(__dirname, '..', 'src', 'icons');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const render = async (code, size, file) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${code}`);
    await page.screenshot({ path: path.join(ICONS, file), omitBackground: true });
  };
  for (const [theme, code] of Object.entries(THEMES)) for (const size of [16, 32]) await render(code, size, `${theme}/${size}.png`);
  for (const size of [16, 48, 128]) await render(THEMES[ICON_THEME], size, `${size}.png`);
  await browser.close();
})();
