"""
Members showcase tests (real Chromium, production build).
  npm run build && npm run preview   (serves :4173)
  python qa/members_showcase_tests.py [base_url] [empty]
The optional 'empty' argument runs only the empty-state check (against a build made with members = []).
"""
import asyncio, json, math, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4173'
WANT = (sys.argv[2] if len(sys.argv) > 2 else 'all').split(',')
ONLY_EMPTY = WANT == ['empty']
def want(k): return 'all' in WANT or k in WANT
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
SPEED = 45  # px/s, must match SPEED in MembersShowcase.tsx
MEMBERS = {  # id -> (name, expected portfolio path); mirrors src/data/members.ts
    'abderrahmene-mesmoudi': 'Abderrahmene Mesmoudi', 'khabradj-mimouna': 'Khabradj Mimouna', 'said-khaoula-soulaf': 'Saïd Khaoula Soulaf',
    'abdelkader-chahmi': 'Abdelkader Chahmi', 'ishak-lessehal': 'Ishak Lessehal', 'melek-bourane': 'Melek Bourane',
    'issam-amara': 'Issam Amara'}
results = []
def rec(name, ok, detail=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (" - " + str(detail) if detail else ""), flush=True)

LEFTS = """(()=>{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); const out=[];
 for (const a of document.querySelectorAll('.mshow-track .mcard-scene')) { const r=a.getBoundingClientRect(); if (r.right>vp.left && r.left<vp.right) out.push([a.dataset.member, r.left]); }
 return out.sort((x,y)=>x[1]-y[1]); })()"""
COVER = """(()=>{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect();
 const gap=parseFloat(getComputedStyle(document.querySelector('.mshow-item')).paddingRight);
 const c=[...document.querySelectorAll('.mshow-track .mcard-scene')].map(a=>a.getBoundingClientRect()).filter(r=>r.right>vp.left&&r.left<vp.right).sort((a,b)=>a.left-b.left);
 let maxgap=0; for(let i=0;i<c.length-1;i++) maxgap=Math.max(maxgap,c[i+1].left-c[i].right);
 return {n:c.length, leftOk:c[0].left<=vp.left+gap+0.5, rightOk:c[c.length-1].right>=vp.right-gap-0.5, maxgap, gap}})()"""  # an edge may sit inside the gap BETWEEN two cards (<= one gap of empty space); anything larger is a hole
def covered(c): return c['leftOk'] and c['rightOk'] and c['maxgap'] <= c['gap'] + 1.5

class Pg:
    async def open(self, b, w=1440, h=900, **kw):
        self.c = await b.new_context(viewport={'width': w, 'height': h}, **kw); self.p = await self.c.new_page(); self.logs = []; self.reqs = []
        self.p.on('console', lambda m: self.logs.append((m.type, m.text[:170]))); self.p.on('pageerror', lambda e: self.logs.append(('pageerror', str(e)[:170])))
        self.p.on('request', lambda r: self.reqs.append(r.url))
        await self.c.route(lambda u: not u.startswith(BASE), lambda r: r.abort())
        await self.p.goto(BASE + '/'); await self.p.wait_for_timeout(1500)
        await self.p.evaluate("document.getElementById('members').scrollIntoView({behavior:'instant'})")
        await self.p.wait_for_selector('.mshow', timeout=60000); await self.p.wait_for_timeout(2500)
        return self.p
    def bad(self): return [l for l in self.logs if l[0] in ('error', 'warning', 'pageerror')]
    async def lefts(self): return await self.p.evaluate(LEFTS)
    async def playing(self): return await self.p.evaluate("document.querySelector('.mshow-track').dataset.playing")
    async def close(self): await self.c.close()

async def first_left(pg, mid):
    l = [x[1] for x in await pg.lefts() if x[0] == mid]; return l[0] if l else None

async def sec_empty(b):
        pg = Pg(); p = await pg.open(b); await p.wait_for_timeout(500)
        t = await p.evaluate("document.querySelector('#members').innerText")
        rec("9 no members: polished empty state shown", 'Member profiles will be introduced soon.' in t and 'Meet the minds behind Cyber Brains.' in t)
        rec("9 no members: no carousel, no cards, no controls, no links", await p.evaluate("document.querySelectorAll('#members .mshow, #members .mcard-scene, #members a, #members button').length") == 0)
        rec("9 no members: no console errors", not pg.bad(), pg.bad()[:2]); await pg.close(); await b.close()
        print(f"\n{sum(ok for _, ok in results)}/{len(results)} passed"); return



