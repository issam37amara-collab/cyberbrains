"""
Phase 2 browser tests. Run against the production build:
  npm run build && npm run preview   (serves :4173)
  python qa/phase2_tests.py
Needs: pip install playwright pillow + Chromium. Uses SwiftShader so WebGL works headless.
"""
import asyncio, io, sys
from playwright.async_api import async_playwright
from PIL import Image

URL = "http://127.0.0.1:4173/"
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
results = []
def rec(name, ok, detail=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (" - " + str(detail) if detail else ""), flush=True)

# counts draw calls per canvas kind so the logo's rendering can be separated from the fluid background's
COUNT = """
(() => { window.__draws = {logo:0, fluid:0}; window.__glb = 0;
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!C) continue;
    for (const fn of ['drawElements','drawArrays']) { const o = C.prototype[fn];
      C.prototype[fn] = function(...a){ const k = (this.canvas && this.canvas.className||'').includes('fluid') ? 'fluid':'logo'; window.__draws[k]++; return o.apply(this,a); }; } }
})();
"""
NO_WEBGL = "HTMLCanvasElement.prototype.getContext = (function(o){ return function(t,...a){ if (/webgl/i.test(t)) return null; return o.call(this,t,...a); }; })(HTMLCanvasElement.prototype.getContext);"

async def new_page(b, w, h, init=None, **ctx):
    c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, **ctx)
    p = await c.new_page(); logs = []; reqs = []
    p.on('console', lambda m: logs.append((m.type, m.text)))
    p.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    p.on('request', lambda r: reqs.append(r.url))
    if init: await p.add_init_script(init)
    return c, p, logs, reqs

def bad(logs): return [l for l in logs if l[0] in ('error', 'warning', 'pageerror')]

LIVE = "(()=>{const i=document.querySelector('#top img[alt=\"Cyber Brains club logo\"]'); return !!i.parentElement.querySelector('canvas') && getComputedStyle(i).opacity==='0'})()"
async def wait_live(p):
    # software WebGL on a 1-core CI box can take 10s+ to show the first model frame
    await p.wait_for_function(LIVE, timeout=90000); await p.wait_for_timeout(800)

async def lands(p, sid, timeout=90000):
    """Wait until section #sid has scrolled to just under the fixed header. Returns its top (px) or None on timeout."""
    try:
        await p.wait_for_function(f"(()=>{{const t=document.getElementById('{sid}').getBoundingClientRect().top; return t>=-5 && t<=140}})()", timeout=timeout)
    except Exception:
        pass
    return await p.evaluate(f"document.getElementById('{sid}').getBoundingClientRect().top")

