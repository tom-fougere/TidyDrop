"""Images de la fiche du Chrome Web Store, à partir de la vraie extension.

    python tools/store-images.py [chemin de chrome]            # anglais
    LANG_STORE=fr python tools/store-images.py [chemin de chrome]

Profil jetable, faux site et faux LLM (aucun appel payant). Écrit dans store/images/<langue> :
captures 1280×800, petite vignette 440×280 et grande vignette 1400×560.
"""
import base64, http.server, json, os, shutil, socket, subprocess, sys, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tests'))
from cdp import connect  # noqa: E402

CHROME = sys.argv[1] if len(sys.argv) > 1 else r'C:\Program Files\Google\Chrome\Application\chrome.exe'
LANG = os.environ.get('LANG_STORE', 'en')
OUT = os.path.join(ROOT, 'store', 'images', LANG)
SITE_HOST = 'espace-client.exemple.fr' if LANG == 'fr' else 'my-account.example.com'
WORK = tempfile.mkdtemp(prefix='store-')
DL = os.path.join(WORK, 'Downloads')
PROFILE = os.path.join(WORK, 'profile')
os.makedirs(DL)
os.makedirs(os.path.join(PROFILE, 'Default'))
os.makedirs(OUT, exist_ok=True)
json.dump({'download': {'default_directory': DL, 'prompt_for_download': False},
           'profile': {'default_content_setting_values': {'automatic_downloads': 1}}},
          open(os.path.join(PROFILE, 'Default', 'Preferences'), 'w'))


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        name = self.path.split('?')[0].rsplit('/', 1)[-1]
        self.send_response(200)
        if name:
            self.send_header('Content-Disposition', f'attachment; filename="{name}"')
            self.end_headers()
            self.wfile.write(b'%PDF-1.4 exemple')
        else:
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write('<title>Espace client</title>ok'.encode())

    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
SITE = f'http://{SITE_HOST}:{server.server_port}'
with socket.socket() as s:
    s.bind(('127.0.0.1', 0))
    PORT = s.getsockname()[1]

