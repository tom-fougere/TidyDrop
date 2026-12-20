"""Tests de bout en bout dans un vrai Chrome, sans dépendance.

    python tests/run.py [chemin de chrome]

La suite est répartie sur 4 navigateurs. ONLY=refuser ne lance que les tests
dont le nom contient « refuser ». HEADED=1 ONLY=dialogue teste la vraie boîte
« Enregistrer sous » de Windows (des fenêtres s'affichent). Captures d'écran dans tests/.tmp/captures.

Profil jetable, serveur local et faux LLM : aucun appel payant, rien n'est
écrit dans le vrai dossier Téléchargements.
"""
import base64, http.server, json, os, shutil, socket, subprocess, sys, tempfile, threading, time, traceback
from cdp import connect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(ROOT, 'tests', '.tmp')
CHROME = sys.argv[1] if len(sys.argv) > 1 else r'C:\Program Files\Google\Chrome\Application\chrome.exe'
HEADED = bool(os.environ.get('HEADED'))
SHARDS = 1 if HEADED else 4
SHARD = os.environ.get('TIDYDROP_SHARD')
SHOTS = os.path.join(TMP, 'captures')
if SHARD is None:
    shutil.rmtree(TMP, ignore_errors=True)
    os.makedirs(SHOTS)
    runs = [subprocess.Popen([sys.executable, '-u', __file__, CHROME], env={**os.environ, 'TIDYDROP_SHARD': str(i)})
            for i in range(SHARDS)]
    sys.exit(any([run.wait() for run in runs]))
WORK = tempfile.mkdtemp(prefix='run-', dir=TMP)
DL = os.path.join(WORK, 'Downloads')
PROFILE = os.path.join(WORK, 'profile')
os.makedirs(DL)
os.makedirs(os.path.join(PROFILE, 'Default'))
json.dump({'download': {'default_directory': DL, 'prompt_for_download': bool(os.environ.get('TIDYDROP_ASK'))},
           'profile': {'default_content_setting_values': {'automatic_downloads': 1}}},
          open(os.path.join(PROFILE, 'Default', 'Preferences'), 'w'))


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        name = self.path.split('?')[0].rsplit('/', 1)[-1]
        self.send_response(200)
        if name:
            self.send_header('Content-Disposition', f'attachment; filename="{name}"')
            self.end_headers()
            self.wfile.write(b'contenu de ' + name.encode())
        else:
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write('<title>Espace client EDF</title>ok'.encode())

    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
SITE = f'http://127.0.0.1:{server.server_port}'
with socket.socket() as s:
    s.bind(('127.0.0.1', 0))
    PORT = s.getsockname()[1]

