"""Looks at playstyles and agent types like a coach would. Needs `npm run dev -- --port 5180`. Usage: python scripts/playstyle-browser-check.py 1280"""
import sys

from playwright.sync_api import sync_playwright

width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page, errors = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:5180', wait_until='networkidle')
    versus = page.locator('.versus select')
    teams, maps = [versus.nth(i).locator('option').evaluate_all('o => o.map(x => x.value)') for i in (0, 1)]
    for t in teams:
        for m in maps:
            versus.nth(0).select_option(t); versus.nth(1).select_option(m)
            text = page.locator('#pe').text_content()
            assert page.locator('.styles > li').count() + page.locator('.plain-players b').count() == 6 and not any(w in text for w in ('NaN', 'undefined', 'Infinity')), (t, m)
    versus.nth(0).select_option(label='SwimTrek Blue'); versus.nth(1).select_option('haven')
    text = page.locator('.styles').text_content()
    assert 'Operator team' in text and 'First fighter' in text and 'Usual mix on Haven' in text
    if len(sys.argv) > 2: page.locator('#pe').screenshot(path=sys.argv[2])
    page.get_by_role('button', name='What we give away').click()
    assert 'Cloud9 GC' in page.locator('.styles .team').text_content()

    page.get_by_role('button', name='Open the map').click()
    screen = page.locator('.stage > div:not([hidden])')
    if width < 640: screen.get_by_role('button', name='More filters').click()
    kind, agent = screen.get_by_label('Agent type', exact=True), screen.get_by_label('Agent', exact=True)
    everyone = agent.locator('option').count()
    for t in kind.locator('option').evaluate_all('o => o.map(x => x.value).filter(Boolean)'):
        kind.select_option(t)
        page.wait_for_timeout(50)
        assert agent.input_value() and 0 < agent.locator('option').count() < everyone, t
        assert kind.input_value() == t
        assert ' of ' in screen.locator('.summary').first.text_content()
    kind.select_option('')
    assert agent.locator('option').count() == everyone
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errors, errors
    print(f'{width}: playstyles OK')
