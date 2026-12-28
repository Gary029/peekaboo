"""The Operator in the practice round, and the smoke that the plan offers against it. Needs `npm run dev` on port 5180. A folder as the first argument gets pictures."""
import sys

from playwright.sync_api import sync_playwright

shots = sys.argv[1] if len(sys.argv) > 1 else None
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader'])
    for width in (1280, 375):
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
        page.route('http://localhost:8787/**', lambda route: route.abort())
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        shot = lambda name, what=None: shots and (what or page).screenshot(path=f'{shots}/{width}-{name}.png')
        page.goto('http://localhost:5180/#bots', wait_until='networkidle')
        bots = page.locator('#bots')
        box = bots.get_by_role('group', name='Their Operator')
        box.wait_for()
        clock = bots.locator('input[type=range]').first
        # Off at first, and the count stands beside the switch.
        assert box.get_by_role('button', name='edith: off').get_attribute('aria-pressed') == 'false'
        assert 'edith held it in 31 of 88 rounds here, but not in their last match.' in box.inner_text(), box.inner_text()
        assert 'Seen most at A Long: 17 of 31 rounds with it' in box.inner_text()
        bots.get_by_role('button', name='Call 2: A Site').click()
        box.get_by_role('button', name='edith: off').click()
        assert 'not a forecast' in box.inner_text()
        clock.fill('40')
        plain = bots.locator('.result').inner_text()
        assert "edith, whose Operator could see us" in plain, plain
        clock.fill('16')
        bots.get_by_role('button', name='3D', exact=True).click()
        bots.locator('.map3d .wait').wait_for(state='hidden')
        page.wait_for_timeout(500)
        shot('3d', bots.locator('.mapwrap'))
        shot('box', box)
        bots.get_by_role('button', name='2D', exact=True).click()
        assert bots.locator('.dot.foe text', has_text='OP').count() == 1
        shot('2d', bots.locator('.mapwrap'))
        # The plan offers a smoke. One tap puts it in the call, and then the offer is gone.
        page.goto('http://localhost:5180/#plan', wait_until='networkidle')
        idea = page.locator('#plan .idea')
        idea.wait_for()
        assert idea.count() == 1 and 'gia smokes A Long first.' in idea.inner_text()
        call = page.get_by_role('article', name='Call 2')
        shot('idea', call)
        idea.get_by_role('button', name='Add it to call 2').click()
        assert idea.count() == 0
        assert 'gia smokes A Long first.' in call.inner_text()
        assert 'gia uses Dark cover at A Long, then yunie uses Curveball there.' in call.inner_text(), call.inner_text()
        page.evaluate("location.hash = 'bots'")
        bots.get_by_role('button', name='Call 2: A Site').click()
        if box.get_by_role('button', name='edith: off').count():
            box.get_by_role('button', name='edith: off').click()
        clock.fill('40')
        smoked = bots.locator('.result').inner_text()
        assert "gia's Dark cover at A Long" in smoked and smoked != plain, smoked
        print(width, '\n', plain, '\n--- with the smoke\n', smoked)
        shot('result', bots.locator('.result'))
        assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')
        assert not errors, errors
        page.close()
    browser.close()
print('ok')
