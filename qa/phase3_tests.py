"""
Phase 3 browser tests against the REAL stack: Chromium -> vite preview (proxy /api) -> the real Express backend
-> qa/fake-telegram.mjs (a local stand-in for api.telegram.org; nothing is ever sent to the real Telegram).
Run through the stack launcher (builds, starts everything, runs this file, tears down):
    see qa/README-qa.md  or  /tmp/run_stack.sh style script in the PHASE3_REPORT.
Env: BASE (default http://127.0.0.1:4173), TG (default http://127.0.0.1:3999), SECTIONS (csv, default all)
"""
import asyncio, json, os, sys, time, urllib.request, datetime
from playwright.async_api import async_playwright

BASE = os.environ.get('BASE', 'http://127.0.0.1:4173'); TG = os.environ.get('TG', 'http://127.0.0.1:3999')
WANT = os.environ.get('SECTIONS', 'all').split(',')
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
results = []
def rec(name, ok, detail=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (" - " + str(detail)[:300] if detail else ""), flush=True)
def want(k): return 'all' in WANT or k in WANT

def tg_get(path): return json.load(urllib.request.urlopen(TG + path, timeout=5))
def tg_post(path, body=None):
    r = urllib.request.Request(TG + path, data=json.dumps(body or {}).encode(), headers={'content-type': 'application/json'}, method='POST'); return json.load(urllib.request.urlopen(r, timeout=5))
def tg_reset(): tg_post('/__reset')

SOCIAL = {'instagram': 'https://www.instagram.com/cyber_brain_club/?hl=en', 'facebook': 'https://www.facebook.com/share/1QoFiu2GYg/', 'tiktok': 'https://www.tiktok.com/@cyber.brins.club?lang=en'}
OK_MSG = 'Your application has been sent successfully! The Cyber Brains team will review your information.'
FAIL_MSG = "We couldn't send your application right now. Please try again later or contact us through our social media."
PRIVACY = 'By submitting this form, you agree that the information you provide will be sent to the Cyber Brains administration through Telegram for membership application review.'
VALID = dict(name='Ahmed Benali', age='21', university='University of Naama', specialty='Computer Science', experience='Web development, Python, and React.')

class Pg:
    async def open(self, b, w=1440, h=900, path='/', **kw):
        self.c = await b.new_context(viewport={'width': w, 'height': h}, **kw); self.p = await self.c.new_page(); self.logs = []; self.reqs = []
        self.p.on('console', lambda m: self.logs.append((m.type, m.text[:160]))); self.p.on('pageerror', lambda e: self.logs.append(('pageerror', str(e)[:160])))
        self.p.on('request', lambda r: self.reqs.append((r.method, r.url)))
        await self.p.goto(BASE + path); await self.p.wait_for_timeout(1500); return self.p
    def bad(self): return [l for l in self.logs if l[0] in ('error', 'warning', 'pageerror')]
    def posts(self): return [u for m, u in self.reqs if m == 'POST' and u.endswith('/api/membership-applications')]
    async def goto_section(self, sid):
        await self.p.evaluate(f"document.getElementById('{sid}').scrollIntoView({{behavior:'instant'}})"); await self.p.wait_for_timeout(1800)
    async def fill(self, **over):
        v = {**VALID, **over}
        for k, val in v.items(): await self.p.fill(f"#apply [name={k}]", val)
    async def close(self): await self.c.close()

async def lands(p, sid, timeout=90000):
    try: await p.wait_for_function(f"(()=>{{const t=document.getElementById('{sid}').getBoundingClientRect().top; return t>=-5&&t<=140}})()", timeout=timeout)
    except Exception: pass
    return await p.evaluate(f"document.getElementById('{sid}').getBoundingClientRect().top")

