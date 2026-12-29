"""Opens every screen of the built site at computer and phone width. Fails on a page error, an empty screen or sideways scroll.
Usage: npm run build, then python scripts/smoke.py   (starts its own server for dist/ on port 5190)"""
import pathlib
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT, PORT = pathlib.Path(__file__).resolve().parent.parent, 5190
SCREENS = ['pe', 'plan', 'boo', 'live', 'pistol', 'spike', 'bots', 'map', 'me', 'add']
URL = f'http://127.0.0.1:{PORT}/'

if not (ROOT / 'dist' / 'index.html').exists():
    sys.exit('No built site. Run "npm run build" first.')
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', str(ROOT / 'dist')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
bad = []
try:
    for _ in range(40):
        try:
            urllib.request.urlopen(URL, timeout=1)
            break
        except OSError:
            time.sleep(0.25)
    else:
        sys.exit('The server did not start.')
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--enable-unsafe-swiftshader'])
        for width in (1280, 375):
            page = browser.new_page(viewport={'width': width, 'height': 812}, reduced_motion='reduce')
            page.set_default_timeout(20000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.goto(URL)
            page.locator('.versus select').first.wait_for()
            for screen in SCREENS:
                page.evaluate('s => { location.hash = s }', screen)
                page.wait_for_timeout(700)
                # The screen in view has a heading, some words, and fits the width.
                heading = page.locator('main h2:visible').first
                words = len(page.locator('main').inner_text().split())
                fits = page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                if not heading.count() or words < 40 or not fits:
                    bad.append(f'{screen} at {width}: heading {bool(heading.count())}, {words} words, fits {fits}')
            if errors:
                bad.append(f'page errors at {width}: {errors[:3]}')
            page.close()
        # The first path a judge takes: the habit, the plan, a call played in the practice round.
        page = browser.new_page(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce')
        page.set_default_timeout(20000)
        page.goto(URL + '#plan')
        page.get_by_role('button', name='Practise call 1').click()
        page.locator('.arena').wait_for()
        if '#bots' not in page.url:
            bad.append('"Practise call 1" did not open the practice round')
        browser.close()
finally:
    server.terminate()
    server.wait()
print('\n'.join(bad) if bad else f'{len(SCREENS)} screens at 2 widths and the first path: all fine')
sys.exit(bool(bad))