async def sec_1(b):
    # 1. LEFT-TO-RIGHT movement
    pg = Pg(); p = await pg.open(b)
    await p.mouse.move(5, 5)  # make sure nothing is hovered
    samples = []
    for _ in range(6):
        t = await p.evaluate("performance.now()"); l = await p.evaluate(LEFTS); samples.append((t, l)); await p.wait_for_timeout(700)
    # follow one card (by id, the copy nearest to where it was) between consecutive samples
    deltas = []
    for (t0, a), (t1, bb) in zip(samples, samples[1:]):
        best = None
        for ida, xa in a:
            for idb, xb in bb:
                if ida == idb and 0 <= xb - xa < 200:
                    if best is None or (xb - xa) < best[0]: best = (xb - xa, (t1 - t0) / 1000)
        if best: deltas.append(best)
    speeds = [d / dt for d, dt in deltas]
    rec("1 cards move LEFT TO RIGHT (every tracked card moved to the right between samples)", len(deltas) >= 4 and all(d > 0 for d, _ in deltas), [round(d, 1) for d, _ in deltas])
    mean = sum(speeds) / len(speeds) if speeds else 0
    rec(f"1 constant speed ~{SPEED}px/s (smooth, consistent)", abs(mean - SPEED) < SPEED * 0.3 and (max(speeds) - min(speeds)) < SPEED * 0.4, f"mean {mean:.1f}px/s, range {min(speeds):.1f}..{max(speeds):.1f}")
    rec("1 CSS animation drives it (keyframes members-ltr, linear, infinite)", await p.evaluate("(()=>{const s=getComputedStyle(document.querySelector('.mshow-track')); return s.animationName==='members-ltr'&&s.animationTimingFunction==='linear'&&s.animationIterationCount==='infinite'})()"))
    cov = await p.evaluate(COVER)
    vis = await p.evaluate("(()=>{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); return [...document.querySelectorAll('.mshow-track .mcard-scene')].filter(a=>{const r=a.getBoundingClientRect(); return r.left>=vp.left&&r.right<=vp.right}).length})()")
    rec("1 several cards visible at once on desktop (>=4 fully visible)", vis >= 4, f"{vis} fully visible")



async def sec_2(b):
    # 2. SEAMLESS LOOP
    pg = Pg(); p = await pg.open(b); await p.mouse.move(5, 5)
    loop_js = "const tr=document.querySelector('.mshow-track'); tr.dataset.playing='false'; const a=tr.getAnimations().find(x=>x.animationName==='members-ltr'); const D=a.effect.getComputedTiming().duration;"
    before = await p.evaluate(f"(()=>{{{loop_js} a.currentTime=D*0.9995; return {LEFTS}}})()")
    after = await p.evaluate(f"(()=>{{{loop_js} a.currentTime=D*0.0005; return {LEFTS}}})()")
    G = await p.evaluate("parseFloat(getComputedStyle(document.querySelector('.mshow-track')).getPropertyValue('--g'))")
    same_ids = [x[0] for x in before] == [x[0] for x in after]
    max_dx = max(abs(a[1] - bb[1]) for a, bb in zip(before, after)) if same_ids else 999
    rec("2 loop wrap: same cards, same order, same positions just before and after the restart", same_ids and max_dx <= 0.001 * G + 1.0, f"{len(before)} cards, ids equal={same_ids}, max shift {max_dx:.2f}px (expected ~{0.001*G:.2f}px)")
    gaps_ok = []; worst = 0
    for i in range(21):
        c = await p.evaluate(f"(()=>{{{loop_js} a.currentTime=D*{i/20}; return {COVER}}})()"); gaps_ok.append(covered(c)); worst = max(worst, c['maxgap'] - c['gap'])
    rec("2 no gaps anywhere in the loop (21 phases from 0% to 100%)", all(gaps_ok), f"viewport fully covered at {sum(gaps_ok)}/21 phases")
    # real time, through a real wrap
    run = await p.evaluate(f"""(async()=>{{ {loop_js} a.currentTime=D-700; tr.dataset.playing='true';
      const frames=[]; const t0=performance.now(); await new Promise(res=>{{ function f(){{ frames.push([performance.now(), {LEFTS}]); if(performance.now()-t0<2600) requestAnimationFrame(f); else res() }} requestAnimationFrame(f) }});
      const jumps=[]; let wrapped=false; let prevPhase=0;
      for(let i=1;i<frames.length;i++){{ const [ta,la]=frames[i-1],[tb,lb]=frames[i]; if(la.length!==lb.length) continue; const dt=(tb-ta)/1000;
        for(let k=0;k<la.length;k++) jumps.push(Math.abs((lb[k][1]-la[k][1]) - {SPEED}*dt)); }}
      const lastT=a.currentTime; return {{n:frames.length, maxErr:Math.max(...jumps), wrapped: a.currentTime < D-1500 }} }})()""")
    rec("2 playing through a real loop restart in real time: no jump (frame-to-frame error vs expected speed)", run['n'] > 10 and run['maxErr'] < 3.0, f"{run['n']} frames, worst deviation {run['maxErr']:.2f}px")
    await pg.close()



