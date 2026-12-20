"""Paquet à envoyer sur le Chrome Web Store : manifest.json, _locales/ et src/ seulement.

    python tools/package.py      →  dist/tidydrop-<version>.zip
"""
import json, os, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
version = json.load(open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8'))['version']
out = os.path.join(ROOT, 'dist', f'tidydrop-{version}.zip')
os.makedirs(os.path.dirname(out), exist_ok=True)

files = ['manifest.json'] + sorted(
    os.path.relpath(os.path.join(d, f), ROOT).replace('\\', '/')
    for top in ('_locales', 'src')
    for d, _, fs in os.walk(os.path.join(ROOT, top)) for f in fs
    if not f.startswith('.')
)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(os.path.join(ROOT, f), f)
print(f'{out} : {len(files)} fichiers, {os.path.getsize(out) // 1024} Ko')