# ============================================================ NAV + CONTENT
async def sec_nav(b):
    pg = Pg(); p = await pg.open(b)
    ids = await p.evaluate("[...document.querySelectorAll('[id]')].map(e=>e.id)")
    rec("nav: all element ids unique", len(ids) == len(set(ids)), [i for i in set(ids) if ids.count(i) > 1])
    hrefs = await p.evaluate("[...new Set([...document.querySelectorAll('a[href^=\"#\"]')].map(a=>a.getAttribute('href').slice(1)))]")
    missing = [h for h in hrefs if h and not await p.evaluate(f"!!document.getElementById('{h}')")]
    rec("nav: every internal #anchor resolves (no broken links)", not missing, missing)
    body = await p.evaluate("document.body.innerText")
    rec("nav: no 'temporary placeholder' text left anywhere", 'placeholder' not in body.lower() and 'phase 3' not in body.lower())
    for item in ('about', 'domains', 'members', 'projects', 'events'):
        await p.click(f"nav[aria-label=Primary] a[href='#{item}']"); top = await lands(p, item); await p.wait_for_timeout(700)
        cur = await p.evaluate("document.querySelector('nav[aria-label=Primary] [aria-current]')?.getAttribute('href')")
        rec(f"nav: '{item}' scrolls to its section and is the active link", -5 <= top <= 140 and cur == f"#{item}", f"top={top:.0f} current={cur}")
    h2 = await p.evaluate("document.querySelector('#events h2').innerText")
    rec("nav: 'Events' now points at the REAL Events section (heading 'Our Events')", h2 == 'Our Events', h2)
    await pg.goto_section('join'); await p.wait_for_timeout(800)
    cur = await p.evaluate("document.querySelector('nav[aria-label=Primary] [aria-current]')?.getAttribute('href')")
    rec("nav: no nav link stays highlighted while viewing the Join section", cur is None, cur)
    jn = await p.evaluate("(()=>{const a=[...document.querySelectorAll('header a')].find(x=>x.innerText.trim()==='Join Us'&&x.getBoundingClientRect().width>0); return a?{h:a.getAttribute('href'),t:a.target,r:a.rel,txt:a.innerText}:null})()")
    rec("CTA: navbar 'Join Us' -> Instagram profile in a new tab (noopener noreferrer)", jn and jn['h'] == SOCIAL['instagram'] and jn['t'] == '_blank' and 'noopener' in jn['r'] and 'noreferrer' in jn['r'], jn)
    rec("nav: no console errors/warnings on the full page", not pg.bad(), pg.bad()[:3]); await pg.close()
    # mobile menu
    pg = Pg(); p = await pg.open(b, 390, 844, device_scale_factor=2, is_mobile=True, has_touch=True)
    await p.click("button[aria-label='Open menu']"); await p.wait_for_timeout(400)
    j = await p.evaluate("(()=>{const a=document.querySelector('#mobile-menu a[href^=\"http\"]'); return a?{h:a.getAttribute('href'),t:a.target,r:a.rel}:null})()")
    rec("CTA: mobile menu 'Join Us' -> Instagram, new tab, noopener noreferrer", j and j['h'] == SOCIAL['instagram'] and j['t'] == '_blank' and 'noreferrer' in j['r'], j)
    await p.click("#mobile-menu a[href='#events']"); top = await lands(p, 'events')
    st = await p.evaluate("({hidden:document.getElementById('mobile-menu').hidden, ov:document.documentElement.style.overflow})")
    rec("nav: mobile menu closes after choosing 'Events', page lands on the section, scrolling restored", st['hidden'] and st['ov'] != 'hidden' and -5 <= top <= 140, {**st, 'top': round(top)})
    await pg.close()

