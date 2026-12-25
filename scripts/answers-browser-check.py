import re

from playwright.sync_api import sync_playwright


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--enable-unsafe-swiftshader'])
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
        versus = page.locator('.versus')
        for choice in candidates:
            versus.get_by_label('Opponent').select_option(value=choice['team'])
            versus.get_by_label('Map').select_option(value=choice['map'])
            card = page.locator('#plan .card.stop')
            card.get_by_label('Habit').select_option(value=choice['id'])
            panel = card.locator('.answers')
            assert panel.is_visible()
            assert panel.locator('li').count() == len(choice['answers'])
            assert 'not a promise' in page.locator('#plan').inner_text()
            assert ('also counts other teams' in panel.inner_text()) == choice['pooled']
            assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), (width, choice)
            page.emulate_media(media='print')
            page.set_viewport_size({'width': 794, 'height': 1123})
            page.locator('.brief').evaluate("(e) => e.style.width = '688px'")
            line = page.locator('.brief section.stop .answer-line')
            assert line.count() == 1
            metrics = line.evaluate('(e) => ({height: e.getBoundingClientRect().height, lineHeight: getComputedStyle(e).lineHeight, width: e.getBoundingClientRect().width})')
            assert metrics['height'] <= float(metrics['lineHeight'].replace('px', '')) * 1.1, (width, choice, line.inner_text(), metrics)
            assert len(re.findall(rb'/Type\s*/Page\b', page.pdf(format='A4'))) == 1, (width, choice)
            page.locator('.brief').evaluate("(e) => e.style.width = ''")
            page.set_viewport_size({'width': width, 'height': 900})
            page.emulate_media(media='screen')
        choice = candidates[0]
        versus.get_by_label('Opponent').select_option(value=choice['team'])
        versus.get_by_label('Map').select_option(value=choice['map'])
        card = page.locator('#plan .card.stop')
        card.get_by_label('Habit').select_option(value=choice['id'])
        before = card.get_by_label('What to try').input_value()
        card.get_by_role('button', name='Add to card').first.click()
        after = card.get_by_label('What to try').input_value()
        assert after.startswith(before) and len(after) > len(before)
        page.get_by_role('button', name='Save plan').click()
        page.locator('#plan .say').get_by_text(re.compile('saved', re.I)).wait_for()
        saved = page.evaluate("JSON.parse(localStorage.getItem('peekaboo.plans'))[0]")
        assert saved['cards'][0]['detail'] == after
        assert not re.search(r'\b\d+\s+of\s+\d+\b', saved['cards'][0]['detail'])
        assert not errors, errors
        print(f'passed answer browser checks: {width}px, {len(candidates)} habits')
        page.close()
    browser.close()