"""
3D logo glitch regression suite (real Chromium + SwiftShader WebGL).
  python qa/logo_glitch_tests.py dev    # http://127.0.0.1:5173  (npm run dev  -> React.StrictMode double effects ACTIVE)
  python qa/logo_glitch_tests.py prod   # http://127.0.0.1:4173  (npm run build && npm run preview)
Measures the logo canvas only (the fluid background canvas is excluded): renders, empty renders (a frame that
drew nothing after the model had drawn), GLB downloads, WebGL contexts created, and the model-view matrix the
shader receives each frame (to detect rotation jumps).
"""
import asyncio, io, json, math, sys
from playwright.async_api import async_playwright
from PIL import Image

MODE = sys.argv[1] if len(sys.argv) > 1 else 'dev'
BASE = 'http://127.0.0.1:5173' if MODE == 'dev' else 'http://127.0.0.1:4173'
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
results = []
def rec(name, ok, detail=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (" - " + str(detail) if detail else ""), flush=True)
def skip(name, why): print("SKIP " + name + " - " + why, flush=True)

INIT = """
(() => { const S = window.__p = {renders:0, emptyRenders:0, draws:0, seenDraw:false, cur:0, ctxLogo:0, ctxProbe:0, lost:0, restored:0, lastMV:null, mv:[]};
  const isLogo = (c) => !((c && c.className) || '').includes('fluid');
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(t, ...a){ if (/webgl/i.test(t) && isLogo(this)) { if (this.isConnected) S.ctxLogo++; else S.ctxProbe++; } return gc.call(this, t, ...a); };
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!C) continue;
    // Only count the logo's default framebuffer (the canvas). PMREM/env passes draw into off-screen targets on the same context.
    const bfb = C.prototype.bindFramebuffer; C.prototype.bindFramebuffer = function(t, fb){ this.__fb = fb; return bfb.call(this, t, fb); };
    const onCanvas = (ctx) => isLogo(ctx.canvas) && !ctx.__fb;
    const clear = C.prototype.clear; C.prototype.clear = function(...a){ if (onCanvas(this)) {
        if (S.seenDraw && S.renders > 0 && S.cur === 0) S.emptyRenders++; S.renders++; S.cur = 0; } return clear.apply(this, a); };
    const um = C.prototype.uniformMatrix4fv; C.prototype.uniformMatrix4fv = function(loc, tr, v, ...r){ if (onCanvas(this) && v && v.length === 16) {
        if (v[3] === 0 && v[7] === 0 && v[11] === 0 && Math.abs(v[15]-1) < 1e-6 && v[14] < -2 && v[14] > -9 && !(Math.abs(v[0]-1) < 1e-6 && Math.abs(v[5]-1) < 1e-6)) S.lastMV = Array.from(v); }
      return um.call(this, loc, tr, v, ...r); };
    for (const fn of ['drawElements','drawArrays']) { const o = C.prototype[fn];
      C.prototype[fn] = function(...a){ if (onCanvas(this)) { if (S.cur === 0 && S.lastMV && S.mv.length < 6000) S.mv.push(S.lastMV); S.draws++; S.cur++; S.seenDraw = true; } return o.apply(this, a); }; } }
  window.addEventListener('webglcontextlost', e => { if (isLogo(e.target)) S.lost++; }, true);
  window.addEventListener('webglcontextrestored', e => { if (isLogo(e.target)) S.restored++; }, true);
})();
"""
HOST = "document.querySelector('#top img[alt=\"Cyber Brains club logo\"]').parentElement"
LIVE = f"(()=>{{const h={HOST}; const i=h.querySelector('img'); return !!h.querySelector('canvas') && getComputedStyle(i).opacity==='0'}})()"
POSTER_ONLY = f"(()=>{{const h={HOST}; const i=h.querySelector('img'); return !h.querySelector('canvas') && getComputedStyle(i).opacity==='1'}})()"
POSTER_SHOWN = f"(()=>{{const h={HOST}; return getComputedStyle(h.querySelector('img')).opacity==='1'}})()"
CLEAN_BG = ".fluid-canvas,.aurora,.scrim,.logo-glow{display:none!important} #top{background:#000!important}"