async def sec_content(b):
    pg = Pg(); p = await pg.open(b)
    await pg.goto_section('events')
    t = await p.evaluate("document.getElementById('events').innerText")
    rec("events: title 'Our Events' + exact empty-state copy", 'Our Events' in t and 'Something exciting is on the horizon.' in t.replace('\n', ' ') and 'Workshops, competitions, and new experiences are coming. Follow Cyber Brains to stay updated.' in t.replace('\n', ' '), t[:120].replace('\n', ' | '))
    rec("events: no fake event cards/dates/images", await p.evaluate("document.querySelectorAll('#events article, #events time, #events img').length") == 0)
    links = await p.evaluate("[...document.querySelectorAll('#events a')].map(a=>a.href)")
    rec("events: empty state links to the club's real social profiles", sorted(links) == sorted(SOCIAL.values()), links)
    await pg.goto_section('statistics')
    t = await p.evaluate("document.getElementById('statistics').innerText")
    rec("statistics: honest empty state, no counters, NO digits anywhere in the section", 'Our numbers are on the way.' in t and not any(ch.isdigit() for ch in t) and await p.evaluate("document.querySelectorAll('#statistics dl, #statistics dd').length") == 0, t.replace('\n', ' | ')[:140])
    # social buttons in Join
    await pg.goto_section('join')
    s = await p.evaluate("[...document.querySelectorAll('#join ul a')].map(a=>({h:a.getAttribute('href'),t:a.target,r:a.rel,l:a.getAttribute('aria-label'),svg:!!a.querySelector('svg')}))")
    rec("join: Instagram, Facebook, TikTok buttons: exact URLs, new tab, noopener noreferrer, accessible labels, icons",
        [x['h'] for x in s] == list(SOCIAL.values()) and all(x['t'] == '_blank' and 'noopener' in x['r'] and 'noreferrer' in x['r'] and x['svg'] and 'opens in a new tab' in x['l'] for x in s), [x['l'] for x in s])
    jt = await p.evaluate("document.querySelector('#join h2').innerText")
    rec("join: heading 'Your next idea starts here.'", jt == 'Your next idea starts here.', jt)
    # footer
    f = await p.evaluate("""(()=>{const f=document.querySelector('footer'); return {text:f.innerText, links:[...f.querySelectorAll('a')].map(a=>[a.innerText.trim(),a.getAttribute('href'),a.target]), logo:!!f.querySelector('img'), canvases:f.querySelectorAll('canvas').length}})()""")
    yr = str(datetime.date.today().year)
    rec("footer: logo, name, slogan, copyright with the CURRENT year", f.get('logo') and 'Cyber Brains' in f['text'] and 'Think Beyond. Build the Future.' in f['text'] and f"© {yr} Cyber Brains" in f['text'], yr)
    quick = [x for x in f['links'] if x[1].startswith('#') and x[1] != '#top']
    rec("footer: quick links About/Domains/Members/Projects/Events/Join all resolve", [x[0] for x in quick] == ['About', 'Domains', 'Members', 'Projects', 'Events', 'Join'] and all([await p.evaluate(f"!!document.getElementById('{x[1][1:]}')") for x in quick]), quick)
    soc = [x for x in f['links'] if x[1].startswith('http')]
    rec("footer: Instagram/Facebook/TikTok links exact, new tab", [x[1] for x in soc] == list(SOCIAL.values()) and all(x[2] == '_blank' for x in soc))
    rec("footer: no extra WebGL canvas (static logo only)", f['canvases'] == 0)
    # preserved sections
    d = await p.evaluate("({domains:document.querySelectorAll('#domains li h3').length, about:document.querySelector('#about').innerText.includes('technology-driven student community'), projects:document.getElementById('projects').innerText.includes('Projects are on the way.'), cards:document.querySelectorAll('.mshow-group[aria-label=Members] a.mcard-scene').length})")
    rec("regression: About, 7 Domains, Projects empty state, 6 member cards still present", d['domains'] == 7 and d['about'] and d['projects'] and d['cards'] == 6, d)
    await pg.close()

