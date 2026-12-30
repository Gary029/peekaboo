"""Puts the built site (dist/) on Firebase Hosting through its REST API, with the Google login of gcloud. No other tool is needed.
Usage: npm run build, then python scripts/upload-site.py <project> [gcloud account]
The same settings work with Google's own tool: firebase deploy --only hosting --project <project>"""
import gzip
import hashlib
import json
import pathlib
import subprocess
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST, API = ROOT / 'dist', 'https://firebasehosting.googleapis.com/v1beta1'
if len(sys.argv) < 2:
    sys.exit(__doc__)
project, account = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None
if not (DIST / 'index.html').exists():
    sys.exit('No built site. Run "npm run build" first.')
# The public site never holds match data or the trained model. Stop if it does.
for bad in ('model', 'evidence.json'):
    if any(DIST.rglob(bad)):
        sys.exit(f'dist/ holds "{bad}", which must stay private. Build again with "npm run build".')
token = subprocess.run(['gcloud', 'auth', 'print-access-token', *(['--account', account] if account else [])], capture_output=True, text=True, shell=sys.platform == 'win32').stdout.strip()
if not token:
    sys.exit('No Google login. Run "gcloud auth login" first.')


def call(method, url, body=None, raw=None, kind='application/json'):
    data = raw if raw is not None else json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={'Authorization': f'Bearer {token}', 'x-goog-user-project': project, 'Content-Type': kind})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            text = r.read().decode()
            return json.loads(text) if text.strip().startswith('{') else {}
    except urllib.error.HTTPError as e:
        sys.exit(f'{method} {url.split("?")[0][-60:]} failed: {e.code} {e.read().decode()[:300]}')


rules = json.loads((ROOT / 'firebase.json').read_text(encoding='utf8'))['hosting']['headers']
config = {'headers': [{'glob': r['source'], 'headers': {h['key']: h['value'] for h in r['headers']}} for r in rules]}
files = {}
for f in sorted(DIST.rglob('*')):
    if f.is_file() and not any(p.startswith('.') for p in f.relative_to(DIST).parts):
        packed = gzip.compress(f.read_bytes(), mtime=0)
        files['/' + f.relative_to(DIST).as_posix()] = (hashlib.sha256(packed).hexdigest(), packed)
site = f'sites/{project}'
version = call('POST', f'{API}/{site}/versions', {'config': config})['name']
need, upload_url, paths = set(), '', sorted(files)
for i in range(0, len(paths), 1000):
    r = call('POST', f'{API}/{version}:populateFiles', {'files': {p: files[p][0] for p in paths[i:i + 1000]}})
    need.update(r.get('uploadRequiredHashes', []))
    upload_url = r['uploadUrl']
by_hash = {h: packed for h, packed in files.values()}
with ThreadPoolExecutor(12) as pool:
    list(pool.map(lambda h: call('POST', f'{upload_url}/{h}', raw=by_hash[h], kind='application/octet-stream'), sorted(need)))
call('PATCH', f'{API}/{version}?update_mask=status', {'status': 'FINALIZED'})
call('POST', f'{API}/{site}/releases?versionName={version}')
print(f'{len(files)} files, {len(need)} new. Live at https://{project}.web.app')
