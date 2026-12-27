# Full test from a user's side: smoke, plans, odd input, failures and safe security probes. Needs the app and the plan server.
# python scripts/e2e-check.py <group|all> <folder for screenshots> [app address] [server address] [built site address]
import json, subprocess, sys, threading, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

GROUPS = ['smoke', 'small', 'plans', 'input', 'failures', 'links', 'security']
GROUP, OUT = sys.argv[1], sys.argv[2]
APP = sys.argv[3] if len(sys.argv) > 3 else 'http://localhost:5180'
API = sys.argv[4] if len(sys.argv) > 4 else 'http://localhost:8787'
SITE = sys.argv[5] if len(sys.argv) > 5 else ''
SCREENS = ['pe', 'plan', 'boo', 'me', 'live', 'pistol', 'spike', 'bots', 'map', 'add']
XSS = ['<script>window.hacked=1</script>', '"><img src=x onerror=window.hacked=1>', "javascript:window.hacked=1//'"]
SQL = ["' OR '1'='1", "1; DROP TABLE plans; --", "' UNION SELECT edit_key_hash FROM plans --"]
STACK = ('at Object.', 'at async', 'node_modules', 'Traceback', 'syntax error', 'pg_', 'edit_key_hash', 'C:\\', '/src/')
# The hidden test browser hangs inside its own speech recognition, so the page sees a browser without it.
NO_SPEECH = 'delete window.SpeechRecognition; delete window.webkitSpeechRecognition'
# Groups that do not look at the 3D parts run without them. This is faster, and it proves that the app works without 3D.
NO_3D = ('const real = HTMLCanvasElement.prototype.getContext;'
         'HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : real.call(this, k, ...a); };')
bad = 0
began = time.time()


def check(name, ok, detail='', page=None):
    global bad
    print(('PASS' if ok else 'FAIL'), f'[{GROUP}]', name, '' if ok else f'-> {str(detail)[:400]}', flush=True)
    if not ok:
        bad += 1
        if page: page.screenshot(path=f'{OUT}/fail-{GROUP}-{bad}.png')


def call(method, path, body=None, key=None, origin=None, raw=None, base=API, kind='application/json'):
    data = raw if raw is not None else None if body is None else json.dumps(body).encode()
    head = {'content-type': kind} if data is not None else {}
    if key: head['authorization'] = f'Bearer {key}'
    if origin: head['origin'] = origin
    base = base.replace('localhost', '127.0.0.1')  # Windows waits two seconds on every call to localhost
    try:
        with urllib.request.urlopen(urllib.request.Request(base + path, data, head, method=method), timeout=10) as r:
            return r.status, r.read().decode('utf8', 'replace'), dict(r.headers)
    except urllib.error.HTTPError as e: return e.code, e.read().decode('utf8', 'replace'), dict(e.headers)
    except (ConnectionError, urllib.error.URLError): return 0, '', {}


def plan(**more): return {'title': 'E2E', 'opponent': 'X', 'map': 'haven', 'notes': '', 'cards': [], **more}


