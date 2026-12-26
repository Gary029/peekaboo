"""Runs every browser check, five at a time, on its own copy of the app.
Usage: python scripts/browser-checks.py [width, normally 1280] [part of a name ...]"""
import pathlib
import socket
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
ROOT, PORT = pathlib.Path(__file__).resolve().parent.parent, 5180
WIDTH = sys.argv[1] if len(sys.argv) > 1 else '1280'


ONLY = sys.argv[2:]
SLOW = ('my-page', 'live', 'voice', 'slices', 'own-rounds')  # these start first, so that nothing waits for them at the end


def is_open():
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(('127.0.0.1', PORT)) == 0


def run(script):
    start = time.time()
    try:
        r = subprocess.run([sys.executable, script, WIDTH], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=400)
        ok, out = r.returncode == 0, (r.stdout + r.stderr).strip()
    except subprocess.TimeoutExpired:
        ok, out = False, 'stopped after 400 s'
    print(f"{'OK  ' if ok else 'FAIL'} {script.name} ({time.time() - start:.0f} s)" + ('' if ok else f'\n{out[-1500:]}'), flush=True)
    return ok


if is_open():
    sys.exit(f'Port {PORT} is in use. Stop the app that runs there first.')
app = subprocess.Popen(['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', str(PORT), '--strictPort'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):
        if is_open():
            break
        time.sleep(0.5)
    else:
        sys.exit('The app did not start.')
    with ThreadPoolExecutor(5) as pool:
        found = [f for f in sorted((ROOT / 'scripts').glob('*-browser-check.py')) if not ONLY or any(n in f.name for n in ONLY)]
        results = list(pool.map(run, sorted(found, key=lambda f: not f.name.startswith(SLOW))))
finally:
    app.terminate()
    app.wait()
print(f'{sum(results)} of {len(results)} browser checks pass')
sys.exit(not all(results))