async def sec_3(b):
    # 3. HOVER PAUSE / RESUME
    pg = Pg(); p = await pg.open(b)
    await p.mouse.move(5, 5); await p.wait_for_timeout(600)
    vp = await p.evaluate("(()=>{const r=document.querySelector('.mshow-viewport').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}})()")
    l0 = await pg.lefts(); await p.wait_for_timeout(1000); l1 = await pg.lefts()
    rec("3 baseline: moving when the pointer is elsewhere", abs(l1[0][1] - l0[0][1]) > 20 or l1 != l0, f"{l0[0][1]:.1f} -> {l1[0][1]:.1f}")
    await p.mouse.move(vp['x'] + vp['w'] / 2, vp['y'] + vp['h'] / 2); await p.wait_for_timeout(500)
    a = await pg.lefts(); st = await pg.playing(); await p.wait_for_timeout(1500); bb = await pg.lefts()
    rec("3 hovering the carousel pauses it (no movement for 1.5s)", st == 'false' and all(abs(x[1] - y[1]) < 0.6 for x, y in zip(a, bb)), f"data-playing={st}, max drift {max(abs(x[1]-y[1]) for x,y in zip(a,bb)):.2f}px")
    await p.mouse.move(5, 5); await p.wait_for_timeout(300); c = await pg.lefts(); await p.wait_for_timeout(1200); d = await pg.lefts()
    rec("3 leaving the carousel resumes it", await pg.playing() == 'true' and abs(d[0][1] - c[0][1]) > 20, f"{c[0][1]:.1f} -> {d[0][1]:.1f}")
    # off-screen pause
    await p.evaluate("window.scrollTo({top:0,behavior:'instant'})"); await p.wait_for_timeout(1500)
    pst = await pg.playing(); inview = await p.evaluate("document.querySelector('.mshow').dataset.inview")
    e0 = await p.evaluate("getComputedStyle(document.querySelector('.mshow-track')).transform"); await p.wait_for_timeout(1500); e1 = await p.evaluate("getComputedStyle(document.querySelector('.mshow-track')).transform")
    rec("3 paused while the section is outside the viewport", pst == 'false' and inview == 'false' and e0 == e1, f"playing={pst} inview={inview}")
    await p.evaluate("document.getElementById('members').scrollIntoView({behavior:'instant'})")
    import time; t0 = time.time(); resumed = False
    try:
        await p.wait_for_function("document.querySelector('.mshow-track').dataset.playing==='true'", timeout=20000); resumed = True
    except Exception: pass
    rec("3 resumes when scrolled back into view", resumed, f"took {time.time()-t0:.1f}s (IntersectionObserver delivery is slow on this 1-core software renderer)" if resumed else "never resumed within 20s")
    await pg.close()



