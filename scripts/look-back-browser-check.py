"""Looks at "Would this have helped?" in Know it, for every opponent and map. Needs `npm run dev -- --port 5180`.
Usage: python scripts/look-back-browser-check.py 375 [screenshot.png]"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

def word(h):
    a = h['after']
    if a is None or a['rounds'] < 5: return 'Not tested'
    return 'Came back' if a['uses'] / a['rounds'] > (h['before']['uses'] / h['before']['rounds'] + h['others']) / 2 else 'Did not'


width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
data = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'public/results/look-back.json').read_text(encoding='utf-8'))['entries']
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page, errors = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce').new_page(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:5180/#pe', wait_until='networkidle')
    versus, screen = page.locator('.versus select'), page.locator('#pe')
    teams, maps = [versus.nth(i).locator('option').evaluate_all('o => o.map(x => x.value)') for i in (0, 1)]
    shown = 0
    for t in teams:
        for m in maps:
            versus.nth(0).select_option(t); versus.nth(1).select_option(m)
            e, box = data.get(f'{t}|{m}'), screen.locator('.lookback')
            if not e:
                assert box.count() == 0, (t, m)
                continue
            shown += 1
            text = box.text_content()
            assert not any(w in text for w in ('NaN', 'undefined', 'Infinity', 'predict')), (t, m, text)
            if not e['habits']:
                assert 'Peekaboo had nothing clear to say before this match.' in text, (t, m)
                continue
            words = [word(h) for h in e['habits']]
            assert f"{words.count('Came back')} of {len(words)} came back" in text, (t, m, text)
            assert box.locator('.lookback-rows li').count() == len(e['habits']), (t, m)
            assert box.locator('.lookback-word').all_text_contents() == words, (t, m)
            for h in e['habits']:
                assert f"Before: {h['before']['uses']} of {h['before']['rounds']} rounds" in text, (t, m, h)
                if h['after']: assert f"In the match: {h['after']['uses']} of {h['after']['rounds']} round" in text, (t, m, h)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, t, m)
    assert shown == len(data), (shown, len(data))
    # Keyboard only: reach the map choice with Tab and change it with the arrow keys; the look-back follows.
    versus.nth(0).select_option(label='FlyQuest Red'); versus.nth(1).select_option('lotus')
    page.locator('body').click(position={'x': 1, 'y': 1})
    for _ in range(60):
        page.keyboard.press('Tab')
        if page.evaluate("document.activeElement === document.querySelectorAll('.versus select')[1]"): break
    else:
        raise AssertionError('could not reach the map choice with Tab')
    page.keyboard.press('ArrowDown')
    assert versus.nth(1).input_value() == 'haven', versus.nth(1).input_value()
    assert '4 of 5 came back' in screen.locator('.lookback').text_content()
    if len(sys.argv) > 2: screen.locator('.lookback').screenshot(path=sys.argv[2])
    assert not errors, errors
    print(f'{width}: look-back OK, {shown} match-ups')
