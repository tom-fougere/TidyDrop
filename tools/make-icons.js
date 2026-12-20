// Régénère src/icons/ à partir du dessin ci-dessous :  node tools/make-icons.js
// Le cadre (viewBox) colle au dessin pour qu'il occupe toute l'icône.
// Bac gris + flèche vert sapin, en version claire et sombre (comme les icônes de Chrome).
const { chromium } = require('playwright');
const path = require('path');

const svg = (fg, accent) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2.2 1.6 19.6 19.6">
<path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
<g fill="none" stroke="${accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11"/><path d="M7.5 9.5 12 14l4.5-4.5"/></g></svg>`;
const THEMES = { light: svg('#474747', '#1d5c43'), dark: svg('#9aa0a6', '#6fcf9f') };
// Version utilisée pour les icônes du manifest (16/48/128) : version claire.
const ICON_THEME = 'light';
const ICONS = path.join(__dirname, '..', 'src', 'icons');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // pad : marge transparente autour du dessin (le Chrome Web Store veut 96 px de dessin dans 128 px).
  const render = async (code, size, file, pad = 0) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>*{margin:0}svg{display:block;width:${size - 2 * pad}px;height:${size - 2 * pad}px;margin:${pad}px}</style>${code}`);
    await page.screenshot({ path: path.join(ICONS, file), omitBackground: true });
  };
  for (const [theme, code] of Object.entries(THEMES)) for (const size of [16, 32]) await render(code, size, `${theme}/${size}.png`);
  for (const size of [16, 48]) await render(THEMES[ICON_THEME], size, `${size}.png`);
  await render(THEMES[ICON_THEME], 128, '128.png', 16);
  await browser.close();
})();
