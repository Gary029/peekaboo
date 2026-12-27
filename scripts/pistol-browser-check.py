"""Looks at the pistol screen like a coach would. Needs `npm run dev -- --port 5180`. Usage: python scripts/pistol-browser-check.py 1280"""
import sys

from playwright.sync_api import sync_playwright

width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page, errors = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:5180/#pistol', wait_until='networkidle')
    versus, screen = page.locator('.versus select'), page.locator('#pistol')
    versus.nth(1).locator('option').nth(1).wait_for(state='attached')
    teams, maps = [versus.nth(i).locator('option').evaluate_all('o => o.map(x => x.value)') for i in (0, 1)]
    assert len(teams) > 1 and len(maps) > 1, 'the lists were not loaded'
    empty = 0
    for t in teams:
        for m in maps:
            versus.nth(0).select_option(t); versus.nth(1).select_option(m)
            for side in ('They attack', 'They defend'):
                screen.get_by_role('button', name=side).click()
                text = screen.text_content()
                assert 'Coach' in text and 'If we lose the pistol' in text and not any(w in text for w in ('NaN', 'undefined', 'Infinity')), (t, m)
                empty += 'Not enough data: ' in text
    assert empty
    versus.nth(0).select_option(label='FlyQuest Red'); versus.nth(1).select_option('haven')
    screen.get_by_role('button', name='They defend').click()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if len(sys.argv) > 2: screen.screenshot(path=sys.argv[2])
    screen.locator('summary').click()
    with page.expect_download() as d: screen.get_by_role('button', name='Save these rounds as a list').click()
    rows = open(d.value.path(), encoding='utf-8-sig').read().strip().splitlines()
    assert len(rows) == screen.locator('.rounds li').count() + 1 and rows[0].startswith('date,team'), rows[:2]
    screen.get_by_role('button', name='Practise against it').first.click()
    page.locator('#plan').get_by_role('button', name='Change the plan').click(); page.locator('#plan .fold').evaluate_all('l => l.forEach((x) => { x.open = true; })')
    assert any('Pistol: beat' in v for v in page.locator('#plan input').evaluate_all('i => i.map(x => x.value)'))
    page.evaluate('window.print = () => {}')
    page.get_by_role('button', name='Coach page').click()
    assert 'Pistol rounds' in page.locator('.brief').text_content()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errors, errors
    print(f'{width}: pistol OK')