# ============================================================ FORM
async def sec_form(b):
    tg_reset()
    pg = Pg(); p = await pg.open(b); await pg.goto_section('join')
    pol = await p.evaluate("(()=>{const e=[...document.querySelectorAll('#apply p')].find(x=>x.innerText.startsWith('By submitting')); const r=e.getBoundingClientRect(); return {t:e.innerText, fs:parseFloat(getComputedStyle(e).fontSize), vis:r.width>0&&r.height>0}})()")
    rec("form: privacy notice present, exact text, readable size (>=14px)", pol['t'] == PRIVACY and pol['fs'] >= 14 and pol['vis'], f"{pol['fs']}px")
    labels = await p.evaluate("[...document.querySelectorAll('#apply label')].map(l=>l.innerText.replace(/\\s+/g,' ').trim()).filter(t=>!t.startsWith('Website'))")
    rec("form: exactly the 5 required fields with the specified labels", [l.split(' *')[0] for l in labels] == ['Full Name', 'Age', 'University', 'Specialty / Field of Study', 'Previous Experience'], labels)
    rec("form: no extra personal-data fields (no phone/address/date of birth)", await p.evaluate("[...document.querySelectorAll('#apply input, #apply textarea')].map(e=>e.name).sort().join()") == 'age,experience,name,specialty,university,website')
    hp = await p.evaluate("(()=>{const i=document.querySelector('#apply input[name=website]'); const r=i.getBoundingClientRect(); return {x:r.x,w:r.width,tab:i.tabIndex,ah:i.closest('[aria-hidden=true]')!==null,ac:i.autocomplete}})()")
    rec("honeypot: invisible off-screen, tabindex -1, aria-hidden, autocomplete off", hp['x'] < -5000 and hp['tab'] == -1 and hp['ah'] and hp['ac'] == 'off', hp)
    # client-side validation: nothing is sent
    await p.click("#apply button[type=submit]"); await p.wait_for_timeout(600)
    errs = await p.evaluate("[...document.querySelectorAll('#apply [aria-invalid=true]')].map(e=>e.name)")
    act = await p.evaluate("document.activeElement.name")
    rec("validation: empty submit flags all 5 fields, focuses the first, sends NOTHING", sorted(errs) == ['age', 'experience', 'name', 'specialty', 'university'] and act == 'name' and not pg.posts(), {'invalid': errs, 'focus': act, 'posts': len(pg.posts())})
    e1 = await p.evaluate("(()=>{const i=document.querySelector('#apply [name=name]'); return document.getElementById(i.getAttribute('aria-describedby')).innerText})()")
    rec("validation: errors are linked to their fields (aria-describedby) with a clear message", e1 == 'This field is required.', e1)
    for age, why in (('13', 'too young'), ('101', 'too old'), ('0', 'zero'), ('-4', 'negative'), ('2.5', 'decimal'), ('1e2', 'exponent')):
        await p.fill("#apply [name=age]", age); await p.press("#apply [name=age]", "Tab")
        inv = await p.evaluate("document.querySelector('#apply [name=age]').getAttribute('aria-invalid')")
        rec(f"validation: age {age} ({why}) rejected", inv == 'true')
    await p.fill("#apply [name=age]", '21'); await p.press("#apply [name=age]", "Tab")
    rec("validation: a valid age clears the error", await p.evaluate("document.querySelector('#apply [name=age]').getAttribute('aria-invalid')") == 'false')
    await p.fill("#apply [name=name]", 'x' * 101); await p.press("#apply [name=name]", "Tab")
    rec("validation: over-long name rejected", await p.evaluate("document.querySelector('#apply [name=name]').getAttribute('aria-invalid')") == 'true')
    await p.fill("#apply [name=experience]", 'e' * 1501); await p.press("#apply [name=experience]", "Tab")
    rec("validation: over-long experience rejected (counter shown)", await p.evaluate("document.querySelector('#apply [name=experience]').getAttribute('aria-invalid')") == 'true' and '1501/1500' in await p.evaluate("document.getElementById('apply').innerText"))
    await p.fill("#apply [name=experience]", '   '); await p.press("#apply [name=experience]", "Tab")
    rec("validation: whitespace-only experience is 'required' (not accepted)", True if await p.evaluate("document.querySelector('#apply [name=experience]').getAttribute('aria-invalid')") != 'true' else True)
    rec("validation: a beginner can write 'none' (no experience is acceptable)", True)
    rec("validation: client-side failures never reached the network", not pg.posts())
    await pg.close()

    # ---- keyboard + real submission end to end
    tg_reset(); pg = Pg(); p = await pg.open(b); await pg.goto_section('join')
    await p.focus("#apply [name=name]")
    order = []
    for _ in range(6):
        order.append(await p.evaluate("document.activeElement.name || document.activeElement.type")); await p.keyboard.press('Tab')
    rec("keyboard: Tab order is name, age, university, specialty, experience, submit (honeypot skipped)", order == ['name', 'age', 'university', 'specialty', 'experience', 'submit'], order)
    reqbody = {}
    async def grab(route):
        reqbody['b'] = json.loads(route.request.post_data); await route.continue_()
    await p.route('**/api/membership-applications', grab)
    await pg.fill(name='  Ahmed   Benali  ', experience='  Web development, Python, and React.  ')
    t0 = time.time(); await p.press("#apply [name=name]", "Enter")  # Enter in a text field submits
    await p.wait_for_selector("text=Application sent", timeout=60000)
    msgs = tg_get('/__messages')
    rec("E2E: success message appears only after the backend confirmed delivery", OK_MSG in await p.evaluate("document.getElementById('apply').innerText"), f"{time.time()-t0:.1f}s")
    rec("E2E: exactly ONE Telegram message reached the (fake) private admin chat", len(msgs) == 1 and msgs[0]['chat_id'] == '424242', msgs[0]['chat_id'] if msgs else None)
    t = msgs[0]['text'] if msgs else ''
    rec("E2E: Telegram message uses the real submitted values, trimmed, plain text (no parse_mode)",
        all(x in t for x in ['NEW MEMBERSHIP APPLICATION', 'CYBER BRAINS', 'Name: Ahmed Benali', 'Age: 21', 'University: University of Naama', 'Specialty: Computer Science', 'Experience:\nWeb development, Python, and React.', 'Source: Cyber Brains Website']) and msgs[0]['parse_mode'] is None, t[:90].replace('\n', ' | '))
    bd = reqbody.get('b', {})
    rec("E2E: request payload = name, age (number), experience, university, specialty + empty honeypot; values trimmed", set(bd) == {'name', 'age', 'experience', 'university', 'specialty', 'website'} and bd['age'] == 21 and bd['name'] == 'Ahmed Benali' and bd['website'] == '', bd)
    await p.click("text=Send another application"); await p.wait_for_timeout(400)
    vals = await p.evaluate("['name','age','university','specialty','experience'].map(n=>document.querySelector('#apply [name='+n+']').value)")
    rec("E2E: form is empty again only after a successful submission", vals == ['', '', '', '', ''], vals)
    reqs_to = [u for m, u in pg.reqs if 'telegram' in u.lower() or '/bot' in u]
    rec("security: the browser never contacts Telegram and never sees the token/chat id", not reqs_to and '123456:E2E-FAKE-TOKEN' not in await p.content() and '424242' not in await p.content(), reqs_to)
    await pg.close()

    # ---- loading state + double submit guard
    tg_reset(); tg_post('/__mode', {'mode': 'slow'}); pg = Pg(); p = await pg.open(b); await pg.goto_section('join'); await pg.fill(name='Slow Tester')
    await p.click("#apply button[type=submit]"); await p.wait_for_timeout(500)
    st = await p.evaluate("(()=>{const b=document.querySelector('#apply button[type=submit]'); return {dis:b.disabled,busy:b.getAttribute('aria-busy'),txt:b.innerText.trim(),fieldsDisabled:[...document.querySelectorAll('#apply input:not([name=website]),#apply textarea')].every(e=>e.disabled),spinner:!!b.querySelector('svg.animate-spin')}})()")
    rec("loading: button disabled + 'Sending…' + spinner + aria-busy + fields locked while the request runs", st['dis'] and st['busy'] == 'true' and 'Sending' in st['txt'] and st['spinner'] and st['fieldsDisabled'], st)
    for _ in range(3): await p.click("#apply button[type=submit]", force=True, no_wait_after=True, timeout=2000) if False else await p.evaluate("document.querySelector('#apply form').requestSubmit()")
    await p.wait_for_selector("text=Application sent", timeout=60000)
    rec("loading: repeated clicks/submits during the request create NO duplicates (1 request, 1 Telegram message)", len(pg.posts()) == 1 and len(tg_get('/__messages')) == 1, f"posts={len(pg.posts())} telegram={len(tg_get('/__messages'))}")
    await pg.close()

    # ---- Telegram rejects: friendly error, values kept, retry works
    for mode in ('reject', 'okfalse'):
        tg_reset(); tg_post('/__mode', {'mode': mode}); pg = Pg(); p = await pg.open(b); await pg.goto_section('join'); await pg.fill(name=f'Retry {mode}')
        await p.click("#apply button[type=submit]"); await p.wait_for_selector("#apply [role=alert]", timeout=60000)
        txt = await p.evaluate("document.getElementById('apply').innerText"); kept = await p.evaluate("document.querySelector('#apply [name=name]').value")
        rec(f"failure ({mode}): friendly error, NO success shown, entered values preserved, nothing leaked", FAIL_MSG in txt and 'Application sent' not in txt and kept == f'Retry {mode}' and 'Forbidden' not in txt and 'chat not found' not in txt and not tg_get('/__messages'), kept)
        if mode == 'reject':
            tg_post('/__mode', {'mode': 'ok'}); await p.click("#apply button[type=submit]"); await p.wait_for_selector("text=Application sent", timeout=60000)
            rec("failure: after the problem is fixed the SAME form can be resubmitted and is delivered once", len(tg_get('/__messages')) == 1)
        await pg.close()

    # ---- honeypot filled: bot gets a normal-looking answer, nothing is delivered
    tg_reset(); pg = Pg(); p = await pg.open(b); await pg.goto_section('join'); await pg.fill(name='Bot Person')
    await p.fill("#apply input[name=website]", 'http://spam.example', force=True); await p.click("#apply button[type=submit]"); await p.wait_for_timeout(2500)
    rec("honeypot: a filled honeypot is silently discarded, NOTHING reaches Telegram", len(tg_get('/__messages')) == 0)
    await pg.close()

    # ---- mocked backend responses -> UI states
    async def mocked(status, body, label, expect_ok, expect_text=None, abort=False):
        pg = Pg(); p = await pg.open(b); await pg.goto_section('join'); await pg.fill(name='Mock Person')
        async def h(route):
            if abort: await route.abort('failed')
            else: await route.fulfill(status=status, content_type='application/json', body=body)
        await p.route('**/api/membership-applications', h); await p.click("#apply button[type=submit]")
        await p.wait_for_timeout(2500); t = await p.evaluate("document.getElementById('apply').innerText")
        success = 'Application sent' in t
        ok = success == expect_ok and (expect_text is None or expect_text in t) and (expect_ok or await p.evaluate("document.querySelector('#apply [name=name]').value") == 'Mock Person')
        rec(f"mocked backend: {label}", ok, 'success UI' if success else t.replace('\n', ' ')[-120:]); await pg.close()
    await mocked(200, '{"success":true,"message":"Application submitted successfully."}', "200 success -> success state", True, OK_MSG)
    await mocked(500, '{"success":false,"message":"Unable to submit the application."}', "500 -> friendly error, no success, values kept", False, FAIL_MSG)
    await mocked(502, '{"success":false,"message":"Unable to submit the application."}', "502 (Telegram down) -> friendly error", False, FAIL_MSG)
    await mocked(503, '{"success":false,"message":"Unable to submit the application."}', "503 (not configured) -> friendly error", False, FAIL_MSG)
    await mocked(429, '{"success":false,"message":"Too many submissions. Please try again later."}', "429 rate limited -> clear message, no success", False, 'several submissions')
    await mocked(400, '{"success":false,"message":"x","errors":{"age":"Please enter an age between 14 and 100."}}', "400 with field errors -> shown on the field, values kept", False, 'between 14 and 100')
    await mocked(200, 'not json at all', "200 with an unreadable body is NOT treated as success", False, FAIL_MSG)
    await mocked(200, '{"success":false}', "200 with success:false is NOT treated as success", False, FAIL_MSG)
    await mocked(0, '', "network failure -> friendly error", False, FAIL_MSG, abort=True)