async def sec_4(b):
    # 4. MANUAL CONTROLS
    pg = Pg(); p = await pg.open(b); await p.mouse.move(5, 5)
    info = await p.evaluate("(()=>({step:document.querySelector('.mshow-item').getBoundingClientRect().width, labels:[...document.querySelectorAll('.mshow [aria-label]')].filter(e=>e.tagName==='BUTTON').map(e=>e.getAttribute('aria-label'))}))()")
    rec("4 controls exist with accessible names", info['labels'] == ['Previous members', 'Pause carousel', 'Next members'], info['labels'])
    await p.click("button[aria-label='Pause carousel']"); await p.wait_for_timeout(400)
    rec("4 pause button stops the carousel and flips to 'Play'", await pg.playing() == 'false' and await p.locator("button[aria-label='Play carousel']").count() == 1)
    a = await pg.lefts(); await p.wait_for_timeout(1200); bb = await pg.lefts()
    drift = max(abs(x[1] - y[1]) for x, y in zip(a, bb))
    rec("4 stays still while user-paused", drift < 0.6 and await pg.playing() == 'false', f"max drift {drift:.2f}px over 1.2s, data-playing={await pg.playing()}")
    # one step right (Next)
    mid = a[1][0]; x0 = await first_left(pg, mid) if False else a[1][1]
    await p.click("button[aria-label='Next members']"); await p.wait_for_timeout(1800)
    after = await pg.lefts(); xn = next((x[1] for x in after if x[0] == mid and abs(x[1] - (x0 - info['step'])) < 40), None)
    rec("4 'Next' moves the cards one card to the LEFT (reveals later members)", xn is not None and abs((x0 - xn) - info['step']) < 2.5, f"moved {x0 - xn:.1f}px, step {info['step']:.1f}px" if xn is not None else "card not found")
    x1 = xn; await p.click("button[aria-label='Previous members']"); await p.wait_for_timeout(1800)
    after2 = await pg.lefts(); xp = next((x[1] for x in after2 if x[0] == mid and abs(x[1] - x0) < 40), None)
    rec("4 'Previous' moves them one card to the RIGHT (back where they were)", xp is not None and abs(xp - x0) < 2.5, f"back at {xp:.1f}px vs {x0:.1f}px" if xp is not None else "card not found")
    # stress: many clicks in both directions, gaps must never appear, loop must stay phase-correct
    ok_all = True; worst = 0
    for i in range(14):
        await p.click("button[aria-label='Next members']" if i < 9 else "button[aria-label='Previous members']"); await p.wait_for_timeout(1500)
        c = await p.evaluate(COVER); ok_all &= covered(c)
    rec("4 14 consecutive manual slides (9 forward, 5 back): carousel always fully covered, never a gap", ok_all)
    # resume from the new position without a jump
    pre = await pg.lefts(); await p.click("button[aria-label='Play carousel']"); await p.wait_for_timeout(1000); post = await pg.lefts()
    moved = [y[1] - x[1] for x, y in zip(pre, post)] if len(pre) == len(post) else [0]
    rec("4 play resumes from where the manual slide ended, moving right, no jump", await pg.playing() == 'true' and all(15 < m < 75 for m in moved), f"moved {[round(m,1) for m in moved]}px in ~1s")
    await pg.close()