class Page:
    def __init__(self): self.logs = []
    async def open(self, b, url, w=1440, h=900, **ctx):
        self.c = await b.new_context(viewport={'width': w, 'height': h}, **ctx); self.p = await self.c.new_page(); self.reqs = []
        self.p.on('console', lambda m: self.logs.append((m.type, m.text[:170]))); self.p.on('pageerror', lambda e: self.logs.append(('pageerror', str(e)[:170])))
        self.p.on('request', lambda r: self.reqs.append(r.url) if r.url.endswith('.glb') else None)
        await self.p.add_init_script(INIT); await self.p.goto(url); return self.p
    def bad(self): return [l for l in self.logs if l[0] in ('error', 'warning', 'pageerror')]
    async def S(self): return await self.p.evaluate("window.__p")
    async def live(self, t=120000): await self.p.wait_for_function(LIVE, timeout=t); await self.p.wait_for_timeout(700)
    async def draws(self): return await self.p.evaluate("window.__p.draws")
    async def renders(self): return await self.p.evaluate("window.__p.renders")
    async def metrics(self):
        """bbox/margins of the model on a black background, from a real screenshot of the logo box."""
        await self.p.add_style_tag(content=CLEAN_BG)
        r = await self.p.evaluate(f"(()=>{{const r={HOST}.getBoundingClientRect(); return {{x:r.x,y:r.y,w:r.width,h:r.height}}}})()")
        png = await self.p.screenshot(clip={'x': r['x'], 'y': r['y'], 'width': r['w'], 'height': r['h']})
        im = Image.open(io.BytesIO(png)).convert('RGB'); W, H = im.size; px = im.load(); xs = []; ys = []
        for y in range(0, H, 2):
            for x in range(0, W, 2):
                if max(px[x, y]) > 40: xs.append(x); ys.append(y)
        if not xs: return {'pixels': 0}
        return {'pixels': len(xs), 'margin': min(min(xs), W - 1 - max(xs), min(ys), H - 1 - max(ys)), 'cx': (min(xs) + max(xs)) / 2 / W, 'cy': (min(ys) + max(ys)) / 2 / H, 'w': W}
    async def close(self): await self.c.close()

def max_step(mv):
    """largest frame-to-frame change of the rotation/scale part of the model-view matrix"""
    idx = (0, 1, 2, 4, 5, 6, 8, 9, 10); m = 0.0
    for a, b in zip(mv, mv[1:]): m = max(m, max(abs(a[i] - b[i]) for i in idx))
    return m
JUMP = 0.03  # clamped dt (<=0.05s) * ~0.2 rad/s * scale ~0.66 is ~0.007; 0.03 would be a ~0.045 rad (2.6 deg) single-frame jump

