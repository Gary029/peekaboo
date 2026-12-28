import re

from playwright.sync_api import sync_playwright


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader'])
    for width in (1280, 375):
        page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
        page.route('http://localhost:8787/**', lambda route: route.abort())
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('http://localhost:5180', wait_until='networkidle')
        candidates = page.evaluate('''async () => {
          const d = await (await fetch('/results/map.json')).json();
          const a = await (await fetch('/results/answers.json')).json();
          const {findHabits} = await import('/src/cards.ts');
          const {findAnswers, eligibleAnswers} = await import('/src/answers.ts');
          return Object.keys(d.teams).filter(t => t !== '3429').flatMap(team =>
            Object.keys(d.maps).filter(map => !map.includes('-before-')).flatMap(map =>
              findHabits(d, team, map).map(h => {
                const e = findAnswers(a, h), answers = eligibleAnswers(e);
                return {team, map, id: h.id, pooled: e?.pooled, answers};
              }).filter(x => x.answers.length)));
        }''')
        assert candidates and any(x['pooled'] for x in candidates)
        assert any(any(a['kind'] == 'timing' for a in x['answers']) for x in candidates)
        page.locator('.roster').get_by_role('button', name='Practise it').click()
        page.locator('#plan').get_by_role('button', name='Change the plan').click()
        versus = page.locator('.versus')
        for choice in candidates:
            versus.get_by_label('Opponent').select_option(value=choice['team'])
            versus.get_by_label('Map').select_option(value=choice['map'])
            card = page.locator('#plan .card.stop').first
            card.get_by_label('From the counts').select_option(value=choice['id'])
            card.locator('.answers').is_visible() or card.get_by_text('What other teams did against it').click()
            panel = card.locator('.answers')
            assert panel.is_visible()
            assert panel.locator('li').count() == len(choice['answers'])
            better = [a for a in choice['answers'] if a['with']['wins'] / a['with']['rounds'] > a['without']['wins'] / a['without']['rounds']]
            assert panel.get_by_role('button', name='Add to card').count() == len(better), (width, choice)
            choice['better'] = len(better)
            page.locator('#plan .fold').evaluate_all('l => l.forEach((x) => { x.open = true; })')
            assert 'not a promise' in page.locator('#plan').inner_text()
            assert ('also counts other teams' in panel.inner_text()) == choice['pooled']
            assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), (width, choice)
            page.emulate_media(media='print')
            page.set_viewport_size({'width': 794, 'height': 1123})
            page.locator('.brief').evaluate("(e) => e.style.width = '688px'")
            assert len(re.findall(rb'/Type\s*/Page\b', page.pdf(format='A4'))) == 1, (width, choice)
            page.locator('.brief').evaluate("(e) => e.style.width = ''")
            page.set_viewport_size({'width': width, 'height': 900})
            page.emulate_media(media='screen')
        # Little data: the printed page says so too, with how sure each call is.
        versus.get_by_label('Opponent').select_option(label='HIMMERS')
        versus.get_by_label('Map').select_option('haven')
        paper = page.locator('.brief').text_content()
        assert 'We have none of their rounds here' in paper and 'First idea, from all teams' in paper and 'Why this site first' in paper, paper[:400]
        versus.get_by_label('Opponent').select_option(label='SEN Otters')
        page.locator('#plan').get_by_role('button', name='Done', exact=True).click()
        for sheet in (page.locator('#plan .card.stop').first, page.locator('.brief section').first):
            assert 'More than others' in sheet.text_content() and 'Clear habit' not in sheet.text_content(), sheet.text_content()[:300]
        page.get_by_role('button', name='Change the plan').click()
        choice = next(x for x in candidates if x['better'])
        versus.get_by_label('Opponent').select_option(value=choice['team'])
        versus.get_by_label('Map').select_option(value=choice['map'])
        card = page.locator('#plan .card.stop').first
        card.get_by_label('From the counts').select_option(value=choice['id'])
        card.get_by_text('What other teams did against it').click()
        before = card.get_by_label('We do').input_value()
        card.get_by_role('button', name='Add to card').first.click()
        after = card.get_by_label('We do').input_value()
        assert after.startswith(before) and len(after) > len(before)
        page.get_by_role('button', name='Save plan').click()
        page.locator('#plan .say').get_by_text(re.compile('saved', re.I)).wait_for()
        saved = page.evaluate("JSON.parse(localStorage.getItem('peekaboo.plans'))[0]")
        assert after + '\nIf not: ' in saved['cards'][0]['detail'] and ' leads. ' in saved['cards'][0]['detail']
        assert not re.search(r'\b\d+\s+of\s+\d+\b', saved['cards'][0]['detail'])
        assert not errors, errors
        print(f'passed answer browser checks: {width}px, {len(candidates)} habits')
        page.close()
    browser.close()