"""Uses the match plan, the practice plan and both modes of Boo like a coach would, with a stand-in for the microphone. Needs `npm run dev -- --port 5180`. Usage: python scripts/live-browser-check.py 1280 [folder for pictures]"""
import re
import sys

from playwright.sync_api import sync_playwright

width, shots = int(sys.argv[1]) if len(sys.argv) > 1 else 1280, sys.argv[2] if len(sys.argv) > 2 else None
FAKE = '''window.AudioContext = undefined; window.spoken = []; window.SpeechRecognition = class { static async available() { return window.pack ?? 'available'; } processLocally = false; start(t) { window.rec = this; window.local = this.processLocally; } stop() { this.onend?.(); } };
SpeechRecognition.prototype.processLocally = false;
window.hearing = (s) => rec.onresult({resultIndex: 0, results: [Object.assign([{transcript: s}], {isFinal: true})]});
Object.defineProperty(window, 'speechSynthesis', {value: {speak: u => spoken.push(u.text), cancel() {}, getVoices: () => [], pending: false}});'''
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    c = b.new_context(viewport={'width': width, 'height': 900}, reduced_motion='reduce'); c.add_init_script(FAKE)
    page, errors = c.new_page(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('http://localhost:8787/**', lambda r: r.abort())
    fits = lambda: page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.clock.install()
    page.goto('http://localhost:5180/#plan', wait_until='networkidle')
    versus, plan, live = page.locator('.versus select'), page.locator('#plan'), page.locator('#live')
    versus.nth(0).select_option(label='FlyQuest Red'); versus.nth(1).select_option('haven')

    # The match plan opens as something to read. Its count can be checked match by match, and with the data also round by round.
    unfold = lambda: plan.locator('.fold, .last details').evaluate_all('l => l.forEach((x) => { x.open = true; })'); unfold()
    assert plan.locator('textarea').count() == 0 and plan.locator('.minimap').count() == 3
    if width < 760: assert page.evaluate("[...document.querySelectorAll('#plan .fold')].forEach((x) => { x.open = false; }) ?? document.documentElement.scrollHeight") < 4200
    first = plan.locator('.card.stop').first; first.get_by_text('Why this call').click(); first.get_by_text('matches behind this').click()
    first.locator('table').wait_for(); assert first.locator('tbody tr').count() == 6 and '20 Jul' in first.locator('tbody tr').first.inner_text() and fits()
    unfold(); first.get_by_text('Why this call').click(); change = lambda: plan.get_by_role('button', name='Change the plan').click(); change()
    # Last time first, three calls, five jobs, and a job the coach changed stays changed.
    assert 'We lost on Haven' in plan.locator('.last').inner_text() and '9:13' in plan.locator('.score').inner_text().replace('\n', '')
    assert plan.locator('.card.stop').count() == 3 and plan.locator('.jobs li').count() == 5 and fits()
    plan.get_by_text('Why this call').first.click()
    assert 'Against us: 11 of 12 rounds' in plan.inner_text()
    versus.nth(1).select_option('pearl'); plan.get_by_text('Start with Pearl').first.wait_for(); assert 'Watch Pearl' in plan.locator('.hoursplan').inner_text(); plan.get_by_role('button', name='Open the match plan for Haven').click(); assert 'We lost on Haven' in plan.locator('.last').inner_text()
    if shots: plan.screenshot(path=f'{shots}/plan-{width}.png')
    job = plan.locator('.jobs textarea').first; first = job.input_value(); job.fill('Break the Alarmbot, then wait.')
    plan.get_by_role('button', name='Save plan').click(); plan.locator('.say').get_by_text('saved').wait_for()
    page.reload(wait_until='networkidle'); versus.nth(0).select_option(label='FlyQuest Red'); versus.nth(1).select_option('haven'); change(); unfold()
    # The plan that was saved last is open again after a reload.
    assert plan.locator('.jobs textarea').first.input_value() == 'Break the Alarmbot, then wait.'
    plan.locator('.saved button').first.click(); assert plan.locator('.jobs textarea').first.input_value() == 'Break the Alarmbot, then wait.'
    plan.get_by_role('button', name='Use the first version').click(); assert plan.locator('.jobs textarea').first.input_value() == first
    hours = plan.get_by_label('Practice hours'); hours.select_option('1'); assert plan.locator('.hoursplan > li').count() == 1 and 'no time for a scrim' in plan.inner_text()
    hours.select_option('4'); assert plan.locator('.hoursplan > li').count() == 4 and 'Start with Haven' in plan.inner_text() and fits()

    # Live: talk, and Boo answers aloud with the count.
    page.get_by_role('button', name='Talk to Boo').first.click()
    assert 'For watching only' in live.inner_text() and 'may send the sound' in live.inner_text()  # nothing asked yet
    versus.nth(1).select_option('pearl'); live.locator('.actions').get_by_role('button', name='Talk to Boo').click()
    live.get_by_text('stays on this device').first.wait_for(); page.wait_for_function('window.local === true')
    for s in ('they are attacking', 'two abilities near A thirty seconds in'): page.evaluate('s => hearing(s)', s)
    live.get_by_text('2 abilities near A').first.wait_for(); answer = live.locator('.bubble:visible').inner_text()
    assert answer.startswith('Likely A') and page.evaluate('spoken.at(-1)').startswith('Likely A') and fits()
    if shots: live.screenshot(path=f'{shots}/live-{width}.png')
    page.evaluate('hearing("banana pancakes tomorrow")'); live.get_by_text(re.compile('I only help with the match plan|I did not understand that')).first.wait_for(); assert re.search('I only help|I did not catch that', page.evaluate('spoken.join(" ")'))
    page.evaluate('hearing("they planted B, three against four")'); live.get_by_text('Spike down at B').wait_for(); assert '3 against 4' in live.locator('.bubble:visible').inner_text(); live.get_by_role('button', name='New round').click()
    page.evaluate('hearing("they rush B")'); live.get_by_text('4 of them near B').wait_for(); live.get_by_role('group', name='How many near B?').get_by_role('button', name='2', exact=True).click(); live.get_by_text('Players at B: 2').wait_for(); assert 'These odds are from all teams, not only FlyQuest Red' in live.inner_text() and fits()
    live.get_by_role('button', name='Stop listening').click(); live.get_by_label('Tell Boo', exact=True).fill('five against four'); live.locator('form button:visible').click()
    assert '5 against 4' in live.locator('.bubble:visible').inner_text()
    live.get_by_role('button', name='New round').click(); assert live.locator('.bubble:visible').inner_text().startswith('No sign yet')
    # A question about our plan gets the plan, and the round does not change.
    live.get_by_label('Tell Boo', exact=True).fill('three at B'); live.locator('form button:visible').click(); live.get_by_text('Players at B: 3').wait_for()
    live.get_by_label('Tell Boo', exact=True).fill('who leads call 1?'); live.locator('form button:visible').click(); live.get_by_text('A question for the match plan').wait_for()
    assert 'call 1' in live.locator('.bubble:visible').inner_text() and live.get_by_role('button', name='Players at B: 3').count() == 1 and fits(); live.get_by_role('button', name='New round').click()
    live.get_by_role('button', name='Ability near B: 0').click(); assert live.get_by_role('button', name='Ability near B: 1').count() == 1

    # Where they stand: by button and by voice. It is forgotten after five seconds, because players move.
    live.get_by_role('button', name='New round').click()
    for n in range(3): live.get_by_role('button', name=f'Players at B: {n}').click()
    assert 'Their biggest group is 3 near B' in live.inner_text() and fits()
    if shots: live.screenshot(path=f'{shots}/stand-{width}.png')
    page.clock.run_for(6000); live.get_by_role('button', name='Ability near A: 0').click(); assert live.get_by_role('button', name='Players at B: 0').count() == 1 and 'Their biggest group is' not in live.inner_text()
    live.get_by_label('Tell Boo', exact=True).fill('three at B, twenty five seconds in'); live.locator('form button:visible').click()
    assert '3 of them near B' in live.inner_text() and live.get_by_role('button', name='Players at B: 3').count() == 1
    live.get_by_role('button', name='New round').click(); assert live.get_by_role('button', name='Players at B: 0').count() == 1

    # Training: the script is hidden, one try runs by the clock, and ten results give a decision.
    live.get_by_role('button', name='Training').click(); assert live.locator('.facts:visible').count() == 0
    live.get_by_role('button', name='Start try 1').click(); page.clock.run_for(6000); live.locator('.bubble:visible', has_text='seconds in').wait_for()
    assert any(s.startswith('Try 1') for s in page.evaluate('spoken')) and any(s.startswith('Go') for s in page.evaluate('spoken'))
    page.clock.run_for(100_000); live.get_by_role('button', name='It worked').click()
    for i in range(2, 11):
        live.get_by_role('button', name=f'Start try {i}').click(); live.get_by_role('button', name='Stop this try').click()
        live.get_by_role('button', name='It worked' if i < 7 else 'It did not work').click()
    assert 'worked in 6 of 10. Change the answer' in live.inner_text() and fits()
    live.get_by_role('button', name='Start ten new tries').click(); live.get_by_role('button', name='Show the script').click(); assert live.locator('.facts:visible li').count() > 0
    if shots: live.screenshot(path=f'{shots}/training-{width}.png')

    # The copying side by voice: start, stop, and the result.
    live.get_by_role('button', name='Hide the script').click(); mic = live.locator('.mic:visible'); mic.get_by_role('button', name='Talk to Boo').click()
    say = lambda t: (page.evaluate('s => hearing(s)', t), page.wait_for_timeout(150)); say('start'); live.get_by_role('button', name='Stop this try').wait_for(); say('stop'); live.get_by_role('button', name='It worked').wait_for(); say("it didn't work"); live.get_by_role('button', name='Start try 2').wait_for()

    # Our player: choose a name, hear the coach's words, ask, and give results. The script stays hidden from them.
    live.get_by_role('button', name='I play for us').click(); assert live.locator('.bubble:visible').count() == 0
    who = live.get_by_label('Who are you?'); who.select_option(index=1); versus.nth(1).select_option('haven'); page.wait_for_timeout(100)
    page.locator('.roster').get_by_role('button', name='Practise it').click(); plan.locator('.jobs textarea').first.fill('Break the Alarmbot, then wait.'); page.get_by_role('button', name='Talk to Boo').first.click()
    bubble = live.locator('.bubble:visible'); live.get_by_role('button', name='Say my job').click(); assert 'Break the Alarmbot, then wait.' in bubble.inner_text() and 'Break the Alarmbot' in page.evaluate('spoken.at(-1)')
    live.locator('.mic:visible').get_by_role('button', name='Talk to Boo').click()
    say('what if I see the alarmbot'); assert bubble.inner_text().startswith('Call '); said = bubble.inner_text(); say(said); assert bubble.inner_text() == said
    say('it worked'); assert '1 of 10 done' in bubble.inner_text(); say("it didn't work"); assert '2 of 10 done' in bubble.inner_text(); say('how am I doing'); assert 'your job in 1 of 2' in bubble.inner_text(); assert fits() and live.get_by_text('Show the script').is_visible() is False
    if shots: live.screenshot(path=f'{shots}/player-{width}.png')
    for _ in range(8): live.get_by_role('button', name='I did my job').click()
    assert '9 of 10. You are ready for a scrim' in bubble.inner_text(); live.get_by_role('button', name='Start ten new tries').click(); assert live.locator('.tries:visible .good').count() == 0

    # Every opponent and map works in both screens.
    for t in versus.nth(0).locator('option').evaluate_all('o => o.map(x => x.value)'):
        for m in versus.nth(1).locator('option').evaluate_all('o => o.map(x => x.value)'):
            versus.nth(0).select_option(t); versus.nth(1).select_option(m)
            text = plan.text_content() + live.text_content(); assert not any(w in text for w in ('NaN', 'undefined', 'Infinity')), (t, m)
    assert not errors, errors
    print(f'{width}: match plan, practice plan and Boo OK'); b.close()