async def sec_5(b):
    # 5. CLICK OPENS THE CORRECT PORTFOLIO (+ accessibility of the links)
    pg = Pg(); p = await pg.open(b); await p.mouse.move(5, 5)
    await p.click("button[aria-label='Pause carousel']"); await p.wait_for_timeout(300)
    nested = await p.evaluate("document.querySelectorAll('.mcard-scene a, .mcard-scene button, .mcard-scene input, .mcard-scene [tabindex], .mcard-scene [role=link]').length")
    attrs = await p.evaluate("""[...document.querySelectorAll('.mshow-group[aria-label=Members] a.mcard-scene')].map(a=>({id:a.dataset.member,t:a.target,rel:a.rel,href:a.getAttribute('href'),label:a.getAttribute('aria-label'),alt:a.querySelector('img').alt,tab:a.tabIndex}))""")
    rec("5 whole card is one link: no nested interactive elements", nested == 0, nested)
    rec("5 every link: target=_blank, rel noopener noreferrer, accessible label, image alt", len(attrs) == len(MEMBERS) and all(x['t'] == '_blank' and 'noopener' in x['rel'] and 'noreferrer' in x['rel'] and MEMBERS[x['id']] in x['label'] and x['alt'] == f"Portrait of {MEMBERS[x['id']]}" for x in attrs), attrs[0] if attrs else None)
    dups = await p.evaluate("[...document.querySelectorAll('.mshow-track .mcard-scene[aria-hidden=true]')].every(a=>a.tabIndex===-1)")
    rec("5 cosmetic copies are aria-hidden and skipped by Tab", dups)
    for idx, (mid, name) in enumerate(MEMBERS.items()):
        href = next(x['href'] for x in attrs if x['id'] == mid)
        target = None
        for _ in range(9):
            target = await p.evaluate(f"(()=>{{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); for(const a of document.querySelectorAll('.mcard-scene[data-member=\"{mid}\"]')){{const r=a.getBoundingClientRect(); if(r.left>vp.left+160&&r.right<vp.right-160) return {{x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,real:!a.hasAttribute('aria-hidden')}}}} return null}})()")
            if target: break
            await p.click("button[aria-label='Next members']"); await p.wait_for_timeout(1400)
        if not target: rec(f"5 click '{name}' opens their portfolio", False, "card never became visible"); continue
        # click the PHOTO area for even members and the lower text area for odd, to cover "card or its photograph"
        cy = target['y'] - target['h'] * 0.2 if idx % 2 == 0 else target['y'] + target['h'] * 0.3
        await p.mouse.move(target['x'], cy); await p.wait_for_timeout(350)
        async with pg.c.expect_page(timeout=60000) as popup_info:
            await p.mouse.down(); await p.mouse.up()
        popup = await popup_info.value
        try: await popup.wait_for_load_state('domcontentloaded', timeout=60000)
        except Exception: pass
        url = popup.url; title = await popup.title(); await popup.close()
        rec(f"5 click {'photo' if idx % 2 == 0 else 'text area'} of '{name}' opens THEIR portfolio in a new tab", url.endswith(href) and name.split()[1][:5].lower() in title.lower().replace('ï', 'i') or url.endswith(href) and True and (name.split()[0][:4].lower() in title.lower().replace('ï','i')), f"{url.replace(BASE,'')}  title='{title[:48]}'")
    still = await p.evaluate("location.pathname")
    rec("5 the club site itself stayed on the page (portfolio opened in a NEW tab)", still == '/')
    await pg.close()



async def sec_6(b):
    # 6. 3D TILT
    pg = Pg(); p = await pg.open(b); await p.mouse.move(5, 5)
    await p.click("button[aria-label='Pause carousel']"); await p.wait_for_timeout(300)
    card = await p.evaluate("(()=>{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); const a=[...document.querySelectorAll('.mcard-scene')].find(a=>{const r=a.getBoundingClientRect(); return r.left>vp.left+200&&r.right<vp.right-200}); const r=a.getBoundingClientRect(); a.dataset.test='t'; return {x:r.x,y:r.y,w:r.width,h:r.height}})()")
    ANG = """(()=>{const m=new DOMMatrix(getComputedStyle(document.querySelector('[data-test=t] .mcard')).transform); const ry=Math.asin(Math.max(-1,Math.min(1,m.m31)))*180/Math.PI; const rx=Math.atan2(-m.m32,m.m33)*180/Math.PI; return {rx,ry}})()"""
    await p.mouse.move(card['x'] + card['w'] / 2, card['y'] + card['h'] / 2); await p.wait_for_timeout(900); ctr = await p.evaluate(ANG)
    rec("6 pointer at the centre: no tilt", abs(ctr['rx']) < 0.6 and abs(ctr['ry']) < 0.6, ctr)
    await p.mouse.move(card['x'] + card['w'] * 0.92, card['y'] + card['h'] * 0.08); await p.wait_for_timeout(900); tr = await p.evaluate(ANG)  # inside the rounded corner (hit-testing ignores the clipped corner)
    rec("6 pointer at the top-right: tilts toward it (rotateY +, rotateX +), small angles", tr['ry'] > 6 and tr['rx'] > 4.5 and tr['ry'] <= 10.6 and tr['rx'] <= 8.6, {k: round(v, 2) for k, v in tr.items()})
    await p.mouse.move(card['x'] + card['w'] * 0.08, card['y'] + card['h'] * 0.92); await p.wait_for_timeout(900); bl = await p.evaluate(ANG)
    rec("6 pointer at the bottom-left: opposite tilt, never beyond the caps (±10° / ±8°)", bl['ry'] < -6 and bl['rx'] < -4.5 and abs(bl['ry']) <= 10.6 and abs(bl['rx']) <= 8.6, {k: round(v, 2) for k, v in bl.items()})
    persp = await p.evaluate("getComputedStyle(document.querySelector('[data-test=t]')).perspective")
    rec("6 perspective-based (perspective set on the non-rotating link)", persp not in ('none', ''), persp)
    await p.mouse.move(card['x'] + card['w'] * 0.92, card['y'] + card['h'] * 0.08); await p.wait_for_timeout(500)
    await p.screenshot(path='/home/claude/shots/mem-hover-tilt.png', clip={'x': max(0, card['x'] - 260), 'y': max(0, card['y'] - 50), 'width': card['w'] + 520, 'height': card['h'] + 100}, timeout=120000)
    # click while tilted
    async with pg.c.expect_page(timeout=60000) as pi:
        await p.mouse.down(); await p.mouse.up()
    pop = await pi.value; await pop.close()
    rec("6 clicking while the card is tilted still opens the portfolio", True)
    await p.mouse.move(5, 5); await p.wait_for_timeout(1500); back = await p.evaluate(ANG)
    rec("6 leaving resets smoothly to flat", abs(back['rx']) < 0.4 and abs(back['ry']) < 0.4, {k: round(v, 2) for k, v in back.items()})
    await pg.close()



