"""Takes the app pictures for the README and the one-page PDF: python docs/one-page/shots.py  (starts the app itself)"""
import io, socket, subprocess, time
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
IMAGES, SCREENS, PORT = ROOT / 'docs/images', ROOT / 'docs/one-page/screens', 5271
app = subprocess.Popen(['node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', str(PORT), '--strictPort'],
                       cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def save(page, path, box, width):
    """Cuts x, y, width, height (page pixels) out of the full page."""
    x, y, w, h = [round(v * 2) for v in box]
    full = Image.open(io.BytesIO(page.screenshot(full_page=True))).convert('RGB')
    cut = full.crop((x, y, min(x + w, full.width), min(y + h, full.height)))
    cut.resize((width, round(width * cut.height / cut.width)), Image.LANCZOS).save(path, quality=88)
    print(path.name, cut.size)


def top(locator):
    return locator.first.evaluate('(e) => e.getBoundingClientRect().top + scrollY')


try:
    for _ in range(80):
        try:
            socket.create_connection(('127.0.0.1', PORT), 1).close()
            break
        except OSError:
            time.sleep(.5)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu'])
        page = browser.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2)
        page.goto(f'http://127.0.0.1:{PORT}/')
        page.locator('.versus select').first.wait_for()
        button = lambda name, **k: page.get_by_role('button', name=name, **k).first

        def match(team, where):
            page.locator('.versus select').nth(0).select_option(label=team)
            page.locator('.versus select').nth(1).select_option(where)
            page.wait_for_timeout(1500)

        def tell(words):
            button('Talk to Boo').click()
            page.wait_for_timeout(700)
            page.get_by_role('textbox').last.fill(words)
            button('Tell Boo').click()
            page.wait_for_timeout(900)

        match('FlyQuest Red', 'haven')
        save(page, IMAGES / 'first.jpg', (0, 0, 1280, 800), 1600)
        page.get_by_text('What came back, and what did not').first.click()
        page.wait_for_timeout(400)
        save(page, IMAGES / 'loss.jpg', (30, top(page.get_by_role('heading', name='Know it', exact=True)) - 16, 1200, 800), 1258)
        button('Eka: Practise it').click()
        page.wait_for_timeout(1200)
        cards = page.locator('.plan .cards').first.bounding_box()
        save(page, IMAGES / 'plan.jpg', (cards['x'] - 14, top(page.locator('.plan .cards')) - 14, cards['width'] + 28, cards['height'] + 28), 1600)
        tell('Four at C, 35 seconds in')
        save(page, IMAGES / 'live.jpg', (30, top(page.get_by_role('heading', name='Boo listens')) - 40, 1220, 780), 1258)
        button('My page').click()
        page.wait_for_timeout(700)
        button('yunie').click()
        page.wait_for_timeout(1000)
        save(page, SCREENS / 'me.jpg', (30, top(page.get_by_role('heading', name='My page', exact=True)) - 20, 1220, 1072), 1600)
        # The one-page PDF shows another opponent, so a reader sees that it is not one example only.
        match(':3', 'pearl')
        for tab, title, file in (('Pe: Know it', 'Know it', 'pe'), ('Eka: Practise it', 'Match plan', 'plan'), ('Boo: Spot it', 'Spot it', 'boo')):
            button(tab).click()
            page.wait_for_timeout(1200)
            y = top(page.get_by_text('What they do, and what we do') if file == 'plan' else page.get_by_role('heading', name=title, exact=True))
            save(page, SCREENS / f'{file}.jpg', (30, y - 16, 1220, 756), 1258)
        tell('Four at B, 35 seconds in')
        save(page, SCREENS / 'live.jpg', (30, top(page.get_by_role('heading', name='Boo listens')) - 40, 1220, 756), 1258)
        browser.close()
finally:
    app.terminate()
