"""Checks that Boo answers with the recordings, and that a coach's own words use the device's voice. Needs `npm run dev -- --port 5180`. Usage: python scripts/voice-browser-check.py 1280"""
import sys

from playwright.sync_api import sync_playwright

width = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
FAKE = '''window.device = []; window.starts = []; window.SpeechRecognition = window.webkitSpeechRecognition = undefined;
const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (at) { starts.push([at, this.buffer.duration]); return start.call(this, at); };
Object.defineProperty(window, 'speechSynthesis', {value: {speak: u => device.push(u.text), cancel() {}, getVoices: () => [], pending: false}});'''
with sync_playwright() as p:
    b = p.chromium.launch(args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'])
    page, errors, missing = b.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce'), [], []
    page.set_default_timeout(8000)
    # Opening the page for the first time can take longer on a busy computer.
    page.set_default_navigation_timeout(30000); page.add_init_script(FAKE); page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: missing.append(r.url) if '/voice/' in r.url and not r.ok else None)
    page.goto('http://localhost:5180/#pe', wait_until='networkidle')
    versus = page.locator('.versus select'); versus.nth(0).select_option(label='FlyQuest Red'); versus.nth(1).select_option('haven')
    page.get_by_role('button', name='Talk to Boo').first.click(); live = page.locator('#live')
    live.get_by_role('button', name='Watch a match').click()
    box = live.locator('form.say-it input:visible').first
    box.fill('three at B, 35 seconds in'); box.press('Enter')
    page.wait_for_function('starts.length >= 2')
    parts = page.evaluate('starts'); assert page.evaluate('device.length') == 0, page.evaluate('device')
    assert all(b0 >= a0 + d - 0.01 for (a0, d), (b0, _) in zip(parts, parts[1:])), parts  # one after the other
    before = len(parts); box.fill('spike down at B'); box.press('Enter'); page.wait_for_function(f'starts.length > {before}')
    assert page.evaluate('device.length') == 0, page.evaluate('device')

    # The job as Eka wrote it was recorded. A job the coach wrote was not.
    live.get_by_role('button', name='Training').click(); live.get_by_role('button', name='I play for us').click()
    live.locator('select:visible').last.select_option(index=1)
    before = page.evaluate('starts.length'); live.get_by_role('button', name='Say my job').click(); page.wait_for_function(f'starts.length > {before}')
    assert page.evaluate('device.length') == 0, page.evaluate('device')
    page.locator('.roster button').nth(1).click(); page.locator('#plan').get_by_role('button', name='Change the plan').click(); page.locator('#plan .jobs textarea').first.fill('Wait for me at the big door.')
    page.get_by_role('button', name='Talk to Boo').first.click(); live.get_by_role('button', name='Say my job').click()
    page.wait_for_function('device.length === 1'); assert 'big door' in page.evaluate('device[0]')
    assert not errors and not missing, (errors, missing)
    b.close()
print('ok', width, 'pieces played:', len(parts))
