import re

from playwright.sync_api import sync_playwright


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader'])
    for width in (1280, 375):
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
        requests, errors = [], []
        page.on('request', lambda request: requests.append(request.url) if '/results/slices/' in request.url else None)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('http://localhost:5180', wait_until='networkidle')
        page.get_by_role('button', name='Open the map').click()
        panel = page.locator('#map')
        initial = panel.locator('.summary').inner_text()
        if width < 640: panel.get_by_role('button', name='More filters').click()  # on a phone the map comes first
        patch = panel.get_by_label('Patches')
        lineup = panel.get_by_label('Line-up')
        page.wait_for_function("document.querySelector('#map select[aria-label=\"Patches\"] option:nth-child(2)') || [...document.querySelectorAll('#map label')].find(x => x.textContent.startsWith('Patches'))?.querySelector('option:nth-child(2)')")
        assert requests
        patch.select_option(index=1)
        assert 'rounds' in panel.locator('.summary').inner_text().lower()
        patch.select_option(value='')
        assert panel.locator('.summary').inner_text() == initial
        patch.select_option(index=1)
        assert lineup.locator('option').count() > 1
        lineup.select_option(index=1)
        assert 'rounds' in panel.locator('.summary').inner_text().lower()
        summary = panel.locator('.summary').inner_text()
        panel.get_by_role('button', name='3D', exact=True).click()
        panel.locator('.map3d canvas').wait_for(state='visible')
        assert panel.locator('.summary').inner_text() == summary
        panel.get_by_role('button', name='2D', exact=True).click()
        patch.select_option(value='')
        lineup.select_option(value='')
        panel.get_by_label('Player').select_option(value='')
        agent = panel.get_by_label('Agent', exact=True)
        agents = agent.locator('option').evaluate_all("xs => xs.map(x => x.value).filter(Boolean)")
        lineups = lineup.locator('option').evaluate_all("xs => xs.map(x => x.value).filter(Boolean)")
        absent = next((a, l) for a in agents for l in lineups if a not in l.split('|'))
        agent.select_option(value=absent[0])
        lineup.select_option(value=absent[1])
        assert agent.input_value() == absent[0], 'line-up must not silently replace the chosen agent'
        assert 'not enough data' in panel.locator('.summary').inner_text().lower()
        panel.get_by_role('button', name='Operator', exact=True).click()
        assert 'rounds' in panel.locator('.summary').inner_text().lower()
        panel.get_by_role('button', name='3D', exact=True).click()
        panel.locator('.map3d canvas').wait_for(state='visible')
        panel.get_by_role('button', name='2D', exact=True).click()
        target = page.evaluate('''async ({team, side, line}) => {
          const maps = [...document.querySelectorAll('#map .filters label')].find(x => x.textContent.startsWith('Map')).querySelector('select');
          for (const option of maps.options) {
            if (option.value === maps.value) continue;
            const r = await fetch(`/results/slices/${team}-${option.value}.json`);
            const d = r.ok ? await r.json() : {slices: []};
            if (!d.slices.some(s => s.agents?.join('|') === line && s.rounds[`${team}|${option.value}|${side}`]?.[0])) return option.value;
          }
        }''', {'team': panel.get_by_label('Team').input_value(), 'side': panel.locator('.filters label').filter(has_text=re.compile(r'^Side')).locator('select').input_value(), 'line': absent[1]})
        assert target
        panel.locator('.filters label').filter(has_text=re.compile(r'^Map')).locator('select').select_option(value=target)
        page.wait_for_function("document.querySelector('#map select[aria-label=\"Line-up\"]').value === ''")
        assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), width
        assert not errors, errors
        print(f'passed slice browser checks: {width}px')
        page.close()
    page = browser.new_page(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce')
    page.goto('http://localhost:5180', wait_until='networkidle')
    page.get_by_role('button', name='Open the map').click()
    panel = page.locator('#map')
    patch = panel.get_by_label('Patches')
    page.wait_for_function("document.querySelector('#map select[aria-label=\"Patches\"] option:nth-child(2)')")
    patch.select_option(index=1)
    page.route('**/results/slices/**', lambda route: route.abort())
    team = panel.get_by_label('Team')
    team.select_option(index=1 if team.input_value() == team.locator('option').nth(0).get_attribute('value') else 0)
    panel.get_by_text('Could not load patch and line-up choices.', exact=False).wait_for()
    assert 'Filtered results are unavailable' in panel.locator('.summary').inner_text()
    page.unroute_all()
    panel.get_by_role('button', name='Try again').click()
    panel.get_by_text('Could not load patch and line-up choices.', exact=False).wait_for(state='hidden')
    print('passed slice loading failure and retry checks')
    page.close()
    browser.close()