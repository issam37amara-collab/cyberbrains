"""
Diagnostic probe for the 3D logo. Usage: python qa/glitch_probe.py <url> [seconds]
Reports, for the logo canvas only (the fluid background canvas is excluded):
  renders          frames rendered (gl.clear calls)
  emptyRenders     frames that drew nothing (model missing/suspended/disposed) AFTER the first real draw
  glb              GLB downloads
  ctxLost          webglcontextlost events
  console          warnings/errors
"""
import asyncio, sys, json
from playwright.async_api import async_playwright
ARGS=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
INIT = """
(() => { const S = window.__p = {renders:0, emptyRenders:0, draws:0, seenDraw:false, cur:0, ctxLost:0, ctxRestored:0, timeline:[]};
  const isLogo = (c) => !((c && c.className) || '').includes('fluid');
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!C) continue;
    const clear = C.prototype.clear; C.prototype.clear = function(...a){ if (isLogo(this.canvas)) {
        if (S.seenDraw && S.renders > 0 && S.cur === 0) { S.emptyRenders++; S.timeline.push(['empty', Math.round(performance.now())]); }
        S.renders++; S.cur = 0; } return clear.apply(this, a); };
    for (const fn of ['drawElements','drawArrays']) { const o = C.prototype[fn];
      C.prototype[fn] = function(...a){ if (isLogo(this.canvas)) { S.draws++; S.cur++; S.seenDraw = true; } return o.apply(this, a); }; } }
  window.addEventListener('webglcontextlost', e => { if (isLogo(e.target)) S.ctxLost++; }, true);
  window.addEventListener('webglcontextrestored', e => { if (isLogo(e.target)) S.ctxRestored++; }, true);
})();
"""
async def main(url, secs):
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=ARGS); c = await b.new_context(viewport={'width':1440,'height':900}); p = await c.new_page()
        logs=[]; reqs=[]
        p.on('console', lambda m: logs.append((m.type, m.text[:160]))); p.on('pageerror', lambda e: logs.append(('pageerror', str(e)[:160])))
        p.on('request', lambda r: reqs.append(r.url) if r.url.endswith('.glb') else None)
        await p.add_init_script(INIT)
        await p.goto(url)
        try: await p.wait_for_function("window.__p.draws>0", timeout=90000)
        except Exception: print('model never drew')
        await p.wait_for_timeout(secs*1000)
        s = await p.evaluate("window.__p")
        canv = await p.evaluate("document.querySelectorAll('#top canvas').length")
        print(json.dumps({'renders':s['renders'],'emptyRenders':s['emptyRenders'],'draws':s['draws'],'glb':len(reqs),'ctxLost':s['ctxLost'],'logoCanvases':canv,'console':[l for l in logs if l[0] in ('error','warning','pageerror')][:6]}))
        await b.close()
asyncio.run(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv)>2 else 8))