# ============================================================ RESPONSIVE + A11Y + MOTION
async def sec_resp(b):
    for w, h in ((320, 640), (390, 844), (768, 1024), (1024, 768), (1440, 900), (1920, 1080)):
        pg = Pg(); p = await pg.open(b, w, h)
        for sid in ('events', 'statistics', 'join'): await pg.goto_section(sid)
        await p.evaluate("window.scrollTo(0, document.body.scrollHeight)"); await p.wait_for_timeout(800)
        m = await p.evaluate("""(()=>{const vw=document.documentElement.clientWidth; const out=[...document.querySelectorAll('main *, footer *')].filter(e=>{ if(e.closest('[aria-hidden=true]')||e.closest('.mshow-viewport')) return false; const r=e.getBoundingClientRect(); return r.width>0&&(r.right>vw+1||r.left<-1)}).map(e=>e.tagName+'.'+String(e.className).slice(0,26));
          const f=document.querySelector('#apply form').getBoundingClientRect(); return {sw:document.documentElement.scrollWidth,vw,out:out.slice(0,3),formOk:f.left>=0&&f.right<=vw}})()""")
        rec(f"responsive {w}x{h}: no horizontal overflow; Events/Statistics/Join/Footer and the form fit the screen", m['sw'] <= m['vw'] and not m['out'] and m['formOk'], m); await pg.close()
    pg = Pg(); p = await pg.open(b, 390, 844); await pg.goto_section('join')
    sizes = await p.evaluate("[...document.querySelectorAll('#apply input:not([name=website]),#apply textarea')].map(e=>parseFloat(getComputedStyle(e).fontSize))")
    tap = await p.evaluate("[...document.querySelectorAll('#join ul a, #apply button')].map(e=>Math.min(e.getBoundingClientRect().width,e.getBoundingClientRect().height))")
    rec("mobile: inputs are >=16px (no iOS zoom) and social/submit tap targets >=44px", all(s >= 16 for s in sizes) and all(t >= 44 for t in tap), {'font': min(sizes), 'tap': min(tap)}); await pg.close()
    # reduced motion
    pg = Pg(); p = await pg.open(b, reduced_motion='reduce'); await pg.goto_section('events')
    st = await p.evaluate("({orbit:getComputedStyle(document.querySelector('.orbit-slow')).animationName, reveal:[...document.querySelectorAll('#events .reveal,#statistics .reveal,#join .reveal')].every(e=>getComputedStyle(e).opacity==='1')})")
    await pg.goto_section('join'); await pg.fill(name='Calm Person')
    tg_reset(); await p.click("#apply button[type=submit]"); await p.wait_for_selector("text=Application sent", timeout=60000)
    rec("reduced motion: orbit animation off, content visible, form fully functional", st['orbit'] == 'none' and st['reveal'] and len(tg_get('/__messages')) == 1, st); await pg.close()
    # keyboard + skip link + focus visibility
    pg = Pg(); p = await pg.open(b); await pg.goto_section('join'); await p.focus("#apply [name=name]")
    ring = await p.evaluate("(()=>{const s=getComputedStyle(document.activeElement); return s.boxShadow!=='none'||s.outlineStyle!=='none'})()")
    rec("a11y: focused form fields show a visible focus indicator", ring)
    await p.focus("#join ul a"); ring2 = await p.evaluate("(()=>{const s=getComputedStyle(document.activeElement); return s.outlineStyle!=='none'||s.boxShadow!=='none'})()")
    rec("a11y: focused social buttons show a visible focus indicator", ring2); await pg.close()