chrome = subprocess.Popen(
    [CHROME, '--headless=new', f'--remote-debugging-port={PORT}', f'--user-data-dir={PROFILE}', '--no-first-run',
     '--enable-unsafe-extension-debugging', '--no-proxy-server', '--window-size=1280,900',
     # Faux site en http : traité comme sûr, sinon Chrome bloque ses téléchargements.
     f'--host-resolver-rules=MAP {SITE_HOST} 127.0.0.1', f'--unsafely-treat-insecure-origin-as-secure={SITE}',
     '--disable-features=InsecureDownloadWarnings', f'--lang={LANG}', SITE + '/'],
    env={**os.environ, 'LANGUAGE': LANG}, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# Réponses du faux LLM, selon le nom du fichier téléchargé.
REPLIES = {
    'releve_2026-11.pdf': {'folder': 'Banque', 'name': '202611 Relevé de compte', 'reason': 'Relevé bancaire de novembre'},
    'e-billet_48213.pdf': {'folder': 'Voyages', 'name': '20261222 Billet Paris Lyon', 'reason': 'Billet de train'},
    'facture_0392.pdf': {'folder': 'Factures', 'name': '20261212 Facture électricité', 'reason': 'Facture d’électricité de décembre'},
    'facture_0417.pdf': {'folder': 'Factures', 'name': '20261218 Facture internet', 'reason': 'Facture d’accès internet'},
} if LANG == 'fr' else {
    'statement_2026-11.pdf': {'folder': 'Bank', 'name': '202611 Bank statement', 'reason': 'November bank statement'},
    'e-ticket_48213.pdf': {'folder': 'Travel', 'name': '20261222 Train ticket London Paris', 'reason': 'Train ticket'},
    'invoice_0392.pdf': {'folder': 'Invoices', 'name': '20261212 Electricity bill', 'reason': 'December electricity bill'},
    'invoice_0417.pdf': {'folder': 'Invoices', 'name': '20261218 Internet bill', 'reason': 'Internet service bill'},
}
NAMES = list(REPLIES)
MOCK = """
(() => {
  const real = self.fetch;
  self.replies = %s;
  self.fetch = async (url, init) => {
    if (!String(url).startsWith('https://api.')) return real(url, init);
    const body = JSON.parse(init.body);
    const asked = JSON.stringify(body);
    const reply = Object.entries(self.replies).find(([name]) => asked.includes(name))?.[1];
    await new Promise((r) => setTimeout(r, 300));
    return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply) }] }));
  };
})()
""" % json.dumps(REPLIES, ensure_ascii=False)


c = connect(PORT)
ext = c.call('Extensions.loadUnpacked', path=ROOT)['id']
time.sleep(1.5)


def targets():
    return c.call('Target.getTargets')['targetInfos']


def attach(part):
    t = next(t for t in targets() if part in t['url'])
    return c.call('Target.attachToTarget', targetId=t['targetId'], flatten=True)['sessionId']


def until(check, wait=10):
    end = time.time() + wait
    while time.time() < end:
        value = check()
        if value:
            return value
        time.sleep(.1)
    raise SystemExit(f"délai dépassé ; {[t['url'] for t in targets()]} ; {c.ev(sw, 'chrome.downloads.search({}).then((d) => JSON.stringify(d.map((x) => [x.filename, x.state, x.error])))')} ; {os.listdir(DL)}")


sw = attach(f'{ext}/src/background.js')
site = attach(SITE)
c.call('Page.bringToFront', site)
c.ev(sw, MOCK)
c.ev(sw, """chrome.storage.local.set({ settings: { keys: { claude: 'cle' }, consent: { claude: true }, provider: 'claude' } })""")


NO_SCROLLBARS = """addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'),
  { textContent: '::-webkit-scrollbar { display: none } html { scrollbar-width: none }' })));"""


def open_page(path, width, height):
    tid = c.call('Target.createTarget', url='about:blank')['targetId']
    page = c.call('Target.attachToTarget', targetId=tid, flatten=True)['sessionId']
    c.call('Page.enable', page)
    c.call('Emulation.setDeviceMetricsOverride', page, width=width, height=height, deviceScaleFactor=2, mobile=False)
    # Sans barres de défilement : elles n'apparaissent pas dans la vraie mini-page.
    c.call('Page.addScriptToEvaluateOnNewDocument', page, source=NO_SCROLLBARS)
    c.call('Page.navigate', page, url=path if '://' in path else f'chrome-extension://{ext}/src/{path}')
    return tid, page


def shot(page, name, clip=None, scale=None):
    params = {'format': 'png'}
    if clip:
        params['clip'] = {**clip, 'scale': 1}
    data = c.call('Page.captureScreenshot', page, **params)['data']
    path = os.path.join(WORK, name + '.png')
    open(path, 'wb').write(base64.b64decode(data))
    return path


def download(name):
    c.ev(site, f"""(() => {{ const a = document.createElement('a');
      a.href = '/{name}'; document.body.append(a); a.click(); }})()""")


def proposal(name, capture=None):
    """Ouvre la mini-page dans un onglet, attend la proposition, la capture puis la valide."""
    download(name)
    tid, page = open_page('popup/popup.html', 412, 460)
    until(lambda: c.ev(page, f"[...document.querySelectorAll('.card')].some((f) => f.querySelector('.original').textContent === '{name}' && !f.querySelector('.accept').disabled)"))
    time.sleep(.6)
    path = None
    if capture:
        height = c.ev(page, "Math.ceil(document.querySelector('.card').getBoundingClientRect().bottom + 12)")
        path = shot(page, capture, {'x': 0, 'y': 0, 'width': 412, 'height': height})
    c.ev(page, f"[...document.querySelectorAll('.card')].find((f) => f.querySelector('.original').textContent === '{name}').querySelector('.accept').click()")
    until(lambda: any(os.path.basename(f).startswith(REPLIES[name]['name']) for _, _, fs in os.walk(DL) for f in fs))
    time.sleep(.8)
    try:
        c.call('Target.closeTarget', targetId=tid)
    except RuntimeError:
        pass
    return path


try:
    proposal(NAMES[0])
    proposal(NAMES[1])
    new_folder = proposal(NAMES[2], 'nouveau')
    existing = proposal(NAMES[3], 'existant')

    tid, page = open_page('popup/popup.html', 360, 400)
    until(lambda: c.ev(page, "document.querySelectorAll('#latest li').length >= 2"))
    time.sleep(.5)
    height = c.ev(page, "Math.ceil(document.querySelector('#latest').getBoundingClientRect().bottom + 16)")
    recent = shot(page, 'recent', {'x': 0, 'y': 0, 'width': 360, 'height': height})
    c.call('Target.closeTarget', targetId=tid)

    tid, page = open_page('options/options.html', 700, 1400)
    until(lambda: c.ev(page, "document.querySelector('#consent-label')?.textContent"))
    time.sleep(.6)
    c.ev(page, "document.querySelector('#file-access').hidden = true; document.querySelector('[name=key]').value = 'sk-ant-api03-xxxxxxxx'; document.querySelector('#models-status').textContent = ''")
    box = c.ev(page, """(() => { const s = [...document.querySelectorAll('section')];
      const a = s[1].getBoundingClientRect();
      return { x: 0, y: a.top - 20, width: innerWidth, height: a.height + 28 }; })()""")
    options = shot(page, 'options', box)
    c.call('Target.closeTarget', targetId=tid)

    icon = os.path.join(ROOT, 'src', 'icons', '128.png')
    images = {'nouveau': new_folder, 'existant': existing, 'recent': recent, 'options': options, 'icon': icon}
    uri = {k: 'data:image/png;base64,' + base64.b64encode(open(v, 'rb').read()).decode() for k, v in images.items()}

    template = open(os.path.join(ROOT, 'tools', 'store-images.html'), encoding='utf-8').read()
    page_path = os.path.join(WORK, 'compose.html')
    open(page_path, 'w', encoding='utf-8').write(template.replace('/*IMAGES*/{}', json.dumps(uri)).replace('/*LANG*/', LANG))

    scenes = [
        ('1-suggestion', 1280, 800), ('2-existing-folder', 1280, 800),
        ('3-latest-files', 1280, 800), ('4-data-sent', 1280, 800),
        ('tile-440x280', 440, 280), ('marquee-1400x560', 1400, 560),
    ]
    for scene, width, height in scenes:
        tid, page = open_page(f'file://{page_path}#{scene}', width, height)
        c.call('Emulation.setDeviceMetricsOverride', page, width=width, height=height, deviceScaleFactor=1, mobile=False)
        until(lambda: c.ev(page, 'document.body.dataset.ready === "1"'))
        time.sleep(.3)
        data = c.call('Page.captureScreenshot', page, format='png')['data']
        open(os.path.join(OUT, scene + '.png'), 'wb').write(base64.b64decode(data))
        c.call('Target.closeTarget', targetId=tid)
        print('écrit', scene)
finally:
    chrome.terminate()
    shutil.rmtree(WORK, ignore_errors=True)
