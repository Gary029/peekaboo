"""Uses the spike screen, the exports, the bot settings and the 3D map like a person would. Needs `npm run dev -- --port 5180`. Usage: python scripts/new-features-browser-check.py 1280"""
import sys

from playwright.sync_api import sync_playwright

width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    c = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce', permissions=['clipboard-read', 'clipboard-write'], accept_downloads=True)
    page, errors = c.new_page(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    fits = lambda: page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.goto('http://localhost:5180', wait_until='networkidle')

    # Every opponent and map has an answer or says why not, and never shows a broken number.
    versus = page.locator('.versus select')
    teams, maps = [versus.nth(i).locator('option').evaluate_all('o => o.map(x => x.value)') for i in (0, 1)]
    for t in teams:
        for m in maps:
            versus.nth(0).select_option(t); versus.nth(1).select_option(m)
            text = page.evaluate("document.querySelector('main').textContent")
            assert not any(w in text for w in ('NaN', 'undefined', 'Infinity')), (t, m)
    # The app remembers the last opponent and map, so go back to the first ones.
    versus.nth(0).select_option(label='FlyQuest Red'); versus.nth(1).select_option('haven')
    page.reload(wait_until='networkidle')
    assert versus.nth(0).evaluate('e => e.selectedOptions[0].text') == 'FlyQuest Red' and versus.nth(1).input_value() == 'haven'

    if page.locator('.tools:not([open])').count(): page.locator('.tools > summary').click()  # the menu "More tools"
    page.get_by_role('button', name='When the spike goes down').click()
    spike = page.locator('#spike')
    assert spike.locator('.columns li').count() == 5 and fits()
    first = spike.locator('.columns b').all_text_contents()
    spike.get_by_role('button', name='We plant, we hold').click()
    assert spike.locator('.columns b').all_text_contents() != first
    spike.get_by_role('button', name='They plant, we retake').click()
    spike.get_by_role('button', name='Practise against it').first.click()
    plan = page.locator('#plan')
    plan.locator('.fold').evaluate_all('l => l.forEach((x) => { x.open = true; })'); assert plan.get_by_text('Extra drill: Retake against').is_visible()
    plan.get_by_role('button', name='Change the plan').click()
    assert plan.is_visible() and plan.locator('.rehearse input').first.input_value().startswith('Retake against')

    page.evaluate('window.printed = 0; window.print = () => { window.printed++ }; 0')
    for button, words in (('Coach page', 'Call 1:'), ('Player jobs', 'call 1'), ('Practice sheet', 'custom game')):
        plan.get_by_role('button', name=button).click()
        assert words in page.locator('.brief').text_content(), button
    assert page.evaluate('window.printed') == 3
    plan.get_by_role('button', name='Copy for Discord').click()
    page.get_by_text('Copied').wait_for()
    assert 'Retake against' in page.evaluate('navigator.clipboard.readText()')
    with page.expect_download() as d:
        plan.get_by_role('button', name='Rounds to watch').click()
    assert d.value.suggested_filename.endswith('.csv') and len(open(d.value.path(), encoding='utf-8-sig').read().splitlines()) > 1
    assert fits()

    if page.locator('.tools:not([open])').count(): page.locator('.tools > summary').click()  # the menu "More tools"
    page.get_by_role('button', name='Play a practice round').click()
    bots = page.locator('#bots')
    log = bots.locator('.log')
    everything = lambda: (bots.locator('input[type=range]').fill('40'), log.text_content())[1]
    bots.get_by_label('Round number').fill('7')
    one = everything()
    bots.get_by_label('Round number').fill('8'); assert everything() != one
    bots.get_by_label('Round number').fill('7'); assert everything() == one, 'a round number must repeat the same round'
    lean = bots.get_by_label('They lean to'); lean.select_option(index=1)
    assert everything() != one and bots.get_by_text('what if', exact=False).count() > 0
    lean.select_option(index=0); assert everything() == one
    bots.get_by_label('Whole team plays').select_option('aggressive'); assert everything() != one
    bots.get_by_role('button', name='Try 100 rounds').click()
    assert bots.locator('.many .sowhat').is_visible() and fits()

    page.get_by_role('button', name='Open the map').click()
    m = page.locator('#map')
    m.get_by_role('button', name='3D', exact=True).click(); m.locator('canvas').wait_for(); page.wait_for_timeout(1200)
    shot = lambda: (page.wait_for_timeout(400), m.locator('canvas').screenshot())[1]
    whole = shot()
    m.get_by_role('button', name='Look at A Site').click(); assert shot() != whole
    m.get_by_role('button', name='Whole map').click(); assert any(shot() == whole for _ in range(20)), 'the camera must come back to the same view'
    box = m.locator('canvas').bounding_box()
    before = m.locator('#mapview-cell').text_content()
    for fx, fy in ((.5, .5), (.45, .4), (.4, .55), (.55, .6)):
        page.mouse.click(box['x'] + box['width'] * fx, box['y'] + box['height'] * fy)
        if m.locator('#mapview-cell').text_content() != before: break
    assert m.locator('#mapview-cell').text_content() != before, 'a click on the 3D ground must pick a square'
    assert fits() and not errors, errors
    print('passed', width)
    b.close()