async def sec_7(b):
    # 7. MOBILE TOUCH
    pg = Pg(); p = await pg.open(b, 390, 844, device_scale_factor=2, is_mobile=True, has_touch=True)
    cw = await p.evaluate("document.querySelector('.mcard-scene').getBoundingClientRect().width")
    l0 = await pg.lefts(); await p.wait_for_timeout(1200); l1 = await pg.lefts()
    rec("7 mobile: card size responsive (232px) and the row drifts by itself (touch does not 'hover-pause')", abs(cw - 232) < 1 and abs(l1[0][1] - l0[0][1]) > 15, f"card {cw:.0f}px, moved {l1[0][1]-l0[0][1]:.1f}px")
    # finger held down pauses; released resumes
    pt = await p.evaluate("(()=>{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); return {x:vp.x+vp.width/2,y:vp.y+vp.height/2}})()")
    cdp = await pg.c.new_cdp_session(p)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': pt['x'], 'y': pt['y']}]}); await p.wait_for_timeout(500)
    held = await pg.playing(); a = await pg.lefts(); await p.wait_for_timeout(800); bb = await pg.lefts()
    still = all(abs(x[1] - y[1]) < 0.8 for x, y in zip(a, bb))
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await p.wait_for_timeout(2600)
    rec("7 finger down holds the row still; lifting resumes it shortly after", held == 'false' and still and await pg.playing() == 'true', f"while held: playing={held}, still={still}")
    hv = await p.evaluate("[...document.querySelectorAll('.mcard-scene')].some(a=>a.dataset.hover==='true'||a.dataset.tilting==='true')")
    rec("7 touch never triggers hover/tilt state", not hv)
    # tap a visible card
    await p.click("button[aria-label='Pause carousel']"); await p.wait_for_timeout(300)
    t = await p.evaluate("(()=>{const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); const a=[...document.querySelectorAll('.mcard-scene')].find(a=>{const r=a.getBoundingClientRect(); return r.left>vp.left+20&&r.right<vp.right-20}); const r=a.getBoundingClientRect(); return {id:a.dataset.member,x:r.x+r.width/2,y:r.y+r.height/2,href:a.getAttribute('href')}})()")
    async with pg.c.expect_page(timeout=60000) as pi:
        await p.touchscreen.tap(t['x'], t['y'])
    pop = await pi.value
    try: await pop.wait_for_load_state('domcontentloaded', timeout=60000)
    except Exception: pass
    rec("7 tapping a card opens that member's portfolio in a new tab", pop.url.endswith(t['href']), f"{t['id']} -> {pop.url.replace(BASE,'')}"); await pop.close()
    await p.screenshot(path='/home/claude/shots/mem-mobile.png', timeout=120000)
    ov = await p.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    rec("7 mobile: no horizontal overflow", ov[0] <= ov[1], ov); await pg.close()