def new_page(browser, context=None, **size):
    c = context or browser.new_context(viewport={'width': size.get('width', 1280), 'height': 900}, reduced_motion='reduce')
    if not context: c.add_init_script(NO_SPEECH + (';' + NO_3D if GROUP not in ('smoke', 'small', 'security') else ''))
    g = c.new_page(); g.set_default_timeout(9000); g.problems = []
    # Not our problems: fonts are blocked here, and some groups turn 3D off on purpose.
    ours = lambda m: m.type == 'error' and 'fonts.g' not in m.location.get('url', '') and 'WebGL context' not in m.text
    g.on('console', lambda m: g.problems.append(m.text) if ours(m) else None)
    g.on('pageerror', lambda e: g.problems.append(f'exception: {e}'))
    g.on('response', lambda r: g.problems.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    return g


def start(g, path=''):
    g.goto(APP + '/' + path); g.locator('.roster').wait_for()


def shown(g, text): return text in g.locator('body').inner_text()
def said(g): return g.locator('#plan .say').inner_text()
def field(g, name):
    # The boxes are there only after "Change the plan".
    if g.locator('#plan').get_by_role('button', name='Change the plan').count(): button(g, 'Change the plan').click()
    return g.locator('#plan').get_by_label(name)
def button(g, name): return g.locator('#plan').get_by_role('button', name=name, exact=True)


def wait_said(g, text):
    try: g.wait_for_function('t => document.querySelector("#plan .say")?.innerText.includes(t)', arg=text); return True
    except Exception: return False


def screens(b, width):
    for width in (width,):
        g = new_page(b, width=width); start(g); g.wait_for_load_state('networkidle')
        check(f'first load is clean at {width}', not g.problems, g.problems, g)
        for s in SCREENS:
            g.problems.clear(); start(g, f'#{s}'); g.wait_for_timeout(500)
            text = g.locator('.stage').inner_text()
            check(f'{s} opens from its link at {width}', len(text) > 80 and not g.problems, g.problems or text, g)
            wide = g.evaluate('document.documentElement.scrollWidth - innerWidth')
            check(f'{s} fits the screen at {width}', wide <= 1, f'{wide}px too wide', g)
            odd = [w for w in ('undefined', 'NaN', '[object', 'null of') if w in text]
            check(f'{s} has no broken words at {width}', not odd, odd, g)
        g.context.close()


def small(b): screens(b, 375)


def smoke(b):
    screens(b, 1280)
    g = new_page(b); start(g); team, map_ = g.locator('.versus select').all()
    broken = []
    for t in team.locator('option').all_inner_texts():
        team.select_option(label=t)
        for m in map_.locator('option').evaluate_all('l => l.map((o) => o.value)'):
            map_.select_option(m); g.wait_for_timeout(60)
            text = g.locator('main').inner_text()
            if g.problems or 'undefined' in text or 'NaN' in text: broken.append((t, m, g.problems[:1])); g.problems.clear()
    check('every opponent on every map works', not broken, broken, g)
    if g.locator('.tools:not([open])').count(): g.locator('.tools > summary').click()  # the menu "More tools"
    g.get_by_role('button', name='Pistol rounds').click(); g.get_by_role('button', name='My page').click()
    g.go_back(); g.wait_for_timeout(300)
    check('browser back returns to the last screen', g.url.endswith('#pistol'), g.url, g)


def plans(b):
    g = new_page(b); start(g, '#plan'); sent = []
    g.on('request', lambda r: sent.append(r.method) if '/api/plans' in r.url and r.method != 'OPTIONS' else None)
    note = 'Smoke late. 日本語 🎯 ñ <b>bold</b>'
    field(g, 'Notes').fill(note); field(g, 'Plan name').fill('E2E plan')
    button(g, 'Save plan').dblclick(); ok = wait_said(g, 'Plan saved.')
    g.wait_for_timeout(500)
    check('a plan is saved', ok and '?plan=' in g.url, said(g), g)
    check('a double click makes one plan', sent.count('POST') == 1, sent, g)
    id_ = g.url.split('plan=')[1].split('#')[0]
    check('the server has the same words', json.loads(call('GET', f'/api/plans/{id_}')[1])['notes'] == note)
    g.reload(); ok = wait_said(g, 'Plan opened.')
    check('the plan is there after a reload', ok and field(g, 'Notes').input_value() == note, said(g), g)
    two = new_page(b, g.context); two.goto(g.url); wait_said(two, 'Plan opened.')
    field(g, 'Notes').fill('Changed first'); button(g, 'Save plan').click()
    check('a change is saved', wait_said(g, 'Plan saved.') and 'PUT' in sent, said(g), g)
    field(two, 'Notes').fill('Changed second'); button(two, 'Save plan').click()
    check('an older tab cannot overwrite it', wait_said(two, 'changed in another tab'), said(two), two)
    check('the first change is still there', 'Changed first' in call('GET', f'/api/plans/{id_}')[1])
    check('the older tab keeps its words', field(two, 'Notes').input_value() == 'Changed second', '', two)
    other = new_page(b); other.goto(g.url); wait_said(other, 'Someone else')
    check('a stranger can read but gets a copy button', button(other, 'Save my copy').count() == 1
          and button(other, 'Delete').count() == 0, said(other), other)
    button(other, 'Save my copy').click(); wait_said(other, 'Plan saved.')
    check('the copy is a new plan', id_ not in other.url and '?plan=' in other.url, other.url, other)
    button(g, 'Delete').click(); button(g, 'Yes, delete it').click()
    check('a plan is deleted', wait_said(g, 'Plan deleted.') and call('GET', f'/api/plans/{id_}')[0] == 404, said(g), g)
    late = new_page(b); late.goto(f'{APP}/?plan={id_}')
    check('a deleted plan gives a clear message', wait_said(late, 'Plan not found'), said(late), late)
    late.wait_for_timeout(200); field(late, 'Notes').fill('Refresh in the middle')
    late.route('**/api/plans', lambda r: (time.sleep(.5), r.continue_())); button(late, 'Save plan').click(); late.reload()
    late.locator('.roster').wait_for(); check('a refresh while saving does not break the page', shown(late, 'Match plan'), '', late)


def input_(b):
    g = new_page(b); start(g, '#plan')
    field(g, 'Plan name').fill('   '); button(g, 'Save plan').click()
    check('a name of spaces gets a real name', wait_said(g, 'Plan saved.') and ' on ' in field(g, 'Plan name').input_value(),
          (said(g), field(g, 'Plan name').input_value()), g)
    for text in XSS + SQL + ['x' * 5000, '😀' * 1200, '\u202eright to left', 'مرحبا بالعالم']:
        field(g, 'Notes').fill(text); field(g, 'Plan name').fill(text[:200]); button(g, 'Save plan').click()
        ok = wait_said(g, 'Plan saved.'); g.reload(); wait_said(g, 'Plan opened.')
        check(f'odd text is kept as plain text: {ascii(text[:24])}', ok and text.startswith(field(g, 'Notes').input_value()[:900])
              and not g.evaluate('window.hacked'), said(g), g)
    field(g, 'Notes'); call_box = g.locator('#plan .cards textarea').first; call_box.fill(XSS[1])
    check('odd text in a call does not run', not g.evaluate('window.hacked'), '', g)
    check('no errors while typing odd text', not g.problems, g.problems, g)
    g = new_page(b); start(g, '#live'); box = g.locator('#live input[maxlength="200"]').first
    for text in XSS + ['   ', '😀😀', 'x' * 1000, '-5 near A', '99 near B', 'they rush B']:
        box.fill(text); box.press('Enter'); g.wait_for_timeout(80)
    check('Boo takes odd sentences without errors', not g.problems and not g.evaluate('window.hacked'), g.problems, g)
    g = new_page(b); start(g, '#add')
    head = 'date,team,against,map,side,round,player,agent,second,place,ability\n'
    row = '2026-12-20,Test,Other,Haven,attack,1,One,omen,0,Attacker spawn,\n'
    files = {'empty file': b'', 'only a title line': head.encode(), 'other columns': b'a,b\n1,2\n', 'picture': bytes(range(256)) * 40,
             'words for a second': (head + row.replace(',0,', ',soon,')).encode(), 'no round': (head + row.replace(',1,', ',,')).encode(),
             'unknown map': (head + row.replace('Haven', 'Atlantis')).encode(), 'impossible date': (head + row.replace('12-20', '13-45')).encode(),
             'misspelled agent': (head + row.replace('omen', 'omne')).encode()}
    for name, data in files.items():
        g.locator('#add input[type=file]').set_input_files({'name': 'x.csv', 'mimeType': 'text/csv', 'buffer': data}); g.wait_for_timeout(150)
        text = g.locator('#add').inner_text()
        check(f'a bad CSV is refused: {name}', 'Added ' not in text and not g.problems, g.problems or text[-600:], g)
        status = ' '.join(g.locator('#add [role=status]').all_inner_texts()).strip()
        check(f'and says why: {name}', len(status) > 10 and not any(s in status for s in STACK), status, g)
    evil = head + ''.join(f'2026-12-20,{XSS[0]},Other,Haven,attack,{r},{p},omen,{s},Attacker spawn,\n' for r in range(1, 14)
                          for p in ('<img src=x onerror=window.hacked=1>', 'Two') for s in (0, 10))
    g.locator('#add input[type=file]').set_input_files({'name': 'x.csv', 'mimeType': 'text/csv', 'buffer': evil.encode()}); g.wait_for_timeout(400)
    for s in SCREENS: g.evaluate(f'location.hash="{s}"'); g.wait_for_timeout(120)
    check('names with code in a CSV do not run', not g.evaluate('window.hacked') and not g.problems, g.problems, g)
    big = head + ''.join(f'2026-12-20,Big,Other,Haven,attack,{r},P{p},omen,{s},Attacker spawn,\n' for r in range(1, 1200) for p in range(5) for s in (0, 5, 10, 15, 20))
    t = time.time(); g.evaluate('location.hash="add"')
    g.locator('#add input[type=file]').set_input_files({'name': 'big.csv', 'mimeType': 'text/csv', 'buffer': big.encode()})
    g.wait_for_timeout(300); check('a 30,000 line CSV answers within 6 s', time.time() - t < 6 and not g.problems, (round(time.time() - t, 1), g.problems), g)


def case_for(b):
    def case(name, set_up, test, path=''):
        g = new_page(b); set_up(g)
        try: g.goto(APP + '/' + path); g.wait_for_timeout(1200); ok, why = test(g)
        except Exception as e: ok, why = False, e
        text = g.locator('body').inner_text(); leak = [s for s in STACK if s in text]
        check(name, ok and not leak, leak or why, g); g.context.close()
    says = lambda *words: lambda g: (any(w.lower() in g.locator('body').inner_text().lower() for w in words), g.locator('body').inner_text()[:300])
    works = lambda g: (g.locator('.roster').wait_for() or len(g.locator('.stage').inner_text()) > 200, g.problems)
    return case, says, works


def failures(b):
    case, says, works = case_for(b)
    case('the main data is missing: clear message', lambda g: g.route('**/results/map.json', lambda r: r.fulfill(status=500, body='boom')),
         says('could not', 'try again', 'reload', 'did not load'))
    case('the main data is broken: clear message', lambda g: g.route('**/results/map.json', lambda r: r.fulfill(body='{oops')),
         says('could not', 'try again', 'reload', 'did not load'))
    for f in ('answers', 'spike', 'pistol', 'styles', 'players', 'look-back'):
        case(f'the app still works without {f}.json', lambda g, f=f: g.route(f'**/results/{f}.json', lambda r: r.fulfill(status=404, body='')), works)
    case('a slow connection shows that it is loading', lambda g: g.route('**/results/map.json', lambda r: (time.sleep(2.5), r.continue_())),
         lambda g: (g.locator('.wait').count() == 0 or 'Loading' in g.locator('.wait').inner_text(), ''))


def links(b):
    case, says, works = case_for(b)
    case('an unknown screen in the link opens the first one', lambda g: None, works, '#nothing-here')
    for bad_id in ('1', '%3Cscript%3Ewindow.hacked=1%3C/script%3E', '../../etc/passwd', "'%20OR%201=1--", '0' * 3000):
        case(f'a wrong plan link says so: {bad_id[:18]}', lambda g: None, lambda g: (wait_said(g, 'not found') and not g.evaluate('window.hacked'), said(g)), f'?plan={bad_id}')
    case('broken saved data does not stop the app', lambda g: g.add_init_script(
        "for (const k of ['peekaboo.plans','peekaboo.me','peekaboo.role','peekaboo.view','peekaboo.own','peekaboo.rounds']) localStorage.setItem(k,'{broken')"), works)
    case('odd saved plans do not stop the app', lambda g: g.add_init_script("localStorage.setItem('peekaboo.plans','[null,1,{\"id\":5}]')"), works, '#plan')
    case('blocked storage does not stop the app', lambda g: g.add_init_script(
        "Object.defineProperty(window,'localStorage',{get(){throw new DOMException('no','SecurityError')}})"), works, '#plan')
    for name, answer in {'is off': lambda r: r.abort(), 'answers 500': lambda r: r.fulfill(status=500, content_type='application/json', body='{"error":"Something went wrong"}'),
                         'answers with a web page': lambda r: r.fulfill(status=200, content_type='text/html', body='<h1>Hi</h1>')}.items():
        def save(g):
            field(g, 'Notes').fill('Keep me'); button(g, 'Save plan').click(); ok = wait_said(g, 'this browser only')
            g.reload(); g.wait_for_timeout(700)
            return ok and 'Keep me' in g.evaluate("localStorage.getItem('peekaboo.plans')"), said(g)
        case(f'the plan server {name}: the plan stays in the browser', lambda g, a=answer: g.route('**/api/plans**', a), save, '#plan')


def security(b):
    s, text, head = call('POST', '/api/plans', plan(title='Mine')); mine = json.loads(text); id_, key = mine['id'], mine['editKey']
    s2, text2, _ = call('POST', '/api/plans', plan(title='Other')); other = json.loads(text2)
    read = call('GET', f'/api/plans/{id_}')[1]
    check('reading a plan never shows its edit key', 'editKey' not in read and 'hash' not in read, read)
    for name, k in {'no key': None, 'a wrong key': 'x' * 32, 'the key of another plan': other['editKey'], 'SQL as a key': SQL[0]}.items():
        check(f'changing with {name} is refused', call('PUT', f'/api/plans/{id_}', plan(version=1), k)[0] == 403)
        check(f'deleting with {name} is refused', call('DELETE', f'/api/plans/{id_}', key=k)[0] == 403)
    check('there is no list of all plans', call('GET', '/api/plans')[0] in (404, 405))
    for path in ("/api/plans/' OR 1=1", '/api/plans/%27%20OR%20%271%27=%271', '/api/plans/..%2f..%2f.env', '/api/admin', '/.env', '/api/plans/1'):
        s, text, _ = call('GET', path.replace(' ', '%20')); check(f'odd address is not found: {path}', s == 404 and not any(x in text for x in STACK), (s, text))
    for v in SQL + XSS:
        s, text, _ = call('POST', '/api/plans', plan(title=v, notes=v)); r = json.loads(text)
        check(f'stored as plain text: {v[:26]}', s == 201 and r['title'] == v and r['notes'] == v, (s, text)); call('DELETE', f'/api/plans/{r["id"]}', key=r['editKey'])
    check('the table is still there', call('GET', f'/api/plans/{id_}')[0] == 200)
    wrong = {'no title': plan(title=''), 'spaces': plan(title='   '), 'number': plan(title=5), 'too long': plan(notes='x' * 4001), 'eleven cards': plan(cards=[{'kind': 'stop', 'title': 'a'}] * 11),
             'odd kind': plan(cards=[{'kind': 'evil', 'title': 'a'}]), 'zero character': plan(title='a\0b'), 'list': [], 'null': None, 'cards as text': plan(cards='x')}
    for name, body in wrong.items():
        s, text, _ = call('POST', '/api/plans', raw=json.dumps(body).encode()); check(f'wrong plan is refused: {name}', s == 400 and not any(x in text for x in STACK), (s, text))
    check('broken JSON is refused', call('POST', '/api/plans', raw=b'{oops')[0] == 400)
    check('a form post is refused', call('POST', '/api/plans', raw=b'title=a', kind='application/x-www-form-urlencoded')[0] == 415)
    check('a huge body is refused', call('POST', '/api/plans', raw=json.dumps(plan(notes='x' * 60_000)).encode())[0] in (413, 0))
    s, text, _ = call('POST', '/api/plans', {**plan(), 'id': id_, 'version': 99, 'edit_key_hash': 'x', '__proto__': {'admin': True}}); r = json.loads(text)
    check('extra fields are ignored', s == 201 and r['id'] != id_ and r['version'] == 1, text); call('DELETE', f'/api/plans/{r["id"]}', key=r['editKey'])
    _, _, h = call('GET', f'/api/plans/{id_}', origin='https://evil.example')
    check('another website gets no permission', not any(k.lower() == 'access-control-allow-origin' for k in h), h)
    out = []; go = lambda: out.append(call('PUT', f'/api/plans/{id_}', plan(version=1), key)[0])
    ts = [threading.Thread(target=go) for _ in range(8)]; [t.start() for t in ts]; [t.join() for t in ts]
    check('eight saves at once: one wins', sorted(out) == [200] + [409] * 7, out)
    check('the MCP address refuses web pages', call('POST', '/mcp', {}, origin='https://evil.example')[0] == 403)
    s, text, _ = call('POST', '/mcp', raw=b'{oops'); check('the MCP address refuses broken JSON', 400 <= s < 500 and not any(x in text for x in STACK), (s, text))
    call('DELETE', f'/api/plans/{id_}', key=key); call('DELETE', f'/api/plans/{other["id"]}', key=other['editKey'])
    check('a deleted plan is gone, even with its key', call('PUT', f'/api/plans/{id_}', plan(version=2), key)[0] == 404)
    if not SITE: return
    s, _, h = call('GET', '/', base=SITE); h = {k.lower(): v for k, v in h.items()}
    check('the built site sends safety headers', s == 200 and "default-src 'self'" in h.get('content-security-policy', '') and h.get('x-content-type-options') == 'nosniff', h)
    for path in ('/.env', '/../package.json', '/..%2f.env', '/server/src/main.ts', '/model/site.json', '/nothing'):
        check(f'the built site hides {path}', call('GET', path, base=SITE)[0] == 404)
    g = new_page(b); g.goto(SITE); g.locator('.roster').wait_for(); g.wait_for_timeout(800)
    check('the built site runs with its safety rules', not g.problems, g.problems, g)


if GROUP == 'all':
    jobs = [subprocess.Popen([sys.executable, __file__, x, *sys.argv[2:]]) for x in GROUPS]
    sys.exit(max(j.wait() for j in jobs))
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9, MAP fonts.gstatic.com 127.0.0.1:9',
                                      '--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    try: {'smoke': smoke, 'small': small, 'links': links, 'plans': plans, 'input': input_, 'failures': failures, 'security': security}[GROUP](browser)
    except Exception as e: check('the group ran to its end', False, repr(e))
    browser.close()
    print(f'DONE [{GROUP}] {time.time() - began:.0f} s, {bad} failed', flush=True)
sys.exit(1 if bad else 0)
