# GSAP logo intro

## Sequence (about 3 s on a normal device)
1. Ink background with the logo centred (static render of the official GLB).
2. Entrance: fade, scale and a gentle Y rotation (1.3 s), short hold.
3. Flight to the measured navbar logo (0.95 s), cross-fading into the navbar asset.
4. Overlay fades; the hero's existing entrance animations play as before.

No second 3D scene or WebGL context is created for the intro.

## Behaviour
- Plays once per browser tab session (`sessionStorage`). To see it again, open a new tab or private window.
- Skipped for reduced motion and for links to a section (`/#projects`).
- Any click, touch, key or wheel input ends it immediately; so do a width change, an image load failure, or a 6 s watchdog.
- GSAP runs inside `gsap.context()` and is reverted on cleanup.

## Files
- New: `src/components/intro/LogoIntro.tsx`, `src/lib/intro.ts`, this report.
- Edited: `App.tsx` (mount the intro), `Navbar.tsx` (two data attributes), `styles/index.css` (intro rules),
  `CyberBrainsLogo.tsx` (hero 3D starts loading after the intro), `FluidBackground.tsx` (simulation paused
  while the opaque overlay covers it), `package.json` and lockfile (`gsap`).

## Test results
| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | pass (existing large-chunk warning) |
| `npm run test:frontend` | 4/4 |
| `npm run test:server` | 75/75 |
| `npm run verify:dist` | OK |
| Landing position vs navbar logo (1440, 820, 390, 844x390, 320 wide) | 0 to 0.01 px |
| Navbar logo visible while the flying logo is on screen | never |
| Page errors during intro | none |
| Reduced motion, section link, reload in same tab | intro not shown |
| Click / key / wheel | intro ends |
| Image blocked, GLB blocked, no WebGL | site usable |
| React StrictMode (dev server) | one overlay, no errors |
| Full-page screenshot vs previous build (reduced motion, 1440 and 390) | pixel-identical |

## Cost and limits
- Main JS bundle: about 91 kB to 121 kB gzipped (GSAP).
- Tested in headless Chromium with software WebGL, not on physical phones or Safari/Firefox.
  Smoothness should be judged on a real device.
- The Playwright scripts in `qa/` were not run. They load the page as a first visit, so their first
  interaction may be consumed by the intro; setting `sessionStorage['cb-intro-seen']` in them avoids that.
