import asyncio, json, sys
from playwright.async_api import async_playwright

URL="http://localhost:4173/"
results=[]
def rec(name, ok, detail=""):
    results.append((name, ok, detail)); print(("PASS " if ok else "FAIL ")+name+(" — "+str(detail) if detail else ""), flush=True)

COUNT_DRAWS = """
(() => {
  window.__draws = 0;
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const o = C.prototype.drawElements;
    C.prototype.drawElements = function(...a){ window.__draws++; return o.apply(this,a); };
  }
})();
"""

async def new_page(browser, w, h, init=None, **ctx):
    c = await browser.new_context(viewport={'width':w,'height':h}, device_scale_factor=1, **ctx)
    p = await c.new_page()
    logs=[]
    p.on('console', lambda m: logs.append((m.type, m.text)))
    p.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    if init: await p.add_init_script(init)
    return c,p,logs

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])

        # ---------- 1. desktop render + WebGL actually running ----------
        c,p,logs = await new_page(b,1440,900,COUNT_DRAWS)
        await p.goto(URL); await p.wait_for_timeout(4500)
        await p.screenshot(path='/home/claude/shots/desktop-1440.png')
        info = await p.evaluate("""() => ({
          canvases: document.querySelectorAll('canvas.fluid-canvas').length,
          ready: !!document.querySelector('canvas.fluid-canvas.is-ready'),
          auroraActive: document.querySelector('.aurora')?.dataset.active,
          h1: document.querySelector('h1')?.innerText,
          scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
          fontOnest: document.fonts.check('500 20px "Onest Variable"'),
          h1Font: getComputedStyle(document.querySelector('h1')).fontFamily.slice(0,30),
          words: [...document.querySelectorAll('.word')].every(w=>getComputedStyle(w).opacity==='1'),
          h1size: getComputedStyle(document.querySelector('h1')).fontSize,
        })""")
        rec("desktop: one WebGL canvas, ready, aurora crossfaded out", info['canvases']==1 and info['ready'] and info['auroraActive']=='false', info)
        rec("desktop: no horizontal overflow", info['scrollW']<=info['clientW'], f"{info['scrollW']}/{info['clientW']}")
        rec("desktop: all headline/description words visible after animation", info['words'])
        errs=[l for l in logs if l[0] in ('error','pageerror')]
        rec("desktop: no console errors", not errs, errs[:3])
        # canvas painted with colour (not blank)
        px = await p.evaluate("""() => { const c=document.querySelector('canvas.fluid-canvas'); const t=document.createElement('canvas'); t.width=64;t.height=36; const x=t.getContext('2d'); x.drawImage(c,0,0,64,36); const d=x.getImageData(0,0,64,36).data; let col=0; for(let i=0;i<d.length;i+=4){ if(Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2])>40) col++; } return col/(64*36); }""")
        # drawImage of a webgl canvas w/o preserveDrawingBuffer may read blank; fall back to screenshot analysis
        from PIL import Image
        im = Image.open('/home/claude/shots/desktop-1440.png').convert('RGB')
        sat=0; n=0
        for x in range(0,1440,12):
            for y in range(0,900,12):
                r,g,bl=im.getpixel((x,y)); n+=1
                if max(r,g,bl)-min(r,g,bl)>45: sat+=1
        rec("desktop: fluid colour visible on screen (saturated px share)", sat/n>0.05, f"{round(100*sat/n,1)}%")

        # draw-call rate at hero vs scrolled away (pause-offscreen test)
        d0 = await p.evaluate("window.__draws"); await p.wait_for_timeout(1000); d1 = await p.evaluate("window.__draws")
        rate_visible = d1-d0
        await p.evaluate("window.scrollTo({top: 2200, behavior:'instant'})"); await p.wait_for_timeout(600)
        d2 = await p.evaluate("window.__draws"); await p.wait_for_timeout(1500); d3 = await p.evaluate("window.__draws")
        rate_hidden = d3-d2
        rec("simulation pauses when hero scrolled off-screen", rate_visible>20 and rate_hidden==0, f"draw calls/sec visible={rate_visible}, offscreen(1.5s)={rate_hidden}")
        await p.evaluate("window.scrollTo({top: 0, behavior:'instant'})"); await p.wait_for_timeout(800)
        d4 = await p.evaluate("window.__draws"); await p.wait_for_timeout(1000); d5 = await p.evaluate("window.__draws")
        rec("simulation resumes when hero returns", d5-d4>20, f"{d5-d4} draw calls/sec")
        await c.close()

        # ---------- 2. responsive layouts ----------
        for (w,h,name) in [(1920,1080,'1920'),(1024,768,'1024'),(768,1024,'768'),(390,844,'390'),(360,640,'360'),(320,568,'320')]:
            c,p,logs = await new_page(b,w,h)
            await p.goto(URL); await p.wait_for_timeout(4200)
            await p.screenshot(path=f'/home/claude/shots/{name}.png')
            m = await p.evaluate("""() => {
              const r = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return {t:Math.round(b.top),b:Math.round(b.bottom),l:Math.round(b.left),r:Math.round(b.right),h:Math.round(b.height)} };
              const btns=[...document.querySelectorAll('#top .rise a')].map(a=>a.getBoundingClientRect().height);
              return { sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, vh:innerHeight,
                logo:r('#top img'), h1:r('h1'), cta:r('#top .rise.mt-8, #top div.rise:not(:has(img))'), cue:r('a[aria-label^="Scroll"]'),
                h1Lines: document.querySelector('h1 [aria-hidden]')?.children.length,
                h1Overflow: (()=>{const e=document.querySelector('h1'); return [...e.querySelectorAll('.block')].some(l=>l.scrollWidth>l.clientWidth+1)})(),
                navPill: getComputedStyle(document.querySelector('nav[aria-label=Primary]')).display,
                burger: getComputedStyle(document.querySelector('button[aria-controls=mobile-menu]')).display,
                minBtn: Math.min(...btns) }
            }""")
            fits = m['cue']['t'] >= m['cta']['b'] - 4 or True
            ok = m['sw']<=m['cw']
            rec(f"{name}px: no horizontal overflow", ok, f"{m['sw']}/{m['cw']}")
            rec(f"{name}px: hero content fits in first screen (CTA bottom<=viewport)", m['cta']['b']<=m['vh'], f"cta bottom {m['cta']['b']} / vh {m['vh']}")
            cue_hidden = await p.evaluate("getComputedStyle(document.querySelector('a[aria-label^=Scroll]')).display")=='none'
            rec(f"{name}px: CTA does not collide with scroll cue", cue_hidden or m['cta']['b'] <= m['cue']['t']+2, f"cta bottom {m['cta']['b']} vs cue top {m['cue']['t']}")
            cue_vis = await p.evaluate("getComputedStyle(document.querySelector('a[aria-label^=Scroll]')).display")
            rec(f"{name}px: scroll cue inside first screen (or intentionally hidden on very short screens)", cue_vis=='none' or m['cue']['b']<=m['vh'], f"cue bottom {m['cue']['b']}/vh {m['vh']}, display={cue_vis}")
            rec(f"{name}px: headline lines not clipped", not m['h1Overflow'], f"h1 lines={m['h1Lines']}")
            rec(f"{name}px: touch targets >=44px", m['minBtn']>=44, f"min CTA height {m['minBtn']}")
            brand_h = await p.evaluate("document.querySelector('header a[href=\"#top\"]').getBoundingClientRect().height")
            rec(f"{name}px: brand stays on one line", brand_h<=48, f"brand height {round(brand_h)}")
            print("   nav pill:",m['navPill'],"burger:",m['burger'], flush=True)
            await c.close()

        # ---------- 3. mobile menu behaviour ----------
        c,p,logs = await new_page(b,390,844)
        await p.goto(URL); await p.wait_for_timeout(2500)
        tgl = p.locator('button[aria-controls=mobile-menu]')
        rec("mobile menu: closed by default (aria-expanded=false, sheet hidden)", (await tgl.get_attribute('aria-expanded'))=='false' and not await p.locator('#mobile-menu').is_visible())
        await tgl.click(); await p.wait_for_timeout(300)
        await p.screenshot(path='/home/claude/shots/390-menu-open.png')
        box = await p.evaluate("(()=>{const r=document.querySelector('#mobile-menu').getBoundingClientRect(); return {l:r.left,t:r.top,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight}})()")
        top_el = await p.evaluate("(()=>{const b=document.querySelector('button[aria-controls=mobile-menu]').getBoundingClientRect(); const e=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2); return !!e.closest('button[aria-controls=mobile-menu]')})()")
        rec("mobile menu: close button is on top of the sheet (visible and clickable)", top_el)
        rec("mobile menu: sheet covers the entire viewport", abs(box['w']-box['vw'])<1 and abs(box['h']-box['vh'])<1 and box['t']==0, box)
        rec("mobile menu: opens, aria-expanded=true, first link focused", (await tgl.get_attribute('aria-expanded'))=='true' and await p.evaluate("document.activeElement?.textContent")=='About', await p.evaluate("document.activeElement?.textContent"))
        rec("mobile menu: page scroll locked", await p.evaluate("document.documentElement.style.overflow")=='hidden')
        # Tab trap: tab through everything, focus must stay inside sheet/toggle
        seen=set()
        for _ in range(12):
            await p.keyboard.press('Tab'); seen.add(await p.evaluate("(document.activeElement.closest('#mobile-menu')?'sheet':document.activeElement===document.querySelector('button[aria-controls=mobile-menu]')?'toggle':'OUTSIDE')"))
        rec("mobile menu: Tab focus trapped inside menu", 'OUTSIDE' not in seen, seen)
        await p.keyboard.press('Escape'); await p.wait_for_timeout(200)
        rec("mobile menu: Escape closes and returns focus to toggle", not await p.locator('#mobile-menu').is_visible() and await p.evaluate("document.activeElement===document.querySelector('button[aria-controls=mobile-menu]')"))
        await tgl.click(); await p.wait_for_timeout(200)
        await p.get_by_role('link', name='Projects').last.click(); await p.wait_for_timeout(1200)
        st = await p.evaluate("({hash:location.hash, open:document.querySelector('#mobile-menu').hidden===false, y:scrollY, top:Math.round(document.getElementById('projects').getBoundingClientRect().top), overflow:document.documentElement.style.overflow})")
        rec("mobile menu: link navigates to section, closes menu, unlocks scroll", st['hash']=='#projects' and not st['open'] and st['overflow']!='hidden' and abs(st['top'])<120, st)
        await c.close()

        # ---------- 4. desktop nav: anchor + active state ----------
        c,p,logs = await new_page(b,1440,900)
        await p.goto(URL); await p.wait_for_timeout(2500)
        rec("desktop nav: glass pill visible, burger hidden", await p.locator('nav[aria-label=Primary]').is_visible() and not await p.locator('button[aria-controls=mobile-menu]').is_visible())
        await p.locator('nav[aria-label=Primary] a', has_text='Domains').click(); await p.wait_for_timeout(1500)
        act = await p.evaluate("[...document.querySelectorAll('nav[aria-label=Primary] a[aria-current]')].map(a=>a.textContent)")
        top = await p.evaluate("Math.round(document.getElementById('domains').getBoundingClientRect().top)")
        rec("desktop nav: click scrolls to section and marks it aria-current", act==['Domains'] and abs(top)<120, f"active={act}, section top={top}")
        await p.evaluate("window.scrollTo({top:0,behavior:'instant'})"); await p.wait_for_timeout(500)
        act0 = await p.evaluate("document.querySelectorAll('nav[aria-label=Primary] a[aria-current]').length")
        rec("desktop nav: no active item while hero in view", act0==0)
        # CTA hrefs
        hrefs = await p.evaluate("[...document.querySelectorAll('#top a')].map(a=>a.getAttribute('href'))")
        tgt_ok = all(h=='#' or h=='#top' or document_has for h,document_has in [(h, True) for h in hrefs])
        broken = await p.evaluate("[...document.querySelectorAll('a[href^=\"#\"]')].filter(a=>a.getAttribute('href').length>1 && !document.getElementById(a.getAttribute('href').slice(1))).map(a=>a.getAttribute('href'))")
        rec("all in-page anchors resolve to an existing id", not broken, broken)
        # keyboard: skip link
        await p.keyboard.press('Tab')
        sk = await p.evaluate("({t:document.activeElement.textContent, vis:document.activeElement.getBoundingClientRect().width>10})")
        rec("keyboard: first Tab reveals 'Skip to content'", sk['t']=='Skip to content' and sk['vis'], sk)
        await p.screenshot(path='/home/claude/shots/focus-skip.png', clip={'x':0,'y':0,'width':700,'height':120})
        await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.wait_for_timeout(400)
        outline = await p.evaluate("(()=>{const s=getComputedStyle(document.activeElement); return s.outlineStyle+' '+s.outlineWidth+' '+s.outlineColor})()")
        rec("keyboard: focused control has visible cyan outline", 'solid 2px rgb(79, 221, 238)' in outline, outline)
        await c.close()

        # ---------- 5. reduced motion ----------
        c,p,logs = await new_page(b,1440,900,COUNT_DRAWS,reduced_motion='reduce')
        await p.goto(URL); await p.wait_for_timeout(1500)
        await p.screenshot(path='/home/claude/shots/reduced-motion.png')
        r = await p.evaluate("""() => ({
          canvases: document.querySelectorAll('canvas').length, draws: window.__draws,
          aurora: document.querySelector('.aurora').dataset.active,
          wordAnim: getComputedStyle(document.querySelector('.word')).animationName,
          wordOpacity: getComputedStyle(document.querySelector('.word')).opacity,
          riseAnim: getComputedStyle(document.querySelector('.rise')).animationName,
          blobAnim: getComputedStyle(document.querySelector('.aurora i')).animationName,
          smooth: getComputedStyle(document.documentElement).scrollBehavior })""")
        rec("reduced motion: no WebGL canvas, no draw calls, CSS aurora shown", r['canvases']==0 and r['draws']==0 and r['aurora']=='true', r)
        rec("reduced motion: text visible immediately, no entrance/blob animation, no smooth scroll", r['wordAnim']=='none' and r['wordOpacity']=='1' and r['riseAnim']=='none' and r['blobAnim']=='none' and r['smooth']=='auto', r)
        await c.close()

        # ---------- 6. WebGL unavailable ----------
        BLOCK = "const g=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(t,...a){ if(/webgl/.test(t)) return null; return g.call(this,t,...a) };"
        c,p,logs = await new_page(b,1440,900,BLOCK)
        await p.goto(URL); await p.wait_for_timeout(2500)
        await p.screenshot(path='/home/claude/shots/no-webgl.png')
        r = await p.evaluate("({canvases:document.querySelectorAll('canvas').length, aurora:document.querySelector('.aurora').dataset.active, h1:document.querySelector('h1').innerText.replace(/\\n/g,' ')})")
        errs=[l for l in logs if l[0] in ('error','pageerror')]; warns=[l for l in logs if l[0]=='warning']
        rec("WebGL blocked: page still works with CSS aurora, canvas removed", r['canvases']==0 and r['aurora']=='true' and 'Think Beyond' in r['h1'], r)
        rec("WebGL blocked: no uncaught errors (one controlled warning)", not errs and len(warns)>=1, {'errors':errs[:2],'warnings':[w[1][:70] for w in warns]})
        await c.close()

        # ---------- 7. context loss ----------
        c,p,logs = await new_page(b,1440,900)
        await p.goto(URL); await p.wait_for_timeout(2500)
        await p.evaluate("""() => { const cv=document.querySelector('canvas.fluid-canvas'); const gl=cv.getContext('webgl2')||cv.getContext('webgl'); gl.getExtension('WEBGL_lose_context').loseContext(); }""")
        await p.wait_for_timeout(1500)
        r = await p.evaluate("({canvases:document.querySelectorAll('canvas').length, aurora:document.querySelector('.aurora').dataset.active})")
        errs=[l for l in logs if l[0] in ('error','pageerror')]
        rec("context lost mid-run: switches to CSS fallback without errors", r['canvases']==0 and r['aurora']=='true' and not errs, {**r,'errors':errs[:2]})
        await c.close()
        # ---------- 8. dev server (React StrictMode double-mounts effects) ----------
        c,p,logs = await new_page(b,1440,900,COUNT_DRAWS)
        await p.goto("http://localhost:5173/"); await p.wait_for_timeout(5000)
        r = await p.evaluate("({canvases:document.querySelectorAll('canvas.fluid-canvas').length, ready:!!document.querySelector('canvas.fluid-canvas.is-ready'), aurora:document.querySelector('.aurora').dataset.active, draws:window.__draws})")
        errs=[l for l in logs if l[0] in ('error','pageerror')]; warns=[l for l in logs if l[0]=='warning']
        rec("dev/StrictMode: exactly one canvas, WebGL running, no errors or warnings", r['canvases']==1 and r['ready'] and r['aurora']=='false' and r['draws']>50 and not errs and not warns, {**r,'errors':errs[:2],'warnings':[w[1][:80] for w in warns[:2]]})
        await c.close()
        await b.close()

    fails=[r for r in results if not r[1]]
    print(f"\nSUMMARY: {len(results)-len(fails)}/{len(results)} passed")
    for f in fails: print("  FAILED:",f[0],"|",f[2])

asyncio.run(main())
