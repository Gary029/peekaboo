import re

from playwright.sync_api import sync_playwright


cases = [
    ('Haven', 'SEN Otters', 'attack', '12.09', 'Cypher/Jett/Omen/Phoenix/Sova', 'avery', 'Owl Drone', 23, 28),
    ('Haven', 'SEN Otters', 'defend', '12.09', 'Cypher/Jett/Omen/Phoenix/Sova', 'oasis', 'Tailwind', 28, 31),
    ('Lotus', 'Cloud9 GC', 'attack', '13.02', 'Fade/Neon/Omen/Viper/Vyse', 'yunie', 'Shear', 47, 52),
    ('Lotus', 'Cloud9 GC', 'defend', '13.02', 'Fade/Neon/Omen/Viper/Vyse', 'marceline', 'High Gear', 41, 51),
    ('Pearl', 'SEN Otters', 'attack', '12.09', 'Astra/Fade/Jett/Killjoy/Phoenix', 'may2', 'Stars', 20, 20),
    ('Pearl', 'SEN Otters', 'defend', '12.09', 'Astra/Fade/Jett/Killjoy/Phoenix', 'avery', 'Prowler', 20, 23),
    ('Pearl', 'SEN Otters', 'defend', '12.09', 'Astra/Fade/Jett/Killjoy/Phoenix', 'oasis', None, 7, 23),
    ('Split', 'FlyQuest Red', 'attack', '12.09', 'KAYO/Omen/Skye/Viper/Waylay', 'melya', 'Toxic Screen', 31, 31),
    ('Split', 'FlyQuest Red', 'defend', '12.09', 'KAYO/Omen/Skye/Viper/Waylay', 'melya', 'Toxic Screen', 30, 30),
    ('Split', 'FlyQuest Red', 'defend', '12.09', 'KAYO/Omen/Skye/Viper/Waylay', 'edith', None, 10, 30),
]
normal = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce')
    page.goto('http://localhost:5180', wait_until='networkidle')
    page.get_by_role('button', name='Open the map').click()
    panel = page.locator('#map')
    data = page.evaluate("async () => await (await fetch('/results/map.json')).json()")
    for map_name, team, side, patch_name, agents, player, ability, n, rounds in cases:
        patch, lineup = panel.get_by_label('Patches'), panel.get_by_label('Line-up')
        patch.select_option(value='')
        lineup.select_option(value='')
        panel.get_by_label('Team').select_option(value=next(k for k, v in data['teams'].items() if v == team))
        panel.locator('.filters label').filter(has_text='Map').locator('select').select_option(value=map_name.lower())
        panel.locator('.filters label').filter(has_text=re.compile(r'^Side')).locator('select').select_option(value=side)
        patch.focus()
        page.wait_for_function("[...document.querySelectorAll('#map label')].find(x => x.textContent.startsWith('Patches'))?.querySelector('option:nth-child(2)')")
        patch.select_option(value=patch_name)
        wanted = sorted(normal(a) for a in agents.split('/'))
        keys = lineup.locator('option').evaluate_all('xs => xs.map(x => x.value).filter(Boolean)')
        line = next(k for k in keys if sorted(normal(a) for a in k.split('|')) == wanted)
        lineup.select_option(value=line)
        player_id = next(k for k, v in data['players'].items() if v.lower() == player.lower() and any(r[0] == next(t for t, name in data['teams'].items() if name == team) and r[1] == map_name.lower() and r[2] == side and r[3] == k for r in data['abilities'] + data['operator']))
        panel.get_by_label('Player').select_option(value=player_id)
        panel.get_by_label('Agent', exact=True).select_option(value='')
        if ability:
            panel.get_by_role('button', name='Abilities', exact=True).click()
            choice = panel.get_by_label('Ability', exact=False)
            options = choice.locator('option').evaluate_all('xs => xs.map(x => ({value: x.value, label: x.textContent}))')
            choice.select_option(value=next(x['value'] for x in options if normal(x['label']) == normal(ability)))
        else:
            panel.get_by_role('button', name='Operator', exact=True).click()
            panel.get_by_label('Time').select_option(value='0')
        text = panel.locator('.summary').inner_text()
        assert f'in {n} of {rounds} rounds' in text, (map_name, player, ability, text)
        print(f'{map_name} {side} {player} {ability or "Operator"}: {n}/{rounds}')
    browser.close()