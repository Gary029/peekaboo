"""Adds a coach's own rounds for a new opponent and looks for them on the other screens. Needs `npm run dev -- --port 5180`. All rounds here are made up. Usage: python scripts/own-rounds-browser-check.py 1280"""
import sys

from playwright.sync_api import sync_playwright

width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
head = 'date,team,against,map,side,round,player,agent,second,place,ability'
rows = [f'2026-12-{day},Night Owls,Cloud9 GC,Haven,defence,{n},Made Up,cypher,{sec},{place},{ability}'
        for day in (20, 22) for n in range(1, 13) for sec, place, ability in ((0, 'Defender spawn', ''), (15, 'Garage', 'trapwire'))]
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page, errors = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    broken = lambda: any(w in page.evaluate("document.querySelector('main').textContent") for w in ('NaN', 'undefined', 'Infinity'))
    page.goto('http://localhost:5180', wait_until='networkidle')
    before = page.locator('#pe').text_content()
    if page.locator('.tools:not([open])').count(): page.locator('.tools > summary').click()  # the menu "More tools"
    page.get_by_role('button', name='Add your matches').first.click()
    load = lambda text: page.locator('#add input[type=file]').set_input_files({'name': 'rounds.csv', 'mimeType': 'text/csv', 'buffer': text.encode()})
    load(f'{head}\n2026-12-20,FlyQuest Rad,us,Haven,defence,1,x,cypher,5,Garage,')
    page.get_by_text('Check the spelling').wait_for()
    load(f'{head}\n2026-12-20,Night Owls,us,Lotus,defence,1,x,cypher,5,A Site,')
    page.get_by_text('patch column').wait_for()
    # The example is only shown: it is not kept and counted nowhere.
    page.get_by_role('button', name='Try the example').click()
    page.get_by_text('Made-up rounds.').wait_for()
    assert 'Right in' in page.locator('.own-check').text_content() and page.locator('.mine').count() == 0
    page.get_by_text('Every round Boo was asked about').click()
    assert page.locator('.own-check tbody tr').count() == 10 and not broken()
    if len(sys.argv) > 2: page.locator('#add').screenshot(path=f'{sys.argv[2]}/add-{width}.png')
    page.get_by_role('button', name='Close the example').click()
    assert page.locator('.own-check').count() == 0
    load('\n'.join([head, *rows]))
    page.get_by_text('Added 24 rounds for Night Owls on Haven').wait_for()
    assert 'Not checked yet' in page.locator('.own-check').text_content() and 'Nothing to check' in page.locator('.own-check').text_content()

    if page.locator('.tools:not([open])').count(): page.locator('.tools > summary').click()  # the menu "More tools"
    page.get_by_role('button', name='Play a practice round').click()
    versus = page.locator('.versus select')
    versus.nth(0).select_option(label='Night Owls'); versus.nth(1).select_option('haven')
    page.wait_for_timeout(1500)
    assert 'Made Up' in page.locator('#bots').text_content()
    shown = lambda: (page.get_by_role('button', name='Know it').click(), page.locator('#pe').text_content())[1]
    assert '24 of 24 rounds' in shown() and 'Garage' in shown()
    page.get_by_role('button', name='Practise it').click()
    page.locator('#plan').get_by_role('button', name='Change the plan').click()
    assert any('Garage' in x or 'Trapwire' in x for x in page.locator('#plan input, #plan textarea').evaluate_all('o => o.map(x => x.value)'))
    page.get_by_role('button', name='Open the map').click()
    page.wait_for_timeout(500)
    assert 'Made Up' in page.locator('.summary').first.text_content() and '24 of 24' in page.locator('.summary').first.text_content()
    for name in ('Spot it', 'When the spike goes down'):
        if name.startswith('When') and page.locator('.tools:not([open])').count(): page.locator('.tools > summary').click()
        page.get_by_role('button', name=name).click()
        assert not broken(), name
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    # They are kept, can be left out for a moment, and can be removed while that team is chosen.
    page.reload(wait_until='networkidle')
    mine = page.locator('.mine input')
    assert mine.is_checked()
    versus.nth(0).select_option(label='Night Owls')
    mine.uncheck()
    assert 'Night Owls' not in versus.nth(0).text_content() and shown() == before
    mine.check()
    assert versus.nth(0).locator('option:checked').text_content() == 'Night Owls'
    if page.locator('.tools:not([open])').count(): page.locator('.tools > summary').click()  # the menu "More tools"
    page.get_by_role('button', name='Add your matches').first.click()
    page.get_by_role('button', name='Remove all my rounds').click()
    assert mine.count() == 0 and shown() == before and not broken()
    assert not errors, errors
    print(f'{width}: own rounds OK')
