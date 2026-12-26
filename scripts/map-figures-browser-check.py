"""Plays a practice round on the 3D map with our animals, effects and a team wipe, plays a plant, and reads who stands out. Needs `npm run dev -- --port 5180`.
Usage: python scripts/map-figures-browser-check.py 375 [folder for screenshots]"""
import io
import sys

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright


def same(a, b):
    """The same picture, apart from a few pixels at an edge that the browser may round differently after a scroll."""
    a, b = (Image.open(io.BytesIO(x)).convert('RGB') for x in (a, b))
    return a.size == b.size and sum(ImageChops.difference(a, b).convert('L').histogram()[13:]) < 20


width, out = int(sys.argv[1]) if len(sys.argv) > 1 else 1280, sys.argv[2] if len(sys.argv) > 2 else None
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page, errors = b.new_context(viewport={'width': width, 'height': 1000}, reduced_motion='reduce').new_page(), []
    page.set_default_timeout(15000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:5180/#bots', wait_until='networkidle')
    bots = page.locator('#bots')
    bots.locator('input[type=range]').first.wait_for()
    # A first visit starts where the effects can be seen: in 3D and in real time.
    assert bots.get_by_role('button', name='3D', exact=True).get_attribute('aria-pressed') == 'true'
    assert bots.get_by_label('Speed').input_value() == '1'
    bots.get_by_role('button', name='2D', exact=True).click()
    assert 'Diamonds show' in bots.text_content() and 'Bonk is a Duelist' not in bots.text_content()
    bots.get_by_role('button', name='3D', exact=True).click()
    bots.locator('.map3d .wait').wait_for(state='hidden')
    clock, stage = bots.locator('input[type=range]').first, bots.locator('.stage3d')

    def shot(second, name):
        clock.fill(str(second))
        page.wait_for_timeout(500)
        return stage.screenshot(**({'path': f'{out}/map-{name}-{width}.png'} if out else {}))

    text = bots.text_content()
    assert 'do not show where it landed' in text and 'Peep is an Initiator' in text and 'plain blue friends' in text
    plan = shot(12, 'plan')
    bots.get_by_role('button', name='Our real players').click()
    page.wait_for_timeout(300)
    assert 'plain blue friends' not in bots.text_content()
    real = shot(12, 'real')
    assert not same(real, plan) and not same(shot(25, 'later'), real), 'the picture must follow the round'
    assert same(shot(12, 'real'), real), 'the same second must give the same picture'
    # Leaving 3D and coming back uses the kept figures again.
    bots.get_by_role('button', name='2D', exact=True).click()
    bots.get_by_role('button', name='3D', exact=True).click()
    bots.locator('.map3d .wait').wait_for(state='hidden')
    page.wait_for_timeout(500)
    assert same(shot(12, 'real'), real), 'the figures must survive closing the 3D map'
    # An ability plays its effect at the moment it is used, and leaves a mark.
    used = next(int(x.split(' s')[0]) for x in bots.locator('.log li.foe, .log li.us').all_text_contents() if int(x.split(' s')[0]) > 2)
    assert not same(shot(used + .5, 'effect'), shot(used + 6, 'mark'))
    # Pointing at a mark tells what it was.
    clock.fill('12')
    stage.scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    area, said = stage.bounding_box(), None
    for y in range(30, int(area['height']) - 20, 22):
        for x in range(20, int(area['width']) - 10, 22):
            page.mouse.move(area['x'] + x, area['y'] + y)
            if stage.locator('.tip').count():
                said = stage.locator('.tip').text_content()
                break
        if said:
            break
    assert said and ' by ' in said and ' s. ' in said, 'a mark must tell what it was'
    tip = stage.locator('.tip').bounding_box()
    assert tip['x'] >= 0 and tip['x'] + tip['width'] <= width, 'the note must stay on the screen'
    if out: stage.screenshot(path=f'{out}/map-tip-{width}.png')
    page.mouse.move(2, 2)
    assert stage.locator('.tip').count() == 0
    # All five out: they lie down, the round says so, and nothing more comes from them.
    shot(12, 'real')
    lines = lambda: (clock.fill('40'), bots.locator('.log li').count())[1]
    everything = lines()
    clock.fill('12')
    foes = bots.locator('.outs .foe button')
    for i in range(foes.count()):
        assert bots.locator('.wiped').count() == 0
        foes.nth(i).click()
        if i < foes.count() - 1:
            said = bots.locator('.fell').text_content()
            assert f'{foes.nth(i).text_content()} is out.' in said and f' {foes.count() - i - 1}, Cloud9 GC 5.' in said, said
        if i == 0:
            page.wait_for_timeout(400)
            if out: stage.screenshot(path=f'{out}/map-out-{width}.png')
    assert 'all out' in bots.locator('.wiped').text_content()
    page.wait_for_timeout(400)
    if out: stage.screenshot(path=f'{out}/map-wipe-{width}.png')
    assert lines() < everything, 'players who are out must do nothing more'
    clock.fill('5')
    assert bots.locator('.wiped').count() == 0 and bots.locator('.fell').count() == 0, 'before that moment everybody is still in'
    bots.get_by_role('button', name='Everyone back in').click()
    assert lines() == everything

    # The spike is planted, beats and explodes once, and then the counts come back.
    if page.locator('.tools:not([open])').count(): page.locator('.tools > summary').click()  # the menu "More tools"
    page.get_by_role('button', name='When the spike goes down').click()
    spike = page.locator('#spike')
    spike.locator('.map3d .wait').wait_for(state='hidden')
    page.wait_for_timeout(600)
    spike.locator('.stage3d').scroll_into_view_if_needed()
    counts = spike.locator('.stage3d').screenshot()
    spike.get_by_role('button', name='Plant the spike').click()
    page.wait_for_timeout(1500)
    planted = spike.locator('.stage3d').screenshot(**({'path': f'{out}/map-planted-{width}.png'} if out else {}))
    page.wait_for_timeout(5000)
    blast = spike.locator('.stage3d').screenshot(**({'path': f'{out}/map-blast-{width}.png'} if out else {}))
    assert not same(counts, planted) and not same(planted, blast)
    spike.get_by_role('button', name='Plant the spike').wait_for()
    page.wait_for_timeout(500)
    assert same(spike.locator('.stage3d').screenshot(), counts), 'the counts must come back after the blast'

    # Who stands out, for the coach.
    page.locator('nav').get_by_role('button', name='Know it').click()
    who = page.locator('.standouts')
    assert who.locator('.picks li').count() == 4 and 'close to chance' in who.text_content()
    who.get_by_text('All five players, and how sure this is').click()
    assert who.locator('tbody tr').count() == 5
    page.get_by_role('button', name='What we give away').click()
    who.get_by_role('button', name='Open My page').click()
    assert page.locator('#me').is_visible() and page.locator('.who-am-i li').count() == 5
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errors, errors
    print(f'{width}: map figures OK')
    b.close()