chrome = subprocess.Popen(
    [CHROME, *([] if HEADED else ['--headless=new']), f'--remote-debugging-port={PORT}', f'--user-data-dir={PROFILE}', '--no-first-run',
     # Les tests vérifient les textes français : Chrome en français (--lang sous Windows, LANGUAGE sous Linux).
     '--enable-unsafe-extension-debugging', '--window-size=1280,900', '--lang=fr', SITE + '/'],
    env={**os.environ, 'LANGUAGE': 'fr'}, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

MOCK = """
(() => {
  const real = self.fetch;
  self.mock = { reply: { folder: 'Factures', name: 'Facture EDF mars 2026', reason: 'Facture EDF' }, delay: 0, status: 200 };
  self.calls = [];
  self.fetch = async (url, init) => {
    if (!String(url).startsWith('https://api.')) return real(url, init);
    const { reply, delay, status } = self.mock;
    self.calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    await new Promise((r) => setTimeout(r, delay));
    if (status !== 200) return new Response(JSON.stringify({ error: { message: 'non' } }), { status });
    const text = typeof reply === 'string' ? reply : JSON.stringify(reply);
    return new Response(JSON.stringify(String(url).includes('anthropic')
      ? { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] }
      : { output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }] }));
  };
})()
"""
BASE = {'keys': {'claude': 'cle-test', 'openai': 'cle-test-2'}, 'consent': {'claude': True, 'openai': True}}


class Env:
    def __init__(self):
        self.c = connect(PORT)
        self.ext = self.c.call('Extensions.loadUnpacked', path=ROOT)['id']
        time.sleep(1.5)
        self.sw = self.attach(f'{self.ext}/src/background.js')
        self.page = self.attach(SITE)
        # Les options s'ouvrent à l'installation : on revient à la page du site.
        self.c.call('Page.bringToFront', self.page)
        self.js(MOCK)
        self.js("self.errors = []; const e = console.error; console.error = (...a) => { errors.push(a.map(String).join(' ')); e(...a); }; 1")

    def targets(self):
        return self.c.call('Target.getTargets')['targetInfos']

    def attach(self, part):
        t = next(t for t in self.targets() if part in t['url'])
        return self.c.call('Target.attachToTarget', targetId=t['targetId'], flatten=True)['sessionId']

    def js(self, code):
        return self.c.ev(self.sw, code)

    def setup(self, mock=None, **settings):
        self.js(f"""(async () => {{
          await chrome.storage.local.clear();
          await chrome.downloads.erase({{}});
          await chrome.storage.local.set({{ settings: {json.dumps({**BASE, **settings})} }});
          self.calls = [];
          Object.assign(self.mock, {{ delay: 0, status: 200, reply: {{ folder: 'Factures', name: 'Facture EDF mars 2026', reason: 'Facture EDF' }} }}, {json.dumps(mock or {})});
        }})()""")
        shutil.rmtree(DL, ignore_errors=True)
        os.makedirs(DL)

    def download(self, name):
        self.last = name.split('?')[0]
        self.c.ev(self.page, f"""(() => {{ const a = document.createElement('a');
          a.href = '/{name}'; document.body.append(a); a.click(); }})()""")

    def review(self, wait=8):
        """Page qui propose le dernier fichier demandé (et non celle qui serait en train de se fermer)."""
        found = []

        def look():
            found[:] = [s for t in self.targets() if 'popup/popup.html' in t['url'] for s in [card_session(self, t, self.last)] if s]
            return found
        self.until(look, wait)
        return found[0]

    def ready(self, session, wait=8):
        self.until(lambda: self.c.ev(session, "document.querySelector('.accept')?.disabled === false"), wait)

    def until(self, check, wait=8):
        end = time.time() + wait
        while time.time() < end:
            if check():
                return
            time.sleep(.1)
        raise AssertionError(f'délai dépassé ; fichiers : {files()} ; erreurs : {self.js("errors.splice(0)")} ; {self.state()}')

    def state(self):
        return self.js("""(async () => JSON.stringify({ fichiers: await chrome.extension.isAllowedFileSchemeAccess(),
          ...(await chrome.storage.session.get()), pages: (await chrome.runtime.getContexts({})).map((c) => c.contextType + ' ' + c.documentUrl),
          derniers: (await chrome.downloads.search({ limit: 2, orderBy: ['-startTime'] }))
            .map(({ id, url, filename, state, error, danger, fileSize }) => ({ id, url, filename, state, error, danger, fileSize })) }))()""")

    def shot(self, session, name):
        url = self.c.ev(session, 'location.href')
        size = (360, 380) if 'popup' in url and self.c.ev(session, "!!document.querySelector('.card')") else (360, 400) if 'popup' in url else (1000, 1500)
        try:
            self.c.call('Emulation.setDeviceMetricsOverride', session, width=size[0], height=size[1], deviceScaleFactor=1, mobile=False)
        except RuntimeError:
            pass  # la vraie mini-page a déjà sa taille
        data = self.c.call('Page.captureScreenshot', session, format='png')['data']
        open(os.path.join(SHOTS, name + '.png'), 'wb').write(base64.b64decode(data))


def files():
    return sorted(os.path.relpath(os.path.join(d, f), DL).replace('\\', '/') for d, _, fs in os.walk(DL) for f in fs)


def folders(*names):
    for name in names:
        os.makedirs(os.path.join(DL, name))


def status(env, session):
    return env.c.ev(session, "(() => { const s = document.querySelector('.status'); return [s.textContent, s.classList.contains('new')]; })()")


def click(env, session, selector):
    try:
        env.c.ev(session, f"document.querySelector('{selector}').click()")
    except RuntimeError as error:
        if 'page fermée' not in str(error):  # la page peut se fermer avant d'avoir répondu
            raise


def expect(env, *names, wait=8):
    env.until(lambda: files() == sorted(names), wait)
    # Chrome contrôle encore le fichier juste après l'avoir nommé.
    env.until(lambda: not env.js("chrome.downloads.search({ state: 'in_progress' })"))


# ------------------------------------------------------------------------ Tests

def test_correction_gardee(env):
    """Chrome ferme la mini-page au moindre clic ailleurs : la correction survit, puis est appliquée."""
    env.setup()
    folders('Photos')
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    env.c.ev(session, """(() => { const f = document.querySelector('form').elements; f.folder.value = 'photos'; f.name.value = 'Corrigé';
      f.name.dispatchEvent(new Event('input', { bubbles: true })); })()""")
    time.sleep(.5)
    assert env.js('chrome.action.getBadgeText({})') == '1'
    target = next(t for t in env.targets() if 'popup/popup.html' in t['url'])
    env.c.call('Target.closeTarget', targetId=target['targetId'])
    time.sleep(1)
    tid, page = open_page(env, 'popup/popup.html')
    env.ready(page)
    values = env.c.ev(page, "(() => { const f = document.querySelector('form').elements; return [f.folder.value, f.name.value, document.querySelector('#home').hidden]; })()")
    assert values == ['photos', 'Corrigé', True], values
    expect(env, 'Photos/Corrigé.pdf', wait=14)
    env.until(lambda: env.js('chrome.action.getBadgeText({})') == '')


def test_telechargements_enchaines(env):
    """Un téléchargement lancé pendant que la mini-page se ferme doit quand même être proposé."""
    env.setup()
    env.download('f0.pdf')
    for i in range(8):
        session = env.review(5)
        env.ready(session)
        click(env, session, '.refuse')
        time.sleep(i * .04)
        if i < 7:
            env.download(f'f{i + 1}.pdf')
    expect(env, *[f'f{i}.pdf' for i in range(8)])


def card_session(env, target, name):
    """Session de la page si elle affiche ce fichier ; None si elle est en train de se fermer."""
    try:
        session = env.c.call('Target.attachToTarget', targetId=target['targetId'], flatten=True)['sessionId']
        if env.c.ev(session, f"[...document.querySelectorAll('.original')].some((o) => o.textContent === '{name}')"):
            return session
    except RuntimeError:
        pass


def test_chemins_dangereux(env):
    env.setup()
    r = env.c.ev(env.attach(f'{env.ext}/src/options'), """(async () => {
      const p = await import('/src/lib/paths.js');
      return [p.cleanFolder('../../Windows/System32'), p.cleanFolder('C:\\\\temp\\\\x'), p.cleanFolder('/etc//passwd'),
        p.cleanFolder('Factures/2026.'), p.cleanFolder('CON/a'), p.cleanStem('..\\\\evil', '.pdf', 'x'),
        p.cleanStem('Facture.pdf', '.pdf', 'x'), p.cleanStem('setup\\u202efdp', '.exe', 'x'), p.cleanStem('///', '.pdf', 'orig'),
        p.splitExtension('a.tar.gz').join('|'), p.splitExtension('.bashrc').join('|'),
        p.toFileUrl('C:\\\\Té lé\\\\100% #1.pdf'), p.publicUrl('https://u:p@x.fr/a/b.pdf?token=secret#z')];
    })()""")
    assert r == ['Windows/System32', 'C/temp/x', 'etc/passwd', 'Factures/2026', '_CON/a', '-evil', 'Facture',
                 'setup fdp', '-', 'a|.tar.gz', '.bashrc|', 'file:///C:/T%C3%A9%20l%C3%A9/100%25%20%231.pdf',
                 'x.fr/a/b.pdf'], r


def test_valide_par_defaut_apres_10s(env):
    env.setup()
    env.download('fac_0392.pdf?token=secret')
    start = time.time()
    session = env.review()
    env.ready(session)
    time.sleep(.4)
    env.shot(session, 'proposition')
    expect(env, 'Factures/Facture EDF mars 2026.pdf', wait=14)
    assert 9 < time.time() - start < 12.5, time.time() - start
    call = env.js('calls[0]')
    sent = json.dumps(call['body'], ensure_ascii=False)
    # Ni les paramètres de l'adresse, ni le titre des onglets (pas de permission « tabs »).
    assert 'secret' not in sent and 'Espace client EDF' not in sent and 'fac_0392.pdf' in sent, sent
    assert call['body']['model'] == 'claude-haiku-5-5' and call['headers']['x-api-key'] == 'cle-test'
    env.until(lambda: not any('popup/popup.html' in t['url'] for t in env.targets()))


def test_dossier_existant(env):
    env.setup({'reply': {'folder': 'maison/factures énergie', 'name': 'EDF', 'reason': ''}})
    folders('Maison/Factures énergie/2025', 'Photos été #1', 'Projet (a) "x"'.replace('"', "'"), '.cache', 'node_modules')
    open(os.path.join(DL, 'fichier.txt'), 'w').close()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    sent = json.loads(env.js('calls[0].body.messages[0].content[0].text'))['dossiers_existants']
    assert sent == ['Maison', 'Photos été #1', "Projet (a) 'x'", 'Maison/Factures énergie', 'Maison/Factures énergie/2025'], sent
    assert status(env, session) == ['Dossier existant', False], status(env, session)
    env.shot(session, 'dossier-existant')
    click(env, session, '.accept')
    expect(env, 'Maison/Factures énergie/EDF.pdf', 'fichier.txt')


def test_nouveau_dossier_annonce(env):
    env.setup({'reply': {'folder': 'Recettes', 'name': 'Tarte', 'reason': 'Recette de cuisine'}})
    folders('Factures', 'Photos')
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    assert status(env, session) == ['Nouveau dossier, créé dans Téléchargements', True], status(env, session)
    env.shot(session, 'nouveau-dossier')
    for typed, text in (('factures/2027', ['Nouveau dossier, créé dans « Factures »', True]), ('PHOTOS', ['Dossier existant', False]),
                        ('', ['Directement dans Téléchargements', False])):
        env.c.ev(session, f"(() => {{ const i = document.querySelector('form').elements.folder; i.value = {json.dumps(typed)}; i.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()")
        assert status(env, session) == text, (typed, status(env, session))
    env.c.ev(session, "document.querySelector('form').elements.folder.value = 'factures/2027'; 1")
    click(env, session, '.accept')
    expect(env, 'Factures/2027/Tarte.pdf')


def test_telechargements_deplace(env):
    """Un ancien emplacement mémorisé mais disparu est retrouvé tout seul."""
    env.setup()
    folders('Factures')
    env.js("chrome.storage.local.set({ downloadsRoot: 'C:\\\\n-existe-pas' })")
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    assert status(env, session) == ['Dossier existant', False], status(env, session)
    click(env, session, '.accept')
    expect(env, 'Factures/Facture EDF mars 2026.pdf')
    time.sleep(.3)
    assert env.js("chrome.storage.local.get('downloadsRoot')")['downloadsRoot'] == DL


def test_valider_tout_de_suite(env):
    env.setup()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    click(env, session, '.accept')
    expect(env, 'Factures/Facture EDF mars 2026.pdf', wait=3)


def test_pause_du_compte_a_rebours(env):
    """Le bouton pause de la proposition suspend la validation, puis la reprend."""
    env.setup()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    held = lambda: env.c.ev(session, "[document.querySelector('#hold').getAttribute('aria-pressed'), document.querySelector('#review .state').textContent]")
    assert held() == ['false', 'Rangement proposé'], held()
    click(env, session, '#hold')
    env.until(lambda: held() == ['true', 'Compte à rebours en pause'])
    env.shot(session, 'proposition-pause')
    time.sleep(12)
    assert not any(f.startswith('Factures/') for f in files()), files()
    click(env, session, '#hold')
    expect(env, 'Factures/Facture EDF mars 2026.pdf', wait=13)


def test_focus_met_en_pause(env):
    """Placer le curseur dans un champ suffit à suspendre la validation."""
    env.setup()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    env.c.ev(session, "document.querySelector('form').elements.name.focus()")
    env.until(lambda: env.c.ev(session, "document.querySelector('#hold').getAttribute('aria-pressed')") == 'true')
    time.sleep(12)
    assert not any(f.startswith('Factures/') for f in files()), files()
    click(env, session, '.accept')
    expect(env, 'Factures/Facture EDF mars 2026.pdf')


def test_croix_refuse_le_dossier(env):
    """La croix retire le dossier : le fichier, renommé, reste à la racine."""
    env.setup()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    click(env, session, '.clear')
    assert env.c.ev(session, "document.querySelector('form').elements.folder.value") == ''
    assert status(env, session) == ['Directement dans Téléchargements', False], status(env, session)
    env.shot(session, 'proposition-sans-dossier')
    click(env, session, '.accept')
    expect(env, 'Facture EDF mars 2026.pdf')


def test_duree_du_compte_a_rebours(env):
    """La durée réglée dans les options remplace les 10 s par défaut."""
    env.setup(countdown=4)
    env.download('a.pdf')
    start = time.time()
    session = env.review()
    env.ready(session)
    expect(env, 'Factures/Facture EDF mars 2026.pdf', wait=8)
    assert time.time() - start < 7, time.time() - start


def test_refuser(env):
    env.setup()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    click(env, session, '.refuse')
    expect(env, 'a.pdf', wait=3)


def test_refuser_pendant_analyse(env):
    env.setup({'delay': 4000})
    env.download('a.pdf')
    session = env.review()
    env.shot(session, 'analyse')
    click(env, session, '.refuse')
    expect(env, 'a.pdf', wait=3)
    time.sleep(4)
    assert files() == ['a.pdf'], files()


def test_correction_apres_15s(env):
    """La saisie suspend le compte à rebours ; Chrome a déjà enregistré, on déplace."""
    env.setup()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    env.c.ev(session, """(() => { const f = document.querySelector('form').elements;
      f.folder.value = 'factures/2026'; f.name.value = 'Élec 100% #1.pdf';
      f.name.dispatchEvent(new Event('input', { bubbles: true })); })()""")
    time.sleep(17)
    assert files() == ['a.pdf'], files()
    env.shot(session, 'correction')
    click(env, session, '.accept')
    expect(env, 'factures/2026/Élec 100% #1.pdf')
    assert open(os.path.join(DL, 'factures/2026/Élec 100% #1.pdf'), 'rb').read() == b'contenu de a.pdf'


def test_llm_lent(env):
    env.setup({'delay': 9000})
    env.download('a.pdf')
    expect(env, 'Factures/Facture EDF mars 2026.pdf', wait=26)


def test_marque_du_web(env):
    """Un programme déplacé doit garder l'avertissement de Windows."""
    env.setup({'reply': {'folder': 'Textes', 'name': 'Direct', 'reason': ''}})
    env.download('a.docx')
    session = env.review()
    env.ready(session)
    click(env, session, '.accept')
    expect(env, 'Textes/Direct.docx')
    env.setup({'delay': 5000, 'reply': {'folder': 'Textes', 'name': 'Copie', 'reason': ''}})
    env.download('a.docx')
    expect(env, 'Textes/Copie.docx', wait=22)
    assert 'ZoneId=3' in (zone('Textes/Copie.docx') or ''), zone('Textes/Copie.docx')


def zone(name):
    try:
        return open(os.path.join(DL, name) + ':Zone.Identifier').read()
    except OSError:
        return None


def test_erreur_llm(env):
    env.setup({'status': 401})
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    env.shot(session, 'erreur')
    assert 'Clé API refusée' in env.c.ev(session, 'document.body.innerText')
    expect(env, 'a.pdf', wait=14)


def test_reponse_illisible_ou_hostile(env):
    env.setup({'reply': 'pas du json'})
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    click(env, session, '.accept')
    expect(env, 'a.pdf')
    env.setup({'reply': {'folder': '../../x', 'name': '../y.exe', 'reason': ''}})
    env.download('b.pdf')
    session = env.review()
    env.ready(session)
    click(env, session, '.accept')
    expect(env, 'x/-y.exe.pdf')


def test_plusieurs_fichiers(env):
    env.setup()
    for name in ('a.pdf', 'b.pdf', 'c.pdf'):
        env.download(name)
        time.sleep(.4)
    session = env.review()
    env.until(lambda: env.c.ev(session, "document.querySelectorAll('.card').length") == 3)
    env.ready(session)
    for _ in range(3):
        env.until(lambda: env.c.ev(session, "document.querySelector('.accept')?.disabled === false"))
        click(env, session, '.accept')
        time.sleep(.5)
    expect(env, *[f'Factures/Facture EDF mars 2026{s}.pdf' for s in ('', ' (1)', ' (2)')])


def test_fermeture_fenetre(env):
    env.setup()
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    target = next(t for t in env.targets() if 'popup/popup.html' in t['url'])
    env.c.call('Target.closeTarget', targetId=target['targetId'])
    expect(env, 'Factures/Facture EDF mars 2026.pdf', wait=13)


def test_exclusions_pause_sans_cle(env):
    for settings in ({'excludedExtensions': ['pdf']}, {'excludedSites': ['127.0.0.1']}, {'enabled': False},
                     {'keys': {}}, {'consent': {'claude': False}}):
        env.setup(**settings)
        env.download('a.pdf')
        expect(env, 'a.pdf', wait=3)
        assert env.js('calls.length') == 0


def test_openai(env):
    env.setup(provider='openai')
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    click(env, session, '.accept')
    expect(env, 'Factures/Facture EDF mars 2026.pdf')
    call = env.js('calls[0]')
    assert call['url'].endswith('/v1/responses') and call['headers']['authorization'] == 'Bearer cle-test-2'


def test_lecture_du_contenu(env):
    env.setup(readContent=True)
    env.download('a.pdf')
    session = env.review()
    env.ready(session)
    block = env.js('calls[0].body.messages[0].content[0]')
    assert block['type'] == 'document' and base64.b64decode(block['source']['data']) == b'contenu de a.pdf', block
    click(env, session, '.accept')
    expect(env, 'Factures/Facture EDF mars 2026.pdf')


def test_enregistrer_sous(env):
    """La boîte de dialogue Windows n'existe pas en mode headless : on vérifie la demande faite à Chrome."""
    env.setup({'delay': 3000})
    env.js("""(() => { self.realDownload = chrome.downloads.download;
      chrome.downloads.download = (o) => { self.asked = o; return realDownload.call(chrome.downloads, { ...o, saveAs: false, }); }; })()""")
    try:
        env.download('a.pdf')
        click(env, env.review(), '.save-as')
        time.sleep(3)
        asked = env.js('asked')
        assert asked['saveAs'] is True and asked['filename'] == 'a.pdf', asked
        assert len(files()) == 1, files()
        env.setup({'delay': 3000})
        env.js("chrome.downloads.download = async () => { throw new Error('Download canceled by the user'); }")
        env.download('a.pdf')
        click(env, env.review(), '.save-as')
        time.sleep(2)
        assert files() == ['a.pdf'], files()
    finally:
        env.js('chrome.downloads.download = realDownload; 1')


def children(parent=None):
    import ctypes
    from ctypes import wintypes
    u, found = ctypes.windll.user32, []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def visit(hwnd, _):
        cls, text, pid = ctypes.create_unicode_buffer(80), ctypes.create_unicode_buffer(260), wintypes.DWORD()
        u.GetClassNameW(hwnd, cls, 80)
        u.SendMessageTimeoutW(hwnd, 0x000D, 260, text, 2, 300, None)  # WM_GETTEXT
        # Chrome ouvre la boîte dans un sous-processus : on identifie la fenêtre propriétaire.
        u.GetWindowThreadProcessId(u.GetAncestor(hwnd, 3), ctypes.byref(pid))
        if parent or pid.value == chrome.pid:
            found.append((hwnd, cls.value, text.value, u.GetDlgCtrlID(hwnd)))
        return True
    u.EnumChildWindows(parent, visit, 0) if parent else u.EnumWindows(visit, 0)
    return found


def fill_save_dialog(env, target):
    """Pilote la boîte « Enregistrer sous » par messages Windows ; renvoie le nom proposé."""
    import ctypes
    post, send = ctypes.windll.user32.PostMessageW, ctypes.windll.user32.SendMessageW
    dialogs = lambda: [w[0] for w in children() if w[1] == '#32770' and ctypes.windll.user32.IsWindowVisible(w[0])]
    env.until(dialogs, 12)
    time.sleep(1.5)
    dialog = dialogs()[0]
    parts = children(dialog)
    edit, proposed = next((h, t) for h, c, t, i in parts if c == 'Edit' and i == 1001)
    send(edit, 0x000C, 0, ctypes.c_wchar_p(target))  # WM_SETTEXT
    post(next(h for h, c, t, i in parts if c == 'Button' and i == 1), 0x00F5, 0, 0)  # BM_CLICK
    time.sleep(1.5)
    for confirm in [d for d in dialogs() if d != dialog]:
        yes = next(h for h, c, t, i in children(confirm) if c == 'Button' and t.replace('&', '') in ('Oui', 'Yes'))
        post(yes, 0x00F5, 0, 0)
    return proposed


def test_dialogue_mini_page(env):
    """Avec affichage : la proposition s'ouvre sous l'icône, sans nouvelle fenêtre."""
    env.setup()
    count = "chrome.windows.getAll({ windowTypes: ['normal', 'popup'] }).then((w) => w.length)"
    before = env.js(count)
    for name in ('a.pdf', 'b.pdf'):
        env.download(name)
        session = env.review()
        env.ready(session)
        assert env.js(count) == before, 'une fenêtre séparée s’est ouverte'
        assert env.js("chrome.runtime.getContexts({ contextTypes: ['POPUP'] }).then((c) => c.length)") == 1
        click(env, session, '.accept')
        env.until(lambda: not any('popup/popup.html' in t['url'] for t in env.targets()))
    expect(env, 'Factures/Facture EDF mars 2026.pdf', 'Factures/Facture EDF mars 2026 (1).pdf')


def test_dialogue_windows(env):
    outside = os.path.join(WORK, 'dehors')
    os.makedirs(outside)
    for target, left in ((os.path.join(outside, 'choisi.pdf'), []), (os.path.join(DL, 'a.pdf'), ['a.pdf'])):
        env.setup({'delay': 3000})
        env.download('a.pdf')
        click(env, env.review(), '.save-as')
        assert fill_save_dialog(env, target) == 'a.pdf'
        env.until(lambda: files() == left and env.js("chrome.storage.session.get('moves')") == {'moves': []})
        assert open(target, 'rb').read() == b'contenu de a.pdf'


def test_liste_des_modeles(env):
    env.setup(provider='claude', models={'claude': 'claude-haiku-5-5'})
    tid = env.c.call('Target.createTarget', url='about:blank')['targetId']
    page = env.c.call('Target.attachToTarget', targetId=tid, flatten=True)['sessionId']
    env.c.call('Page.enable', page)
    env.c.call('Page.addScriptToEvaluateOnNewDocument', page, source="""
      const real = window.fetch;
      window.fetch = async (url, init) => {
        if (!String(url).startsWith('https://api.')) return real(url, init);
        if (init.headers['x-api-key'] === 'mauvaise') return new Response('{}', { status: 401 });
        const data = String(url).includes('anthropic')
          ? [{ id: 'claude-neuf-9', display_name: 'Claude Neuf 9' }, { id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5' }]
          : [{ id: 'gpt-6-luna' }, { id: 'gpt-6-image' }, { id: 'whisper-1' }, { id: 'gpt-9' }];
        return new Response(JSON.stringify({ data }));
      };""")
    env.c.call('Page.navigate', page, url=f'chrome-extension://{env.ext}/src/options/options.html')
    options = lambda: env.c.ev(page, "[...(document.querySelector('[name=model]')?.options ?? [])].map((o) => o.text + (o.selected ? '*' : ''))")
    env.until(lambda: options() == ['Claude Neuf 9', 'Claude Haiku 5.5 (économique)*'])
    pick = lambda name, value: env.c.ev(page, f"(() => {{ const e = document.querySelector('[name={name}]'); e.value = '{value}'; e.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()")
    pick('model', 'claude-neuf-9')
    pick('provider', 'openai')
    env.until(lambda: options() == ['gpt-9', 'gpt-6-luna (économique)*'])
    pick('provider', 'claude')
    env.until(lambda: options() == ['Claude Neuf 9*', 'Claude Haiku 5.5 (économique)'])
    pick('key', 'mauvaise')
    env.until(lambda: 'Clé API refusée' in env.c.ev(page, "document.querySelector('#models-status').textContent"))
    assert options()[0] == 'Claude Neuf 9*'
    pick('key', 'cle-test')
    env.c.ev(page, "document.querySelector('form').requestSubmit()")
    time.sleep(.5)
    env.shot(page, 'modeles')
    saved = env.js("chrome.storage.local.get('settings')")['settings']
    assert saved['models'] == {'claude': 'claude-neuf-9', 'openai': 'gpt-6-luna'}, saved
    env.c.call('Target.closeTarget', targetId=tid)


def open_page(env, path, script=''):
    tid = env.c.call('Target.createTarget', url='about:blank')['targetId']
    page = env.c.call('Target.attachToTarget', targetId=tid, flatten=True)['sessionId']
    env.c.call('Page.enable', page)
    if script:
        env.c.call('Page.addScriptToEvaluateOnNewDocument', page, source=script)
    env.c.call('Page.navigate', page, url=f'chrome-extension://{env.ext}/src/{path}')
    return tid, page


def test_dossiers_memorises(env):
    """Sans accès aux fichiers, les dossiers déjà utilisés sont proposés ; un dossier supprimé est oublié."""
    env.setup()
    env.js("self.realAccess = chrome.extension.isAllowedFileSchemeAccess; chrome.extension.isAllowedFileSchemeAccess = async () => false; 1")
    try:
        folders('Photos')  # invisible sans accès au disque
        sent = []
        for name, reply in (('a.pdf', 'Maison/Factures'), ('b.pdf', 'Voyages'), ('c.pdf', 'Voyages')):
            env.js(f"mock.reply = {{ folder: '{reply}', name: '{name[0]}', reason: '' }}; 1")
            env.download(name)
            session = env.review()
            env.ready(session)
            sent.append(json.loads(env.js('calls.at(-1).body.messages[0].content[0].text'))['dossiers_existants'])
            click(env, session, '.accept')
            env.until(lambda: not any('popup/popup.html' in t['url'] for t in env.targets()))
        expect(env, 'Maison/Factures/a.pdf', 'Voyages/b.pdf', 'Voyages/c.pdf')
        assert sent == [[], ['Maison', 'Maison/Factures'], ['Maison', 'Voyages', 'Maison/Factures']], sent
        shutil.rmtree(os.path.join(DL, 'Voyages'))
        # Chrome revérifie la présence des fichiers à chaque recherche, au plus toutes les ~10 s.
        env.until(lambda: env.js("chrome.downloads.search({ exists: false })"), 15)
        env.download('d.pdf')
        session = env.review()
        env.ready(session)
        sent = json.loads(env.js('calls.at(-1).body.messages[0].content[0].text'))['dossiers_existants']
        assert sent == ['Maison', 'Maison/Factures'], sent
        click(env, session, '.refuse')
        expect(env, 'Maison/Factures/a.pdf', 'd.pdf')
    finally:
        env.js("chrome.extension.isAllowedFileSchemeAccess = self.realAccess; 1")


def test_mini_page(env):
    env.setup()
    for i, name in enumerate(('un.pdf', 'deux.pdf', 'trois.pdf', 'quatre.pdf')):
        env.download(name)
        session = env.review()
        env.ready(session)
        click(env, session, '.accept' if name == 'trois.pdf' else '.refuse')
        env.until(lambda: len(files()) == i + 1 and not env.js("chrome.downloads.search({ state: 'in_progress' })"))
        env.until(lambda: not any('popup/popup.html' in t['url'] for t in env.targets()))
    tid, page = open_page(env, 'popup/popup.html')
    q = lambda js: env.c.ev(page, js)
    shown = lambda: q("[...document.querySelectorAll('#latest li')].map((li) => [...li.querySelectorAll('span')].map((s) => s.textContent))")
    env.until(lambda: len(shown()) == 2)
    # Une tuile par dossier, le dossier une seule fois en tête.
    assert shown() == [['quatre.pdf', 'deux.pdf'], ['Factures', 'Facture EDF mars 2026.pdf']], shown()
    env.shot(page, 'mini-page')
    q("chrome.downloads.showDefaultFolder = () => { window.openedRoot = true; }; document.querySelector('#open-downloads').click()")
    assert q('window.openedRoot') is True
    pause = lambda: q("[document.querySelector('#pause').getAttribute('aria-pressed'), document.querySelector('#state-text').textContent]")
    assert pause() == ['false', 'Rangement actif'], pause()
    q("document.querySelector('#pause').click()")
    env.until(lambda: env.js("chrome.storage.local.get('settings')")['settings'].get('enabled') is False)
    assert pause() == ['true', 'En pause'], pause()
    env.shot(page, 'mini-page-pause')
    q("document.querySelector('#pause').click()")
    env.until(lambda: env.js("chrome.storage.local.get('settings')")['settings'].get('enabled') is True)
    env.c.call('Target.closeTarget', targetId=tid)


def test_consignes(env):
    """Deux consignes séparées, chacune dans sa partie du message ; un champ vidé reprend le texte d'origine."""
    env.setup()
    tid, page = open_page(env, 'options/options.html')
    q = lambda js: env.c.ev(page, js)
    env.until(lambda: 'thème large' in (q("document.querySelector('[name=folderRule]')?.value") or ''))
    time.sleep(.5)
    q("""(() => { const f = document.querySelector('form').elements; f.namingRule.value = 'REGLE-FICHIER'; f.folderRule.value = 'REGLE-DOSSIER';
      document.querySelector('form').requestSubmit(); })()""")
    env.until(lambda: 'enregistrés' in q("document.querySelector('#saved').textContent"))
    env.download('a.pdf')
    env.ready(env.review())
    folder_part, name_part = env.js('calls[0].body.system').split('Nom :')
    assert 'REGLE-DOSSIER' in folder_part and 'REGLE-FICHIER' in name_part
    assert 'REGLE-FICHIER' not in folder_part and 'REGLE-DOSSIER' not in name_part
    assert 'AAAAMMJJ' in name_part and 'jamais de date' in folder_part
    click(env, env.review(), '.refuse')
    expect(env, 'a.pdf')
    q("(() => { document.querySelector('[name=folderRule]').value = ' '; document.querySelector('form').requestSubmit(); })()")
    saved = lambda: env.js("chrome.storage.local.get('settings')")['settings']
    env.until(lambda: 'thème large' in saved()['folderRule'])
    assert saved()['namingRule'] == 'REGLE-FICHIER'
    assert 'thème large' in q("document.querySelector('[name=folderRule]').value")
    env.c.call('Target.closeTarget', targetId=tid)


def test_pages(env):
    env.setup()
    folders('Factures/2026', 'Photos')
    for page in ('options/options', 'popup/popup'):
        tid = env.c.call('Target.createTarget', url=f'chrome-extension://{env.ext}/src/{page}.html')['targetId']
        session = env.c.call('Target.attachToTarget', targetId=tid, flatten=True)['sessionId']
        time.sleep(.8)
        env.shot(session, page.split('/')[0])
        if 'options' in page:
            env.c.ev(session, """(() => { const f = document.querySelector('form').elements;
              f.excludedSites.value = 'https://www.MaBanque.fr/compte'; f.excludedExtensions.value = '.ISO, torrent'; f.countdown.value = '6';
              document.querySelector('form').requestSubmit(); })()""")
            time.sleep(.5)
            saved = env.js("chrome.storage.local.get('settings')")['settings']
            assert saved['excludedSites'] == ['mabanque.fr'] and saved['excludedExtensions'] == ['iso', 'torrent'], saved
            assert saved['keys']['claude'] == 'cle-test' and saved['consent']['claude'], saved
            assert saved['countdown'] == 6, saved
            # Sans l'accord, rien ne part : l'enregistrement le signale.
            env.c.ev(session, "(() => { document.querySelector('[name=consent]').click(); document.querySelector('form').requestSubmit(); })()")
            time.sleep(.5)
            assert 'accord' in env.c.ev(session, "document.querySelector('#saved').textContent")
            assert env.js("chrome.storage.local.get('settings')")['settings']['consent']['claude'] is False
        env.c.call('Target.closeTarget', targetId=tid)



def test_traductions(env):
    """Mêmes clés en anglais et en français, et chaque clé utilisée existe."""
    import re
    load = lambda lang: json.load(open(os.path.join(ROOT, '_locales', lang, 'messages.json'), encoding='utf-8'))
    en, fr = load('en'), load('fr')
    assert en.keys() == fr.keys(), en.keys() ^ fr.keys()
    used = set()
    for d, _, fs in os.walk(os.path.join(ROOT, 'src')):
        for f in fs:
            if f.endswith(('.js', '.html')):
                text = open(os.path.join(d, f), encoding='utf-8').read()
                used |= set(re.findall(r"\bt\('(\w+)'", text)) | set(re.findall(r'data-i18n(?:-[a-z-]+)?="(\w+)"', text))
    used |= {k for k in re.findall(r"'(\w+)'", open(os.path.join(ROOT, 'src', 'options', 'options.js'), encoding='utf-8').read()) if k.startswith('saved')}
    assert used <= en.keys(), used - en.keys()


failed = 0
try:
    env = Env()
    only = os.environ.get('ONLY', '')
    for name, test in [(n, t) for n, t in globals().items() if n.startswith('test_') and only in n and (HEADED or 'dialogue' not in n)][int(SHARD)::SHARDS]:
        try:
            test(env)
            print('OK   ', name, flush=True)
        except Exception as error:
            failed += 1
            print('ÉCHEC', name, '\n     ', ''.join(traceback.format_exception(error, value=error, tb=error.__traceback__)[1 if os.environ.get("TRACE") else -2:]).strip(), flush=True)
        time.sleep(1)
finally:
    chrome.terminate()
sys.exit(bool(failed))
