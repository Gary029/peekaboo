"""The way into the site: read it, change it, save, open again, copy, print, My page. Needs the app on port 5180.
Usage: python scripts/ways-browser-check.py [width] [folder for pictures]"""
import sys
from playwright.sync_api import sync_playwright

width, shots = int(sys.argv[1]) if len(sys.argv) > 1 else 1280, sys.argv[2] if len(sys.argv) > 2 else None
with sync_playwright() as w:
    b = w.chromium.launch()
    page = b.new_context(viewport={'width': width, 'height': 900}).new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script('delete window.SpeechRecognition; delete window.webkitSpeechRecognition; window.print = () => {}; '
                         'Object.defineProperty(navigator, "clipboard", {value: {writeText: async (t) => { window.copied = t; }}})')
    page.goto('http://localhost:5180')
    page.locator('.versus').wait_for()
    plan = lambda: page.locator('.roster').get_by_role('button', name='Practise it').click()
    plan()
    card = page.locator('.card.read').first
    first = card.locator('.way-in').inner_text()
    assert first.startswith('Way in:') and 'onto' in first, first
    assert card.locator('.minimap polyline').count() == 1
    card.locator('summary', has_text='Why this call').click()
    assert 'not a tested best one' in card.inner_text()
    if shots:
        page.locator('.cards').first.screenshot(path=f'{shots}/ways-plan-{width}.png')

    page.get_by_role('button', name='Change the plan').click()
    menu = page.locator('fieldset.stop').first.get_by_label('Way in')
    menu.select_option(index=1)
    other = menu.locator('option').nth(1).inner_text().split(' (')[0].split(', ')[-1]
    page.get_by_role('button', name='Done').click()
    assert other in card.locator('.way-in').inner_text()
    assert f'from {other}' in page.locator('.jobs').inner_text() or width < 761
    page.get_by_role('button', name='Save plan').click()
    page.locator('.saved button').first.wait_for()
    page.reload()
    page.locator('.versus').wait_for()
    plan()
    assert other not in card.locator('.way-in').inner_text()
    page.locator('.saved button').first.click()
    card.locator('.way-in', has_text=other).wait_for()
    page.evaluate("document.querySelectorAll('details.fold').forEach((d) => { d.open = true; })")
    page.get_by_role('button', name='Copy for Discord').click()
    assert other in page.evaluate('window.copied')
    page.get_by_role('button', name='Coach page').click()
    assert 'Way in:' in page.locator('.brief').text_content()

    page.get_by_role('button', name="Next: open a player's page").click()
    me = page.locator('.me-view')
    me.get_by_role('button', name='gia').first.click()
    me.get_by_role('heading', name='Our way in').wait_for()
    assert other in me.inner_text()
    if shots:
        me.screenshot(path=f'{shots}/ways-me-{width}.png')

    # "Name no way" takes it away everywhere.
    page.get_by_role('button', name='Change the plan').count() or plan()
    page.get_by_role('button', name='Change the plan').click()
    menu.select_option('none')
    page.get_by_role('button', name='Done').click()
    assert card.locator('.way-in').count() == 0
    assert page.evaluate('document.documentElement.scrollWidth') <= width
    assert not errors, errors
    b.close()
print('OK: the way in shows, changes, is saved and reaches the player')