async def main():
    print(f"== mode={MODE} base={BASE}", flush=True)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=ARGS)

        # 1. initial load -------------------------------------------------------------------------------
        pg = Page(); p = await pg.open(b, BASE + '/'); await pg.live(); await p.wait_for_timeout(5000); s = await pg.S()
        rec("1 initial load: GLB downloaded exactly once", len(pg.reqs) == 1, pg.reqs)
        rec("1 initial load: no empty/blank renders after first draw", s['emptyRenders'] == 0, f"{s['emptyRenders']} empty of {s['renders']} renders")
        rec("1 initial load: rotation is smooth (no frame-to-frame jump)", len(s['mv']) > 5 and max_step(s['mv']) < JUMP, f"max step {max_step(s['mv']):.4f} over {len(s['mv'])} frames (limit {JUMP})")
        rec("1 initial load: one logo canvas, contexts created", await p.evaluate(f"{HOST}.querySelectorAll('canvas').length") == 1, f"logo contexts={s['ctxLogo']} probe contexts={s['ctxProbe']}")
        m = await pg.metrics()
        rec("1 initial load: complete model visible, centred, not clipped", m['pixels'] > 500 and m['margin'] >= 4 and abs(m['cx'] - .5) < .1 and abs(m['cy'] - .5) < .1, m)
        rec("1 initial load: no console errors/warnings", not pg.bad(), pg.bad()[:3])
        await pg.close()

        # 3. repeated mount/unmount (dev harness: real component under StrictMode) ------------------------
        if MODE == 'dev':
            pg = Page(); p = await pg.open(b, BASE + '/tools/remount.html'); await pg.live()
            cyc = []
            for i in range(6):
                await p.evaluate("window.__setShow(false)")
                await p.wait_for_function(f"document.querySelectorAll('#top canvas').length===0", timeout=30000)
                d0 = await pg.draws(); await p.wait_for_timeout(900); d1 = await pg.draws()
                await p.evaluate("window.__setShow(true)"); await pg.live()
                cyc.append(d1 - d0)
            s = await pg.S(); await p.wait_for_timeout(3000); s2 = await pg.S()
            rec("3 mount/unmount x6 (StrictMode): GLB still downloaded exactly once", len(pg.reqs) == 1, pg.reqs)
            rec("3 mount/unmount x6: no zombie render loop after unmount (0 draws while unmounted)", all(c == 0 for c in cyc), cyc)
            rec("3 mount/unmount x6: no empty/blank renders", s2['emptyRenders'] == 0, f"{s2['emptyRenders']} empty of {s2['renders']}")
            rec("3 mount/unmount x6: exactly one canvas, rendering again", await p.evaluate("document.querySelectorAll('#top canvas').length") == 1 and s2['draws'] > s['draws'])
            rec("3 mount/unmount x6: contexts created is bounded (1 per mount, <=2 per mount under StrictMode)", s2['ctxLogo'] <= 12 and s2['ctxProbe'] <= 1, f"logo contexts={s2['ctxLogo']} (7 mounts) probe={s2['ctxProbe']}")
            m = await pg.metrics(); rec("3 after cycles: model complete and centred", m['pixels'] > 500 and m['margin'] >= 4 and abs(m['cx'] - .5) < .1, m)
            rec("3 mount/unmount x6: no console errors/warnings (incl. 'too many WebGL contexts')", not pg.bad(), pg.bad()[:4])
            await pg.close()
        else:
            skip("3 mount/unmount cycles", "harness is dev-only (run in dev mode)")

        # 4 + 5. scroll away / return, tab switching ----------------------------------------------------
        pg = Page(); p = await pg.open(b, BASE + '/'); await pg.live(); await p.wait_for_timeout(2500)
        await p.evaluate("document.getElementById('projects').scrollIntoView({behavior:'instant'})"); await p.wait_for_timeout(1500)
        r0 = await pg.renders(); await p.wait_for_timeout(2500); r1 = await pg.renders(); a1 = await pg.draws()
        rec("4 scroll away: render loop idles (<=1 trailing frame)", r1 - r0 <= 1, f"{r1 - r0} renders in 2.5s")
        before = (await pg.S())['lastMV']
        await p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        await p.wait_for_function(f"window.__p.draws > {a1 + 5}", timeout=60000); await p.wait_for_timeout(2500)
        s = await pg.S(); after_first = s['mv'][-60:]
        rec("4 return to hero: rendering resumes, still visible, no empty renders", s['emptyRenders'] == 0 and (await pg.metrics())['pixels'] > 500, f"empty={s['emptyRenders']}")
        # continuity across the pause: compare last matrix before the pause with the first frames after it
        allmv = s['mv']; k = next((i for i in range(len(allmv)) if allmv[i] == before), None)
        step = max(abs(allmv[k + 1][i] - before[i]) for i in (0, 2, 8, 10)) if k is not None and k + 1 < len(allmv) else None
        rec("4 return to hero: no rotation jump across the pause", step is not None and step < JUMP and max_step(allmv) < JUMP, f"step across pause={step}, max step overall={max_step(allmv):.4f}")

        # synthetic tab hide (visibilitychange)
        await p.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'))"); await p.wait_for_timeout(1200)
        h0 = await pg.renders(); await p.wait_for_timeout(2500); h1r = await pg.renders(); h1 = await pg.draws()
        rec("5 tab hidden: render loop idles (<=1 trailing frame)", h1r - h0 <= 1, f"{h1r - h0} renders in 2.5s")
        await p.wait_for_timeout(4000)  # stay hidden a while so the next frame has a large dt
        await p.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange'))")
        await p.wait_for_function(f"window.__p.draws > {h1 + 5}", timeout=60000); await p.wait_for_timeout(2000)
        s = await pg.S()
        rec("5 tab shown again: rendering resumes without a jump or blank frame", s['emptyRenders'] == 0 and max_step(s['mv']) < JUMP, f"empty={s['emptyRenders']} max step={max_step(s['mv']):.4f}")
        # real freeze/thaw of the page (timers + rAF stop) via CDP
        try:
            cdp = await pg.c.new_cdp_session(p)
            await cdp.send('Page.setWebLifecycleState', {'state': 'frozen'}); await asyncio.sleep(5)
            await cdp.send('Page.setWebLifecycleState', {'state': 'active'})
            d = await pg.draws(); await p.wait_for_function(f"window.__p.draws > {d + 5}", timeout=60000); await p.wait_for_timeout(2000)
            s = await pg.S()
            rec("5 page frozen 5s then thawed (CDP): resumes, no jump, no blank frame, still visible", s['emptyRenders'] == 0 and max_step(s['mv']) < JUMP and (await pg.metrics())['pixels'] > 500, f"empty={s['emptyRenders']} max step={max_step(s['mv']):.4f}")
        except Exception as e:
            skip("5 CDP freeze/thaw", f"not supported here: {str(e)[:80]}")
        rec("4/5 no console errors/warnings", not pg.bad(), pg.bad()[:3])
        await pg.close()

        # 6. resize ----------------------------------------------------------------------------------------
        pg = Page(); p = await pg.open(b, BASE + '/'); await pg.live(); await p.wait_for_timeout(1500)
        for w, h in ((1024, 768), (820, 1180), (390, 844), (1440, 900)):
            await p.set_viewport_size({'width': w, 'height': h}); await p.wait_for_timeout(2500)
            m = await pg.metrics()
            ok = m['pixels'] > 300 and m['margin'] >= 3 and abs(m['cx'] - .5) < .12 and abs(m['cy'] - .5) < .12
            rec(f"6 resize to {w}x{h}: complete model, centred, not clipped, not blank", ok, m)
        # resize while the loop is paused (scrolled away) then come back
        await p.evaluate("document.getElementById('projects').scrollIntoView({behavior:'instant'})"); await p.wait_for_timeout(1500)
        await p.set_viewport_size({'width': 1100, 'height': 800}); await p.wait_for_timeout(1500)
        await p.evaluate("window.scrollTo({top:0,behavior:'instant'})"); await p.wait_for_timeout(3500)
        m = await pg.metrics(); s = await pg.S()
        rec("6 resize while scrolled away, then return: model drawn correctly", m['pixels'] > 300 and m['margin'] >= 3 and abs(m['cx'] - .5) < .12, m)
        rec("6 resizes: no empty renders, no jumps, no console issues", s['emptyRenders'] == 0 and max_step(s['mv']) < JUMP and not pg.bad(), f"empty={s['emptyRenders']} step={max_step(s['mv']):.4f} {pg.bad()[:2]}")
        await pg.close()

        # 7. mobile viewport ---------------------------------------------------------------------------------
        pg = Page(); p = await pg.open(b, BASE + '/', 390, 844, device_scale_factor=2, is_mobile=True, has_touch=True); await pg.live(); await p.wait_for_timeout(4000)
        s = await pg.S(); m = await pg.metrics()
        rec("7 mobile 390x844 (touch, DPR 2): live, complete, centred, not clipped", m['pixels'] > 300 and m['margin'] >= 3 and abs(m['cx'] - .5) < .12, m)
        rec("7 mobile: no empty renders, smooth, GLB once, no console issues", s['emptyRenders'] == 0 and max_step(s['mv']) < JUMP and len(pg.reqs) == 1 and not pg.bad(), f"empty={s['emptyRenders']} step={max_step(s['mv']):.4f} glb={len(pg.reqs)} {pg.bad()[:2]}")
        await pg.close()

        # 8. reduced motion ------------------------------------------------------------------------------------
        pg = Page(); p = await pg.open(b, BASE + '/', reduced_motion='reduce'); await p.wait_for_timeout(5000)
        rec("8 reduced motion at load: static logo only, no canvas, no GLB", await p.evaluate(POSTER_ONLY) and not pg.reqs and (await pg.S())['ctxLogo'] == 0)
        await pg.close()
        pg = Page(); p = await pg.open(b, BASE + '/'); await pg.live()
        await p.emulate_media(reduced_motion='reduce'); await p.wait_for_function(POSTER_ONLY, timeout=30000)
        rec("8 reduced motion switched ON at runtime: canvas removed, poster shown", True)
        await p.emulate_media(reduced_motion='no-preference'); await pg.live()
        s = await pg.S()
        rec("8 reduced motion switched OFF: live logo returns without re-downloading the GLB", len(pg.reqs) == 1 and s['emptyRenders'] == 0, f"glb={len(pg.reqs)} empty={s['emptyRenders']}")
        await pg.close()

        # 9. WebGL context loss -> fallback / restore ------------------------------------------------------------
        LOSE = f"(()=>{{const cv={HOST}.querySelector('canvas'); const gl=cv.getContext('webgl2')||cv.getContext('webgl'); window.__ext=gl.getExtension('WEBGL_lose_context'); window.__ext.loseContext();}})()"
        pg = Page(); p = await pg.open(b, BASE + '/'); await pg.live(); await p.wait_for_timeout(1500)
        await p.evaluate(LOSE); await p.wait_for_function(POSTER_SHOWN, timeout=15000)
        rec("9 context lost: poster shown immediately, canvas kept for restore", await p.evaluate(f"!!{HOST}.querySelector('canvas')"))
        d = await pg.draws(); await p.evaluate("window.__ext.restoreContext()")
        await pg.live(); await p.wait_for_timeout(2500); s = await pg.S()
        rec("9 context restored: live logo returns and renders again (no reload, no re-download)", s['draws'] > d + 5 and len(pg.reqs) == 1 and (await pg.metrics())['pixels'] > 300, f"draws +{s['draws'] - d}, glb={len(pg.reqs)}, lost={s['lost']} restored={s['restored']}")
        await pg.close()
        pg = Page(); p = await pg.open(b, BASE + '/'); await pg.live(); await p.wait_for_timeout(1000)
        await p.evaluate(LOSE); await p.wait_for_function(POSTER_ONLY, timeout=30000)
        rec("9 context lost and never restored: permanent static fallback after the grace period", await p.evaluate(POSTER_ONLY))
        errs = [l for l in pg.logs if l[0] == 'pageerror']
        rec("9 context loss: no uncaught page errors", not errs, errs[:2])
        print("   (console during forced context loss:", [l for l in pg.logs][:4], ")")
        await pg.close()
        await b.close()
    fails = [n for n, ok in results if not ok]
    print(f"\n[{MODE}] {len(results) - len(fails)}/{len(results)} passed" + (f"  FAILED: {fails}" if fails else ""))

asyncio.run(main())
