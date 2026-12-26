import re

from playwright.sync_api import sync_playwright


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader'])
    for width in (1280, 375):
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('http://localhost:5180', wait_until='networkidle')
        versus = page.locator('.versus')
        assert versus.get_by_label('Opponent').input_value() == '52324'
        assert versus.get_by_label('Map').input_value() == 'haven'
        assert versus.get_by_label('Map').locator('option').all_text_contents() == ['Lotus', 'Haven', 'Split', 'Pearl']
        count = page.evaluate('''async () => {
              const d = await (await fetch('/results/map.json')).json();
              const u = await (await fetch('/results/usual.json')).json();
              const {findHabits} = await import('/src/cards.ts');
              return Object.keys(d.teams).filter(t => t !== '3429').flatMap(t => Object.keys(d.maps).filter(m => !m.includes('-before-')).map(m => ({team: t, map: m, count: findHabits(d, t, m).length + (u[`${t}|${m}`]?.people.length ?? 0)})));
            }''')
        assert sum(x['count'] > 0 for x in count) == 13
        if width == 1280:
            for choice in count:
                versus.get_by_label('Opponent').select_option(value=choice['team'])
                versus.get_by_label('Map').select_option(value=choice['map'])
                assert page.locator('#pe .habits:not(.first) li').count() == choice['count'], choice
        empty = next(x for x in count if not x['count'])
        versus.get_by_label('Opponent').select_option(value=empty['team'])
        versus.get_by_label('Map').select_option(value=empty['map'])
        assert page.locator('#pe .none').is_visible()
        assert 'No clear habit found' in page.locator('#pe .none').inner_text()
        page.locator('.versus').get_by_label('Opponent').select_option(label='SEN Otters')
        page.locator('.versus').get_by_label('Map').select_option(label='Split')
        page.get_by_role('button', name='Open the map').click()
        map_select = page.locator('#map .filters label').filter(has_text='Map').locator('select')
        assert page.locator('#map').get_by_label('Team').input_value() == versus.get_by_label('Opponent').input_value()
        assert map_select.input_value() == 'split'
        for map_name in ('Split', 'Pearl'):
            map_select.select_option(value=map_name.lower())
            page.locator('#map svg text.place').first.wait_for()
            overlaps = page.locator('#map svg text.place').evaluate_all('''nodes => {
              const labels = nodes.map(n => ({name: n.textContent, r: n.getBoundingClientRect()})).filter(x => x.r.width && x.r.height);
              return labels.flatMap((a, i) => labels.slice(i + 1).filter(b => a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom).map(b => [a.name, b.name]));
            }''')
            assert not overlaps, (width, map_name, overlaps)
        for map_name in ('Lotus', 'Haven', 'Split', 'Pearl'):
            versus.get_by_label('Map').select_option(label=map_name)
            for scout, section in (('Know it', '#pe'), ('Practise it', '#plan'), ('Spot it', '#boo')):
                page.locator('.roster').get_by_role('button', name=scout).click()
                assert page.locator(section).is_visible(), (width, map_name, scout)
            page.locator('.roster').get_by_role('button', name='Practise it').click()
            assert map_name in page.locator('#plan').get_by_label('Plan name').input_value()
            page.emulate_media(media='print')
            assert page.locator('.brief').is_visible()
            assert map_name in page.locator('.brief').inner_text()
            assert len(re.findall(rb'/Type\s*/Page\b', page.pdf(format='A4'))) == 1, (width, map_name)
            page.emulate_media(media='screen')
            page.get_by_role('button', name='Open the map').click()
            assert page.locator('#map .filters label').filter(has_text='Map').locator('select').input_value() == map_name.lower()
            assert page.locator('#map svg').is_visible()
            page.locator('#map').get_by_role('button', name='3D', exact=True).click()
            page.locator('#map .map3d canvas').wait_for(state='visible')
            page.locator('#map .map3d .wait').wait_for(state='hidden', timeout=30000)
            page.locator('#map').get_by_role('button', name='Turn left').click()
            page.locator('#map').get_by_role('button', name='From above').click()
            page.locator('#map').get_by_role('button', name='2D', exact=True).click()
        versus.get_by_label('Opponent').select_option(label='FlyQuest Red')
        versus.get_by_label('Map').select_option(label='Split')
        page.locator('.roster').get_by_role('button', name='Know it').click()
        habit = page.locator('#pe .habits:not(.first) li').filter(has=page.get_by_role('button', name='See it on the map')).first
        habit.get_by_role('button', name='See it on the map').click()
        assert page.locator('#map').get_by_label('Team').input_value() == versus.get_by_label('Opponent').input_value()
        assert page.locator('#map').get_by_label('Player').input_value() != '*'
        assert page.locator('#map').get_by_label('Ability', exact=False).input_value() != '*'
        assert not errors, errors
        print('passed browser checks', width)
        page.close()
    browser.close()