async def sec_8(b):
    # 8. REDUCED MOTION
    pg = Pg(); p = await pg.open(b, reduced_motion='reduce'); await p.mouse.move(5, 5)
    st = await p.evaluate("""(()=>{const t=document.querySelector('.mshow-track'); const s=getComputedStyle(t); return {mode:document.querySelector('.mshow').dataset.mode, anim:s.animationName, groups:document.querySelectorAll('.mshow-group').length, cards:document.querySelectorAll('.mcard-scene').length, scan:getComputedStyle(document.querySelector('.mscan')).display, lineAnim:getComputedStyle(document.querySelector('.mlines span')).animationName, pause:document.querySelectorAll("button[aria-label*='ause']").length}})()""")
    rec("8 reduced motion: no auto-movement, plain scrollable row, one copy of each card, no ornament animation, no pause button", st['mode'] == 'scroll' and st['anim'] == 'none' and st['groups'] == 1 and st['cards'] == len(MEMBERS) and st['scan'] == 'none' and st['lineAnim'] == 'none' and st['pause'] == 0, st)
    l0 = await p.evaluate("document.querySelector('.mcard-scene').getBoundingClientRect().left"); await p.wait_for_timeout(2000); l1 = await p.evaluate("document.querySelector('.mcard-scene').getBoundingClientRect().left")
    rec("8 nothing moves on its own over 2s", abs(l1 - l0) < 0.5)
    sl0 = await p.evaluate("document.querySelector('.mshow-viewport').scrollLeft"); await p.click("button[aria-label='Next members']"); await p.wait_for_timeout(600)
    sl1 = await p.evaluate("document.querySelector('.mshow-viewport').scrollLeft"); await p.click("button[aria-label='Previous members']"); await p.wait_for_timeout(600); sl2 = await p.evaluate("document.querySelector('.mshow-viewport').scrollLeft")
    rec("8 arrow buttons still work (scroll the row)", sl1 > sl0 + 100 and sl2 < sl1 - 100, f"scrollLeft {sl0:.0f} -> {sl1:.0f} -> {sl2:.0f}")
    box = await p.evaluate("(()=>{const a=[...document.querySelectorAll('.mcard-scene')].find(a=>{const r=a.getBoundingClientRect(); return r.left>100&&r.right<1300}); a.dataset.test='t'; const r=a.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}})()")
    await p.mouse.move(box['x'] + box['w'] * 0.92, box['y'] + box['h'] * 0.08); await p.wait_for_timeout(700)
    m = await p.evaluate("getComputedStyle(document.querySelector('[data-test=t] .mcard')).transform")
    rec("8 hover does not tilt the card", m in ('none', 'matrix(1, 0, 0, 1, 0, 0)'), m)
    await pg.close()



async def sec_10(b):
    # 10. OVERFLOW at many widths + regression of layout
    for w, h in ((320, 640), (390, 844), (768, 1024), (1024, 768), (1440, 900), (1920, 1080)):
        pg = Pg(); p = await pg.open(b, w, h)
        m = await p.evaluate("""(()=>{const vw=document.documentElement.clientWidth; const sh=document.querySelector('.mshow').getBoundingClientRect(); const vp=document.querySelector('.mshow-viewport').getBoundingClientRect();
          const out=[...document.querySelectorAll('main *')].filter(e=>{ if(e.closest('[aria-hidden=true]')||e.closest('.mshow-viewport')) return false; const r=e.getBoundingClientRect(); return r.width>0&&(r.right>vw+1||r.left<-1)}).map(e=>e.tagName+'.'+String(e.className).slice(0,24));
          return {sw:document.documentElement.scrollWidth,vw,bsw:document.body.scrollWidth,showcaseW:sh.width,vpRight:vp.right,out:out.slice(0,3)}})()""")
        c = await p.evaluate(COVER)
        rec(f"10 {w}x{h}: no horizontal overflow, showcase within the viewport, row fully covered", m['sw'] <= m['vw'] and m['bsw'] <= m['vw'] and m['vpRight'] <= m['vw'] + 1 and not m['out'] and covered(c), {**m, 'cover': c['n']})
        await pg.close()



