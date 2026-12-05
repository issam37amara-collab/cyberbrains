"""
Populated Events + Statistics states. Runs against a bundle built with TEMPORARY fixture data (see PHASE3_REPORT):
the real data files stay empty. Serve that bundle on :4174 (vite preview --outDir /tmp/dist-fx --port 4174).
"""
import asyncio, os
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://127.0.0.1:4174')
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
results = []
def rec(n, ok, d=""): results.append((n, ok)); print(("PASS " if ok else "FAIL ") + n + (" - " + str(d)[:260] if d else ""), flush=True)

async def open_page(b, w=1440, h=900, **kw):
    c = await b.new_context(viewport={'width': w, 'height': h}, **kw); p = await c.new_page(); logs = []
    p.on('console', lambda m: logs.append((m.type, m.text[:150]))); p.on('pageerror', lambda e: logs.append(('pageerror', str(e)[:150])))
    await p.goto(BASE + '/'); await p.wait_for_timeout(1500); return c, p, logs

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=ARGS)
        c, p, logs = await open_page(b)
        init = await p.evaluate("[...document.querySelectorAll('#statistics dd [aria-hidden=true]')].map(e=>e.textContent)")   # before it has ever been on screen
        await p.evaluate("document.getElementById('events').scrollIntoView({behavior:'instant'})"); await p.wait_for_timeout(2200)
        ev = await p.evaluate("""(()=>{const s=document.getElementById('events'); return {empty:s.innerText.includes('on the horizon'), cards:[...s.querySelectorAll('article')].map(a=>({title:a.querySelector('h3').innerText, badge:a.querySelector('span').innerText, date:a.querySelector('time')?.innerText, dt:a.querySelector('time')?.getAttribute('datetime'), loc:a.querySelectorAll('dl dd')[1]?.innerText, img:!!a.querySelector('img'), reg:[...a.querySelectorAll('a')].map(x=>[x.innerText.trim(),x.href,x.target,x.rel])})), headings:[...s.querySelectorAll('h3')].map(h=>h.innerText).filter(t=>t==='Upcoming'||t==='Past events')}})()""")
        rec("events: real events replace the empty state automatically (3 cards, no 'horizon' panel)", not ev['empty'] and len(ev['cards']) == 3, [c['title'] for c in ev['cards']])
        rec("events: grouped 'Upcoming' then 'Past events'; upcoming soonest first, past after", ev['headings'] == ['Upcoming', 'Past events'] and [c['title'] for c in ev['cards']] == ['Fixture Sooner Event', 'Fixture Later Event', 'Fixture Past Workshop'], [c['title'] for c in ev['cards']])
        e1, e2, e3 = ev['cards']
        rec("events: dates are formatted ('5 December 2026') and carry a machine-readable datetime, with no timezone shift", e1['date'] == '5 December 2026' and e1['dt'] == '2026-12-05' and e3['date'] == '10 March 2026', (e1['date'], e3['date']))
        rec("events: badges 'Upcoming' / 'Past event'; locations shown", e1['badge'] == 'Upcoming' and e3['badge'] == 'Past event' and e1['loc'] == 'Fixture Room B12', (e1['badge'], e3['badge'], e1['loc']))
        rec("events: Register link only on upcoming events that have a URL (new tab, noopener noreferrer); never on past; none without URL",
            e1['reg'] == [['Register', 'https://example.com/register', '_blank', 'noopener noreferrer']] and e2['reg'] == [] and e3['reg'] == [], (e1['reg'], e2['reg'], e3['reg']))
        rec("events: image shown only when provided", e1['img'] and not e2['img'] and e3['img'])
        loaded = await p.evaluate("[...document.querySelectorAll('#events img')].every(i=>i.complete&&i.naturalWidth>0)")
        rec("events: event images load", loaded)
        await p.screenshot(path='/home/claude/shots/p3-events-populated.png', timeout=120000)
        # statistics
        rec("statistics: counters start at 0 before being scrolled into view", init == ['0', '0+', '0'], init)
        await p.evaluate("document.getElementById('statistics').scrollIntoView({behavior:'instant'})"); await p.wait_for_timeout(300)
        mid = await p.evaluate("[...document.querySelectorAll('#statistics dd [aria-hidden=true]')].map(e=>e.textContent)")
        await p.wait_for_timeout(3000)
        st = await p.evaluate("""(()=>{const s=document.getElementById('statistics'); return {empty:s.innerText.includes('on the way'), items:[...s.querySelectorAll('dl > div')].map(d=>({label:d.querySelector('dt').innerText, visual:d.querySelector('dd [aria-hidden=true]').textContent, sr:d.querySelector('dd .sr-only').textContent}))}})()""")
        rec("statistics: only verified values are shown (null 'Events' is hidden); empty state gone", not st['empty'] and [i['label'] for i in st['items']] == ['Members', 'Projects', 'Workshops'], [i['label'] for i in st['items']])
        rec("statistics: counters animate when the section enters the viewport and settle on the exact values (42, 12+, 7)", [i['visual'] for i in st['items']] == ['42', '12+', '7'], f"start {init} -> just after entering {mid} -> end {[i['visual'] for i in st['items']]}")
        rec("statistics: screen readers get the final value (not intermediate numbers): sr-only text + aria-hidden animation", [i['sr'] for i in st['items']] == ['42', '12+', '7'])
        await p.screenshot(path='/home/claude/shots/p3-stats-populated.png', timeout=120000)
        rec("populated states: no console errors/warnings", not [l for l in logs if l[0] in ('error', 'warning', 'pageerror')], logs[:3]); await c.close()
        # reduced motion: final numbers immediately, nothing animates
        c, p, logs = await open_page(b, reduced_motion='reduce')
        vis = await p.evaluate("[...document.querySelectorAll('#statistics dd [aria-hidden=true]')].map(e=>e.textContent)")
        rec("statistics + reduced motion: final values are shown at once, no counting", vis == ['42', '12+', '7'], vis); await c.close()
        # mobile
        c, p, logs = await open_page(b, 390, 844, device_scale_factor=2, is_mobile=True, has_touch=True)
        for sid in ('events', 'statistics'): await p.evaluate(f"document.getElementById('{sid}').scrollIntoView({{behavior:'instant'}})"); await p.wait_for_timeout(1800)
        ov = await p.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        rec("populated states on mobile: no horizontal overflow", ov[0] <= ov[1], ov)
        await p.evaluate("document.getElementById('events').scrollIntoView({behavior:'instant'})"); await p.wait_for_timeout(1500)
        await p.screenshot(path='/home/claude/shots/p3-events-populated-mobile.png', timeout=120000); await c.close()
        await b.close()
    f = [n for n, ok in results if not ok]; print(f"\n{len(results) - len(f)}/{len(results)} passed" + (f"  FAILED: {f}" if f else ""))
asyncio.run(main())
