"""Looks at My page like a player would, for every player, opponent and map. Needs `npm run dev -- --port 5180`.
Usage: python scripts/my-page-browser-check.py 375 [folder for screenshots]"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

width, out = int(sys.argv[1]) if len(sys.argv) > 1 else 1280, sys.argv[2] if len(sys.argv) > 2 else None
results = pathlib.Path(__file__).resolve().parent.parent / 'public/results'
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page, errors = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page(), []
    # This small test browser closes when a page asks about its speech pack. The app asks only when somebody presses the microphone,
    # so opening every screen here also checks that.
    page.set_default_timeout(10000)
    # Opening the page for the first time can take longer on a busy computer.
    page.set_default_navigation_timeout(30000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:5180/', wait_until='networkidle')
    me, fits = page.locator('#me'), lambda: page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_role('button', name='My page', exact=True).click()
    names = me.locator('.who-am-i b').all_text_contents()
    assert len(names) == 5 and fits()
    page.wait_for_timeout(1500)
    if out: me.screenshot(path=f'{out}/me-who-{width}.png')
    me.get_by_role('button', name='sarie').click()
    versus = page.locator('.versus select')
    teams, maps = [versus.nth(i).locator('option').evaluate_all('o => o.map(x => x.value)') for i in (0, 1)]
    seen = 0
    for t in teams:
        for m in maps:
            versus.nth(0).select_option(t); versus.nth(1).select_option(m)
            page.wait_for_timeout(40)
            for n in names:
                me.locator('.tokens').get_by_role('button', name=n, exact=True).click()
                text = me.text_content(); seen += 1
                assert not any(w in text for w in ('NaN', 'undefined', 'null', 'Infinity')), (t, m, n, text)
                assert me.locator('.my-cards article').count() == 3 + me.get_by_role('heading', name='Our way in').count() and len(me.locator('.big-line').text_content()) > 20, (t, m, n)
            assert fits(), (width, t, m)

    # The coach changes a job: the player reads the new words. The name is remembered, also by Boo's training.
    versus.nth(0).select_option(label='FlyQuest Red'); versus.nth(1).select_option('haven')
    page.locator('.roster').get_by_role('button', name='Practise it').click()
    page.locator('#plan').get_by_role('button', name='Change the plan').click()
    page.locator('.jobs textarea').nth(names.index('sarie')).fill('Watch the Garage door first.')
    page.get_by_role('button', name='My page', exact=True).click()
    me.locator('.tokens').get_by_role('button', name='sarie').click()
    assert 'Watch the Garage door first.' in me.locator('.big-line').text_content()
    assert 'Cyber cage' in me.text_content()
    if out:
        page.wait_for_timeout(1200); me.screenshot(path=f'{out}/me-{width}.png')
    me.get_by_role('button', name='See it on the map').first.click()
    assert page.locator('.stage > div:not([hidden]) svg').count() > 0 and not me.is_visible()
    page.get_by_role('button', name='My page', exact=True).click()
    me.get_by_text('One thing to practise').click(); me.get_by_role('button', name='Practise your job with Boo').click()
    live = page.locator('#live')
    assert live.get_by_label('Who are you?').locator('option:checked').text_content().startswith('sarie')
    assert 'Watch the Garage door first.' in live.locator('.bubble:visible').text_content()

    # How the AI works: closed at first, and the numbers are the ones from the test file.
    live.get_by_role('button', name='Watch a match').click()
    how = live.locator('.how:visible'); assert how.locator('dl').is_hidden()
    how.locator('summary').click()
    right = json.loads((results / 'site-model-check.json').read_text(encoding='utf-8'))['model']['right'] if 'small AI model' in how.text_content() else json.loads((results / 'live-check.json').read_text(encoding='utf-8'))['right']
    assert f'{round(100 * right)}%' in how.text_content() and 'What it cannot know' in how.text_content() and fits()
    if out: live.screenshot(path=f'{out}/how-{width}.png')
    page.reload(wait_until='load')
    page.get_by_role('button', name='My page', exact=True).click()
    assert me.locator('.tokens [aria-pressed="true"]').text_content() == 'sarie'
    assert not errors, errors
    print(f'{width}: My page OK, {seen} pages')
    b.close()
