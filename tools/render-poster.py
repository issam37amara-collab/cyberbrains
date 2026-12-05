"""
Renders the static Cyber Brains logo images from the real GLB.

  1. npm run dev                      (serves http://localhost:5173)
  2. python tools/render-poster.py    (needs: pip install playwright pillow + a Chromium)

Outputs (transparent WebP) used for the hero loading/fallback state and the navbar:
  src/assets/logo/cyber-brains-3d-poster.webp   640x640
  src/assets/logo/cyber-brains-3d-nav.webp      128x128
Re-run whenever public/models/cyber-brains-logo.glb or the scene lighting changes.
"""
import asyncio, io, sys
from pathlib import Path
from playwright.async_api import async_playwright
from PIL import Image

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/tools/poster.html"
OUT = Path(__file__).resolve().parent.parent / "src" / "assets" / "logo"

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        ctx = await b.new_context(viewport={"width": 640, "height": 640}, device_scale_factor=2)
        page = await ctx.new_page()
        await page.goto(URL)
        await page.wait_for_function("document.body.dataset.ready === '1' || document.body.dataset.failed === '1'", timeout=30000)
        if await page.evaluate("document.body.dataset.failed === '1'"):
            raise SystemExit("scene failed to render")
        await page.wait_for_timeout(500)
        png = await page.locator("#poster").screenshot(omit_background=True)
        await b.close()
    im = Image.open(io.BytesIO(png)).convert("RGBA")
    OUT.mkdir(parents=True, exist_ok=True)
    im.resize((640, 640), Image.LANCZOS).save(OUT / "cyber-brains-3d-poster.webp", "WEBP", quality=92, method=6)
    im.resize((128, 128), Image.LANCZOS).save(OUT / "cyber-brains-3d-nav.webp", "WEBP", quality=92, method=6)
    im.save("/tmp/poster-full.png")
    print("wrote", [p.name for p in OUT.glob("cyber-brains-3d-*.webp")])

asyncio.run(main())
