"""Looks at the small 3D figures in Know it, Spot it and Pistol rounds. Needs `npm run dev -- --port 5180`.
Usage: python scripts/toys-browser-check.py 375 [folder for screenshots]"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

width, out = int(sys.argv[1]) if len(sys.argv) > 1 else 1280, sys.argv[2] if len(sys.argv) > 2 else None
lists = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'public/results/surprises.json').read_text(encoding='utf-8'))['lists']
team, game_map = max(lists, key=lambda k: sum(x['kind'] == 'gun' for x in lists[k])).split('|')
DRAWN = """c => c.width === 256 && c.getContext('2d').getImageData(0, 0, 256, 256).data.some((v, i) => i % 4 === 3 && v > 0)"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page, errors = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if 'Too many active WebGL' in m.text or '3D is not available' in m.text else None)

    def look(screen, box, least, name):
        toys = page.locator(f'{screen} {box}')
        assert toys.count() >= least, (name, toys.count())
        for i in range(toys.count()):
            toys.nth(i).scroll_into_view_if_needed()
            page.wait_for_timeout(60)
            assert toys.nth(i).evaluate(DRAWN), f'{name}: figure {i} is empty'
            assert toys.nth(i).get_attribute('aria-hidden') == 'true'
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, name)
        if out: page.locator(screen).screenshot(path=f'{out}/toys-{name}-{width}.png')
        return toys.count()

    page.goto('http://localhost:5180/#pe', wait_until='networkidle')
    page.locator('.versus select').nth(0).select_option(team)
    page.locator('.versus select').nth(1).select_option(game_map)
    page.evaluate("document.querySelectorAll('#pe details').forEach((d) => { d.open = true; })")
    know = look('#pe', '.toy', 6, 'know')
    assert page.locator('#pe .crew li').count() >= 1
    page.evaluate("location.hash = 'boo'")
    page.locator('section:visible .modes[aria-label="Surprise type"] button').last.click()
    spot = look('.stage > div:not([hidden])', '.with-toy .toy', 1, 'spot')
    page.evaluate("location.hash = 'pistol'")
    look('#pistol', '.toy', 1, 'pistol')
    assert not errors, errors
    b.close()

    # Without 3D the words stay and no empty boxes are left.
    b = p.chromium.launch(headless=True, args=['--disable-gpu', '--disable-3d-apis', '--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9'])
    page, errors = b.new_page(viewport={'width': width, 'height': 900}), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:5180/#pe', wait_until='networkidle')
    # A figure tries to draw only once it is on screen, so visit each one.
    for i in range(page.locator('#pe .crew li').count()):
        page.locator('#pe .crew li').nth(i).scroll_into_view_if_needed()
        page.wait_for_timeout(300)
    assert page.locator('#pe .crew .toy:visible').count() == 0, 'empty boxes without 3D'
    assert page.locator('#pe .crew b').count() >= 1 and not errors, errors
    b.close()
    print(f'{width}: figures OK, {know} in Know it, {spot} gun cards')