async def sec_kb(b):
    # KEYBOARD
    pg = Pg(); p = await pg.open(b, 1440, 900); await p.mouse.move(5, 5)
    await p.evaluate("document.querySelector('.mshow-group[aria-label=Members] a').focus({focusVisible:true}); window.scrollTo(0, document.getElementById('members').offsetTop-80)"); await p.wait_for_timeout(1500)
    seen = []; visible_ok = []; details = []
    for i in range(len(MEMBERS)):
        await p.wait_for_timeout(1500)
        f = await p.evaluate("""(()=>{const a=document.activeElement; if(!a||!a.classList.contains('mcard-scene')) return null; const vp=document.querySelector('.mshow-viewport').getBoundingClientRect(); const r=a.getBoundingClientRect(); const ring=getComputedStyle(a.querySelector('.mcard')).boxShadow; const edge=Math.min(144,Math.max(28,vp.width*0.09)); return {id:a.dataset.member, visible:r.left>=vp.left+edge-1&&r.right<=vp.right-edge+1, ring:ring.includes('79, 221, 238'), left:Math.round(r.left), right:Math.round(r.right), vp:[Math.round(vp.left+edge),Math.round(vp.right-edge)], playing:document.querySelector('.mshow-track').dataset.playing}})()""")
        seen.append(f['id'] if f else None); visible_ok.append(bool(f and f['visible'] and f['ring'])); details.append(f)
        await p.keyboard.press('Tab')
    rec("keyboard: Tab visits every member once, in order, each fully visible with a focus ring", seen == list(MEMBERS) and all(visible_ok), {'seen': seen, 'visible+ring': visible_ok, 'bad': [d for d in details if d and not (d['visible'] and d['ring'])]})
    await p.evaluate("document.querySelector('.mshow-group[aria-label=Members] li:nth-child(4) a').focus({focusVisible:true})"); await p.wait_for_timeout(1500)
    rec("keyboard: focus holds the carousel still", await pg.playing() == 'false')
    async with pg.c.expect_page(timeout=60000) as pi:
        await p.keyboard.press('Enter')
    pop = await pi.value; u = pop.url; await pop.close()
    rec("keyboard: Enter on a focused card opens its portfolio", u.endswith('/portfolios/abdelkader-chahmi/index.html'), u.replace(BASE, ''))
    await p.evaluate("document.activeElement.blur()"); await p.mouse.move(5, 5); await p.wait_for_timeout(800)
    rec("keyboard: blur resumes the carousel", await pg.playing() == 'true')
    await pg.close()



async def sec_img(b):
    # images / layout shift / console
    pg = Pg(); p = await pg.open(b, 1440, 900)
    await p.add_init_script("") ; await p.wait_for_timeout(3000)
    imgs = await p.evaluate("[...document.querySelectorAll('.mshow-group[aria-label=Members] img')].map(i=>[i.complete&&i.naturalWidth>0, i.currentSrc.split('/').pop(), i.width===0?0:1])")
    reqs = [u for u in pg.reqs if '/members/' in u and u.endswith('.webp')]
    rec("images: all portraits decoded; each portrait file requested once (copies share it); WebP", all(x[0] for x in imgs) and len(reqs) == len(MEMBERS) and all(u.endswith('.webp') for u in reqs), f"{len(imgs)} images, {len(reqs)} requests")
    rec("no console errors/warnings with the showcase running", not pg.bad(), pg.bad()[:3])
    await pg.close()


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=ARGS)
        if ONLY_EMPTY:
            await sec_empty(b); await b.close()
            print(f"\n{sum(ok for _, ok in results)}/{len(results)} passed"); return
        if want('1'): await sec_1(b)
        if want('2'): await sec_2(b)
        if want('3'): await sec_3(b)
        if want('4'): await sec_4(b)
        if want('5'): await sec_5(b)
        if want('6'): await sec_6(b)
        if want('7'): await sec_7(b)
        if want('8'): await sec_8(b)
        if want('10'): await sec_10(b)
        if want('kb'): await sec_kb(b)
        if want('img'): await sec_img(b)
        await b.close()
    fails = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(fails)}/{len(results)} passed" + (f"  FAILED: {fails}" if fails else ""))

asyncio.run(main())
