"""Makes the one-page PDF and its 3D pieces. Needs `npm run dev -- --port 5180`.
Usage: python docs/one-page/make.py parts [name ...]   the 3D pieces: parts/*.png, and parts/*.glb where that is possible
       python docs/one-page/make.py page               page-3d.jpg and Peekaboo-one-page.pdf"""
import base64, io, pathlib, sys
from PIL import Image
from playwright.sync_api import sync_playwright

here, what = pathlib.Path(__file__).resolve().parent, sys.argv[1] if len(sys.argv) > 1 else 'page'
SITE = 'http://localhost:5180/docs/one-page/'
SKIP = {'map', 'pe', 'eka', 'boo'}  # the map comes from match data; the three mascots are drawn by src/mochi.js
with sync_playwright() as p:
    b = p.chromium.launch(args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'])
    studio, fonts = b.new_page(), {}
    studio.on('pageerror', lambda e: print('ERROR', e)); studio.goto(SITE + 'studio.html'); studio.wait_for_function('window.studio')
    if what == 'parts':
        studio.add_style_tag(url='https://fonts.googleapis.com/css2?family=Bagel+Fat+One&family=Figtree:wght@400;600;800&display=swap')
        studio.evaluate("Promise.all([document.fonts.load('72px \"Bagel Fat One\"'), document.fonts.load('800 60px Figtree')])")
        for n in sys.argv[2:] or studio.evaluate('studio.names'):
            png = base64.b64decode(studio.evaluate('n => studio.part(n, 720)', n).split(',')[1]); im = Image.open(io.BytesIO(png)); im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()).save(here / f'parts/{n}.png', optimize=True); glb = 0
            if n not in SKIP: raw = base64.b64decode(studio.evaluate('n => studio.model(n)', n)); (here / f'parts/{n}.glb').write_bytes(raw); glb = len(raw)
            print(n, len(png) // 1024, 'KB', glb // 1024, 'KB', flush=True)
    else:
        page = b.new_page(viewport={'width': 1880, 'height': 3000})
        page.on('response', lambda r: fonts.setdefault(r.url, r) if 'bagelfatone' in r.url else None)
        page.goto(SITE + 'page.html', wait_until='networkidle'); page.evaluate('document.fonts.ready')
        from fontTools.ttLib import TTFont
        f = TTFont(io.BytesIO(next(iter(fonts.values())).body())); f.flavor = None; o = io.BytesIO(); f.save(o)
        world = page.evaluate('measure()'); world['font'] = base64.b64encode(o.getvalue()).decode(); world['scale'] = 1.6
        (here / 'page-3d.jpg').write_bytes(base64.b64decode(studio.evaluate('o => studio.page(o)', world).split(',')[1]))
        page.evaluate('light()'); page.wait_for_function('document.querySelector("#floor").complete'); page.wait_for_timeout(300)
        bad = page.evaluate('spills()'); print('text that does not fit:', bad or 'none'); h = world['h']
        page.set_viewport_size({'width': 1880, 'height': h}); page.pdf(path=str(here / 'Peekaboo-one-page.pdf'), width='1880px', height=f'{h}px', print_background=True, margin=dict(top='0', bottom='0', left='0', right='0'))
        page.screenshot(path=sys.argv[2] if len(sys.argv) > 2 else str(here / 'preview.png')); print('page', world['w'], h)
    b.close()