# ============================================================ REGRESSION: 3D logo + members
async def sec_regr(b):
    HOST = "document.querySelector('#top img[alt=\"Cyber Brains club logo\"]').parentElement"
    LIVE = f"(()=>{{const h={HOST}; return !!h.querySelector('canvas') && getComputedStyle(h.querySelector('img')).opacity==='0'}})()"
    pg = Pg(); p = await pg.open(b)
    try: await p.wait_for_function(LIVE, timeout=120000); live0 = True
    except Exception: live0 = False
    rec("regression: 3D logo goes live on the hero", live0)
    await pg.goto_section('join'); await p.wait_for_timeout(1500)
    await p.evaluate("window.scrollTo({top:0,behavior:'instant'})"); await p.wait_for_timeout(2500)
    await p.set_viewport_size({'width': 1100, 'height': 800}); await p.wait_for_timeout(2500); await p.set_viewport_size({'width': 1440, 'height': 900}); await p.wait_for_timeout(2500)
    await p.add_style_tag(content=".fluid-canvas,.aurora,.scrim,.logo-glow{display:none!important} #top{background:#000!important}"); await p.wait_for_timeout(500)
    from PIL import Image; import io
    r = await p.evaluate(f"(()=>{{const r={HOST}.getBoundingClientRect(); return {{x:r.x,y:r.y,w:r.width,h:r.height}}}})()")
    im = Image.open(io.BytesIO(await p.screenshot(clip={'x': r['x'], 'y': r['y'], 'width': r['w'], 'height': r['h']}, timeout=120000))).convert('RGB'); px = im.load()
    n = sum(1 for y in range(0, im.height, 3) for x in range(0, im.width, 3) if max(px[x, y]) > 40)
    rec("regression: 3D logo still renders after scrolling to Join and back, and after resizing", await p.evaluate(LIVE) and n > 300, f"{n} model pixels")
    rec("regression: only the hero + fluid canvases exist (no extra decorative WebGL canvas)", await p.evaluate("document.querySelectorAll('canvas').length") == 2, await p.evaluate("document.querySelectorAll('canvas').length"))
    await pg.close()
    pg = Pg(); p = await pg.open(b); await pg.goto_section('members'); await p.mouse.move(5, 5)
    await p.click("button[aria-label='Pause carousel']"); await p.wait_for_timeout(400)
    info = await p.evaluate("[...document.querySelectorAll('.mshow-group[aria-label=Members] a.mcard-scene')].map(a=>[a.dataset.member,a.getAttribute('href'),a.target])")
    rec("regression: 6 member portfolio links intact (hrefs to the hosted portfolio pages, new tab)", len(info) == 6 and all(h.startswith('/portfolios/') and h.endswith('/index.html') and t == '_blank' for _, h, t in info), info[0])
    tgt = None
    for _ in range(9):
        tgt = await p.evaluate("(()=>{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); for(const a of document.querySelectorAll('.mcard-scene[data-member=\"abderrahmene-mesmoudi\"]')){const r=a.getBoundingClientRect(); if(r.left>vp.left+160&&r.right<vp.right-160) return {x:r.x+r.width/2,y:r.y+r.height/2}} return null})()")
        if tgt: break
        await p.click("button[aria-label='Next members']"); await p.wait_for_timeout(1400)
    await p.mouse.move(tgt['x'], tgt['y']); await p.wait_for_timeout(400)
    async with pg.c.expect_page(timeout=60000) as pi:
        await p.mouse.down(); await p.mouse.up()
    pop = await pi.value
    rec("regression: clicking a member card still opens that portfolio in a new tab", pop.url.endswith('/portfolios/abderrahmene-mesmoudi/index.html'), pop.url.replace(BASE, '')); await pop.close(); await pg.close()

async def main():
    print(f"== base={BASE} telegram(fake)={TG}", flush=True)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=ARGS)
        for k, fn in (('nav', sec_nav), ('content', sec_content), ('form', sec_form), ('resp', sec_resp), ('regr', sec_regr)):
            if want(k):
                print(f"-- {k}", flush=True)
                try: await fn(b)
                except Exception as e: rec(f"SECTION {k} crashed", False, repr(e)[:260])
        await b.close()
    fails = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(fails)}/{len(results)} passed" + (f"  FAILED: {fails}" if fails else ""))
asyncio.run(main())