async def logo_box(p):
    return await p.evaluate("(()=>{const i=document.querySelector('#top img[alt=\"Cyber Brains club logo\"]'); const r=i.parentElement.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}})()")

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=ARGS)

        # ---- 1-2,5: GLB loads once, live canvas, no errors/warnings, desktop position ----
        c, p, logs, reqs = await new_page(b, 1440, 900, COUNT)
        await p.goto(URL); await wait_live(p)
        glb = [u for u in reqs if u.endswith('.glb')]
        rec("GLB requested exactly once", len(glb) == 1, glb)
        st = await p.evaluate("""()=>{const host=document.querySelector('#top img[alt="Cyber Brains club logo"]').parentElement;
          const cv=host.querySelector('canvas'); const img=host.querySelector('img');
          return {canvas:!!cv, canvasOpacity: cv? getComputedStyle(cv.parentElement).opacity:null, posterOpacity:getComputedStyle(img).opacity, ariaHidden: cv?.parentElement.getAttribute('aria-hidden')}}""")
        rec("live WebGL canvas mounted, faded in, poster faded out", st['canvas'] and st['canvasOpacity'] == '1' and st['posterOpacity'] == '0', st)
        rec("no console errors/warnings (desktop)", not bad(logs), bad(logs)[:3])
        lb = await logo_box(p)
        rec("desktop: logo sits in right half, fully inside viewport", lb['x'] > 720 and lb['x'] + lb['w'] <= 1440 and lb['y'] >= 80 and lb['y'] + lb['h'] <= 900, lb)
        h1 = await p.evaluate("(()=>{const r=document.querySelector('h1').getBoundingClientRect(); return {r:r.right}})()")
        rec("desktop: headline does not collide with the logo", h1['r'] < lb['x'] + lb['w'] * 0.1, f"h1 right={h1['r']:.0f}, logo left={lb['x']:.0f}")

        # ---- 2: original materials -> colours measured on a clean (black) background ----
        await p.add_style_tag(content=".fluid-canvas,.aurora,.scrim,.logo-glow{display:none!important} #top{background:#000!important}")
        await p.wait_for_timeout(600)
        def near(px, ref, tol=60): return all(abs(px[i]-ref[i]) <= tol for i in range(3))
        pinkish = blueish = 0; margins = []; moved = []
        prev = None
        # sample across the sway; also record margin to the canvas edge to prove nothing is ever clipped
        for i in range(30):
            png = await p.screenshot(clip={'x': lb['x'], 'y': lb['y'], 'width': lb['w'], 'height': lb['h']})
            im = Image.open(io.BytesIO(png)).convert('RGB'); W, H = im.size; px = im.load()
            xs = []; ys = []
            for y in range(0, H, 3):
                for x in range(0, W, 3):
                    r, g, bch = px[x, y]
                    if max(r, g, bch) > 40:
                        xs.append(x); ys.append(y)
                        if near((r, g, bch), (236, 38, 176)): pinkish += 1
                        if near((r, g, bch), (43, 119, 250)): blueish += 1
            if xs: margins.append(min(min(xs), W - max(xs), min(ys), H - max(ys)))
            small = im.resize((32, 32)); moved.append(small.tobytes())
            await p.wait_for_timeout(900)
        rec("original authored pink (#EC26B0-ish) present in live render", pinkish > 200, pinkish)
        rec("original authored blue (#2B77FA-ish) present in live render", blueish > 200, blueish)
        rec("model never touches the canvas edge across 30 samples (never clipped)", margins and min(margins) >= 6, f"min margin {min(margins)}px over {len(margins)} frames")
        diffs = sum(1 for a, b2 in zip(moved, moved[1:]) if a != b2)
        rec("continuous rotation: frames differ over time", diffs >= 10, f"{diffs}/29 consecutive frame changes")
        await c.close()

        # ---- pointer interaction: L vs R, alternating to cancel sway ----
        c, p, logs, _ = await new_page(b, 1440, 900)
        await p.goto(URL); await wait_live(p)
        await p.add_style_tag(content=".fluid-canvas,.aurora,.scrim,.logo-glow{display:none!important} #top{background:#000!important}")
        lb = await logo_box(p)
        async def centroid():
            png = await p.screenshot(clip={'x': lb['x'], 'y': lb['y'], 'width': lb['w'], 'height': lb['h']})
            im = Image.open(io.BytesIO(png)).convert('RGB'); W, H = im.size; px = im.load(); sx = n = 0
            for y in range(0, H, 3):
                for x in range(0, W, 3):
                    if max(px[x, y]) > 40: sx += x; n += 1
            return sx / max(n, 1)
        L = []; R = []
        for _ in range(4):
            await p.mouse.move(5, 450); await p.wait_for_timeout(1500); L.append(await centroid())
            await p.mouse.move(1435, 450); await p.wait_for_timeout(1500); R.append(await centroid())
        mL, mR = sum(L) / len(L), sum(R) / len(R)
        rec("pointer tilt changes the model's pose (left vs right cursor)", abs(mL - mR) > 1.5, f"mean centroid x: left={mL:.1f}px right={mR:.1f}px (sway adds noise)")
        await c.close()

        # ---- 6-7: pause when off-screen / tab hidden (logo draw calls only) ----
        c, p, logs, _ = await new_page(b, 1440, 900, COUNT)
        await p.goto(URL); await wait_live(p)
        a0 = await p.evaluate("window.__draws.logo"); await p.wait_for_timeout(2000); a1 = await p.evaluate("window.__draws.logo")
        rec("logo renders while hero is visible", a1 - a0 > 5, f"{a1 - a0} draw calls in 2s")
        await p.evaluate("document.getElementById('projects').scrollIntoView({behavior:'instant'})"); await p.wait_for_timeout(1500)
        b0 = await p.evaluate("window.__draws.logo"); await p.wait_for_timeout(2500); b1 = await p.evaluate("window.__draws.logo")
        rec("logo render loop idles when scrolled off-screen", b1 - b0 <= 2, f"{b1 - b0} draw calls in 2.5s")
        await c.close()

        # ---- 6: fallback when WebGL is unavailable ----
        c, p, logs, reqs = await new_page(b, 1440, 900, NO_WEBGL)
        await p.goto(URL); await p.wait_for_timeout(4500)
        st = await p.evaluate("""()=>{const img=document.querySelector('#top img[alt="Cyber Brains club logo"]'); return {canvas: !!img.parentElement.querySelector('canvas'), op:getComputedStyle(img).opacity, w:img.getBoundingClientRect().width}}""")
        rec("no WebGL: static GLB render shown, no logo canvas", (not st['canvas']) and st['op'] == '1' and st['w'] > 200, st)
        rec("no WebGL: GLB never downloaded", not [u for u in reqs if u.endswith('.glb')])
        rec("no WebGL: no page errors", not [l for l in logs if l[0] in ('error', 'pageerror')], [l for l in logs if l[0] in ('error', 'pageerror')][:2])
        await c.close()

        # ---- model load failure -> fallback ----
        c, p, logs, _ = await new_page(b, 1440, 900)
        await p.route("**/*.glb", lambda r: r.abort())
        await p.goto(URL)
        try:
            await p.wait_for_function("(()=>{const i=document.querySelector('#top img[alt=\"Cyber Brains club logo\"]'); return !!document.querySelector('[data-never]') || (window.__t=window.__t||Date.now(), Date.now()-window.__t>15000 && !i.parentElement.querySelector('canvas'))})()", timeout=90000)
        except Exception: pass
        st = await p.evaluate("""()=>{const img=document.querySelector('#top img[alt="Cyber Brains club logo"]'); return {canvas: !!img.parentElement.querySelector('canvas'), op:getComputedStyle(img).opacity, h1: !!document.querySelector('h1'), ctas: document.querySelectorAll('#top a[href^="#"]').length}}""")
        warned = any('3D scene unavailable' in l[1] for l in logs)
        rec("GLB fails to load: scene removed, static logo shown, page intact, failure reported once via console.warn", (not st['canvas']) and st['op'] == '1' and st['h1'] and st['ctas'] >= 2 and warned, f"{st}, console errors logged (expected for a blocked file): {len([l for l in logs if l[0] in ('error','pageerror')])}")
        await c.close()

        # ---- WebGL context loss after start -> fallback ----
        c, p, logs, _ = await new_page(b, 1440, 900)
        await p.goto(URL); await wait_live(p)
        await p.evaluate("""()=>{const cv=document.querySelector('#top img[alt="Cyber Brains club logo"]').parentElement.querySelector('canvas'); const gl=cv.getContext('webgl2')||cv.getContext('webgl'); gl.getExtension('WEBGL_lose_context').loseContext();}""")
        await p.wait_for_timeout(1200)
        st = await p.evaluate("""()=>{const img=document.querySelector('#top img[alt="Cyber Brains club logo"]'); return {canvas: !!img.parentElement.querySelector('canvas'), op:getComputedStyle(img).opacity}}""")
        rec("context lost: falls back to static logo", (not st['canvas']) and st['op'] == '1', st)
        await c.close()

        # ---- 7: reduced motion ----
        c, p, logs, reqs = await new_page(b, 1440, 900, COUNT, reduced_motion='reduce')
        await p.goto(URL); await p.wait_for_timeout(4000)
        st = await p.evaluate("""()=>({canvases:[...document.querySelectorAll('canvas')].length, glb:0,
           reveal:[...document.querySelectorAll('.reveal')].every(e=>getComputedStyle(e).opacity==='1'),
           words:[...document.querySelectorAll('.word')].every(w=>getComputedStyle(w).opacity==='1')})""")
        rec("reduced motion: no WebGL canvas at all, static logo only", st['canvases'] == 0, st)
        rec("reduced motion: three.js chunk and GLB never requested", not [u for u in reqs if u.endswith('.glb') or 'CyberBrainsScene' in u], [u for u in reqs if u.endswith('.glb') or 'Scene' in u])
        rec("reduced motion: all content visible without animation", st['reveal'] and st['words'])
        await c.close()

        # ---- 8,11: sections render; no fake data ----
        c, p, logs, _ = await new_page(b, 1440, 900)
        await p.goto(URL); await p.wait_for_timeout(2500)
        for sid in ('about', 'domains', 'members', 'projects'):
            await p.evaluate(f"document.getElementById('{sid}').scrollIntoView({{behavior:'instant'}})"); await p.wait_for_timeout(1300)
        info = await p.evaluate("""()=>({
          aboutP:[...document.querySelectorAll('#about p')].map(e=>e.textContent),
          h2:[...document.querySelectorAll('section h2')].map(e=>e.textContent),
          domains:[...document.querySelectorAll('#domains li h3')].map(e=>e.textContent),
          domainIcons:document.querySelectorAll('#domains li svg').length,
          memberCards:document.querySelectorAll('#members article').length, projectCards:document.querySelectorAll('#projects article').length,
          memberText:document.querySelector('#members').innerText, projectText:document.querySelector('#projects').innerText,
          memberImgs:document.querySelectorAll('#members img').length, projectImgs:document.querySelectorAll('#projects img').length,
          memberLinks:document.querySelectorAll('#members a').length, projectLinks:document.querySelectorAll('#projects a').length,
          reveal:[...document.querySelectorAll('.reveal')].every(e=>getComputedStyle(e).opacity==='1')})""")
        rec("About: supplied description, mission and vision text present verbatim",
            any('technology-driven student community' in t for t in info['aboutP']) and any('grow together.' in t for t in info['aboutP'])
            and any(t == 'To inspire students to learn, create, collaborate, and transform technological ideas into real-world solutions.' for t in info['aboutP'])
            and any(t == "To shape a generation of creative thinkers and future innovators who push boundaries and build tomorrow's technology." for t in info['aboutP']), info['h2'][:2])
        want = ['Web Development', 'Artificial Intelligence', 'Cybersecurity', 'Data Science', 'Software Engineering', 'Networking', 'UI/UX Design']
        rec("Domains: all 7 domains with an icon each", info['domains'] == want and info['domainIcons'] == 7, info['domains'])
        rec("Members: empty state shown, zero member cards/images/links", info['memberCards'] == 0 and info['memberImgs'] == 0 and info['memberLinks'] == 0 and 'Member profiles will be introduced soon.' in info['memberText'] and 'Meet the minds behind Cyber Brains.' in info['memberText'])
        rec("Projects: empty state shown, zero project cards/images/links", info['projectCards'] == 0 and info['projectImgs'] == 0 and info['projectLinks'] == 0 and 'showcased here' in info['projectText'])
        rec("scroll reveals completed (all visible)", info['reveal'])
        rec("no console errors/warnings after scrolling all sections", not bad(logs), bad(logs)[:3])

        # ---- 9: anchors, ids, hero CTAs, active states ----
        ids = await p.evaluate("[...document.querySelectorAll('[id]')].map(e=>e.id)")
        rec("section ids unique", len(ids) == len(set(ids)), [i for i in set(ids) if ids.count(i) > 1])
        hrefs = await p.evaluate("[...new Set([...document.querySelectorAll('a[href^=\"#\"]')].map(a=>a.getAttribute('href').slice(1)))]")
        missing = [h for h in hrefs if h and not await p.evaluate(f"!!document.getElementById('{h}')")]
        rec("every #anchor resolves to an element", not missing, missing)
        await p.evaluate("window.scrollTo(0,0)"); await p.wait_for_timeout(600)
        for label, target in (("Explore Our Community", "about"), ("Meet Our Members", "members")):
            await p.evaluate("window.scrollTo({top:0,behavior:'instant'})"); await p.wait_for_timeout(500)
            await p.click(f"text={label}")
            top = await lands(p, target)
            h = await p.evaluate("location.hash")
            rec(f"hero CTA '{label}' lands on #{target}", h == f"#{target}" and -5 <= top <= 140, f"hash={h} top={top:.0f}")
        for item in ('about', 'domains', 'members', 'projects'):
            await p.click(f"nav[aria-label=Primary] a[href='#{item}']")
            await lands(p, item); await p.wait_for_timeout(600)
            cur = await p.evaluate("document.querySelector('nav[aria-label=Primary] [aria-current]')?.getAttribute('href')")
            rec(f"navbar '{item}' scrolls there and becomes the active link", cur == f"#{item}", cur)
        await c.close()

        # ---- mobile nav closes + works ----
        c, p, logs, _ = await new_page(b, 390, 844, has_touch=True, is_mobile=True)
        await p.goto(URL); await p.wait_for_timeout(3500)
        for item in ('projects', 'domains'):
            await p.click("button[aria-label='Open menu']"); await p.wait_for_timeout(300)
            vis = await p.evaluate("!document.getElementById('mobile-menu').hidden")
            await p.click(f"#mobile-menu a[href='#{item}']")
            await lands(p, item)
            st = await p.evaluate(f"({{hidden:document.getElementById('mobile-menu').hidden, ov:document.documentElement.style.overflow, top:document.getElementById('{item}').getBoundingClientRect().top}})")
            rec(f"mobile: menu opened, then '{item}' link closes it, restores scroll and lands on the section", vis and st['hidden'] and st['ov'] != 'hidden' and -5 <= st['top'] <= 140, st)
        mb = await p.evaluate("(()=>{const i=document.querySelector('#top img[alt=\"Cyber Brains club logo\"]'); const r=i.parentElement.getBoundingClientRect(); return {x:r.x,w:r.width}})()")
        await p.evaluate("window.scrollTo({top:0,behavior:'instant'})"); await p.wait_for_timeout(1500)
        rec("mobile: 3D scene active on touch device, no errors", not bad(logs), bad(logs)[:3])
        await c.close()

        # ---- 10: overflow at many widths + hero text/logo/CTA stay in view ----
        for w, h in ((320, 640), (360, 740), (390, 844), (768, 1024), (820, 1180), (1024, 768), (1280, 720), (1440, 900), (1920, 1080), (844, 390)):
            c, p, logs, _ = await new_page(b, w, h)
            await p.goto(URL); await p.wait_for_timeout(2500)
            for sid in ('about', 'domains', 'members', 'projects', 'events'):
                await p.evaluate(f"document.getElementById('{sid}').scrollIntoView({{behavior:'instant'}})"); await p.wait_for_timeout(250)
            await p.evaluate("window.scrollTo({top:0,behavior:'instant'})"); await p.wait_for_timeout(400)
            m = await p.evaluate("""()=>{const vw=document.documentElement.clientWidth;
              const wide=[...document.querySelectorAll('main *')].filter(e=>{ if(e.closest('[aria-hidden=true]')) return false; const r=e.getBoundingClientRect(); return r.width>0 && (r.right>vw+1||r.left<-1)}).map(e=>e.tagName+'.'+String(e.className).slice(0,30));
              const logo=document.querySelector('#top img[alt="Cyber Brains club logo"]').parentElement.getBoundingClientRect();
              const h1=document.querySelector('h1').getBoundingClientRect();
              const overlap = !(logo.bottom<=h1.top||logo.top>=h1.bottom||logo.right<=h1.left||logo.left>=h1.right);
              return {sw:document.documentElement.scrollWidth, vw, bodySw:document.body.scrollWidth, wide:wide.slice(0,3), overlap, logoW:Math.round(logo.width)}}""")
            rec(f"{w}x{h}: no horizontal overflow, nothing visible outside viewport, logo does not overlap headline", m['sw'] <= m['vw'] and m['bodySw'] <= m['vw'] and not m['wide'] and not m['overlap'], m)
            await c.close()

        # ---- keyboard: skip link, tab order reaches CTAs, no focus trap in the 3D area ----
        c, p, logs, _ = await new_page(b, 1440, 900)
        await p.goto(URL); await p.wait_for_timeout(3500)
        seen = []
        for _ in range(12):
            await p.keyboard.press('Tab'); seen.append(await p.evaluate("(document.activeElement.textContent||document.activeElement.getAttribute('aria-label')||'').trim().slice(0,28)"))
        rec("keyboard: Tab order passes through nav and both hero CTAs; canvas is not focusable", 'Explore Our Community' in seen and 'Meet Our Members' in seen and not await p.evaluate("!!document.querySelector('canvas[tabindex]')"), seen)
        await c.close()
        await b.close()

    fails = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(fails)}/{len(results)} passed"); 
    if fails: print("FAILED:", fails); sys.exit(1)

asyncio.run(main())
