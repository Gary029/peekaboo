"""Exact spots: tap the map, save, open again, print, My page and Boo. Needs the app on port 5180.
Usage: python scripts/spots-browser-check.py [width]"""
import re
import sys
from playwright.sync_api import sync_playwright

width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
with sync_playwright() as w:
    b = w.chromium.launch()
    page = b.new_context(viewport={'width': width, 'height': 900}).new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script('delete window.SpeechRecognition; delete window.webkitSpeechRecognition; window.print = () => {}')
    page.goto('http://localhost:5180')
    page.locator('.versus').wait_for()
    plan = lambda: page.locator('.roster').get_by_role('button', name='Practise it').click()
    change = page.get_by_role('button', name='Change the plan')
    plan()
    assert page.locator('.spots').count() == 0
    change.click()
    first = page.locator('.spotpicker').first
    first.get_by_label('Who and what').select_option(label='gia: Dark cover')
    svg = first.locator('svg')
    svg.scroll_into_view_if_needed()
    box = svg.bounding_box()
    svg.click(position={'x': 3, 'y': 3})
    assert first.locator('li').count() == 0 and 'Tap on the map' in first.inner_text()
    svg.click(position={'x': box['width'] * .6, 'y': box['height'] * .35})
    assert first.locator('li').count() == 1
    first.get_by_label('Remove spot 1').click()
    assert first.locator('li').count() == 0
    first.get_by_label('Or choose a place').select_option(label='A Lobby')
    assert 'near C Site' in first.inner_text()
    first.get_by_label('Or choose a place').select_option(label='C Long')
    assert 'near C Site' not in first.inner_text()
    assert page.evaluate('document.documentElement.scrollWidth') <= width

    # Another habit writes a new call, so its spots go, and come back with the old call.
    habit = page.locator('fieldset.stop').first.get_by_label('From the counts')
    old = habit.input_value()
    habit.select_option(index=1 if habit.locator('option').nth(1).get_attribute('value') != old else 2)
    assert first.locator('li').count() == 0
    page.get_by_role('button', name='Bring the old call back').click()
    assert first.locator('li').count() == 2

    page.get_by_role('button', name='Done').click()
    page.get_by_role('button', name='Save plan').click()
    page.locator('.saved button').first.wait_for()
    page.reload()
    page.locator('.versus').wait_for()
    plan()
    page.locator('.saved button').first.click()
    page.locator('.card.read .spots li').nth(1).wait_for()

    # The player sees and hears only their own spots.
    page.get_by_role('button', name="Next: open a player's page").click()
    me = page.locator('.me-view')
    me.get_by_role('button', name='gia').first.click()
    me.get_by_role('heading', name='My spots').wait_for()
    ask = me.locator('input').first
    ask.fill('where do I smoke on C')
    ask.press('Enter')
    me.get_by_text('Call 1: Dark cover on A Lobby, before we go in. Call 1: Dark cover on C Long, before we go in.').wait_for()
    me.get_by_role('button', name='yunie').first.click()
    assert me.get_by_role('heading', name='My spots').count() == 0

    # The most a plan can hold is still saved, and each printed sheet is one page.
    plan()
    change.click()
    for k in range(page.locator('.spotpicker').count()):
        p = page.locator('.spotpicker').nth(k)
        while p.locator('li').count() < 4:
            p.get_by_label('Or choose a place').select_option(label='C Long')
        p.get_by_label('Or choose a place').select_option(label='C Long')
        assert p.locator('li').count() == 4 and 'At most 4' in p.inner_text()
    page.get_by_role('button', name='Done').click()
    page.locator('details:has(.take)').evaluate('e => { e.open = true }')
    for name in ('Coach page', 'Player jobs'):
        page.get_by_role('button', name=name).click()
        page.emulate_media(media='print')
        assert 'Dark cover on C Long' in page.locator('.brief').text_content()
        pages = len(re.findall(rb'/Type\s*/Page\b', page.pdf(format='A4')))
        assert pages == 1, f'{name}: {pages} pages'
        page.emulate_media(media='screen')
    assert not errors, errors
    print('exact spots work')
    b.close()
