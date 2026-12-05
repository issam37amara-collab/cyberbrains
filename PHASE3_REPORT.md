# Phase 3 report: Cyber Brains website

> **Deployment update:** hosting configuration (Cloudflare Pages + Render), the production Telegram-host hardening and the Node 22.12 requirement are
> documented in `DEPLOYMENT.md` and `DEPLOYMENT_PREPARATION_REPORT.md`. Where this report says "Node >= 22.9" or "no hosting provider chosen", those later documents supersede it.

Scope: Events, Statistics, Join (social links + membership form), Telegram delivery through a new backend, Footer,
navigation/CTA updates, accessibility, testing and documentation. Nothing from an additional phase was started.

**Honesty note.** Everything listed under "Tests" was executed, and the results are the real ones. Things that could not
be done in this environment are listed under "Known limitations" and "Remaining steps". In particular **no message was
ever sent to a real Telegram account**: that needs the owner's bot token, and the administrator pressing Start on the bot.

---

## 1. Summary of completed work

| Area | Result |
|---|---|
| Events section | Done. "Our Events" + professional empty state (orbit illustration, exact copy, links to the real social profiles). `src/data/events.ts` drives it; real events render automatically (cards, dates, location, image, optional Register link, upcoming/past). |
| Statistics section | Done. Honest empty state because no verified numbers were supplied. `src/data/statistics.ts` entries with `value: null` are never displayed; verified numbers get animated counters (once, on entering the viewport; static under reduced motion; screen readers get the final value). **No invented numbers anywhere.** |
| Join section | Done. "Your next idea starts here." + Instagram / Facebook / TikTok buttons (exact URLs supplied, new tab, `noopener noreferrer`, accessible labels) + the application form. |
| Membership form | Done. Exactly the 5 required fields; client + server validation; loading state; success only after backend confirmation; friendly error; values preserved on failure; cleared only after success; double-submit protection; honeypot; visible privacy notice. |
| Telegram integration | Done in code and verified end to end against a **local fake Telegram** (never the real one). |
| Backend | Done. New standalone Node.js + Express service in `server/`. |
| Footer | Done. Logo (static render, no extra WebGL), name, slogan, quick links, three social links, copyright with the current year computed dynamically. |
| Navigation / CTAs | Done. Events points to the real section; every Join Us button (desktop and mobile menu) goes to the Instagram profile via `club.joinUrl`; no placeholder anchors remain; Events no longer stays highlighted while viewing Statistics/Join. |
| Documentation | Done. README rewritten (setup, Telegram/BotFather, `/start`, chat id, credentials, tests, build, deploy, limitations). |
| Regression fix (extra) | A known keyboard-focus defect in the Members carousel from the previous phase was diagnosed and fixed (section 6). |

## 2. Files

### Created
- `server/package.json`, `server/package-lock.json`, `server/.env.example`
- `server/src/app.js`, `config.js`, `index.js`, `telegram.js`, `validation.js`
- `server/test/applications.test.js`
- `src/components/forms/MembershipApplicationForm.tsx`
- `src/components/sections/Events.tsx`, `Statistics.tsx`, `Join.tsx`, `Footer.tsx`
- `src/components/cards/EventCard.tsx`
- `src/components/ui/CountUp.tsx`, `SocialLinks.tsx`
- `src/data/events.ts`, `src/data/statistics.ts`
- `src/lib/applicationRules.ts`, `src/lib/submitApplication.ts`
- `.gitignore`, `.env.example`, `PHASE3_REPORT.md`
- `qa/fake-telegram.mjs`, `qa/phase3_tests.py`, `qa/phase3_populated_tests.py`, `qa/run-stack.sh`, `qa/run-populated.sh`

### Modified
- `src/App.tsx` (new sections, placeholders removed, Footer)
- `src/components/Navbar.tsx` (scroll-spy also tracks Statistics and Join)
- `src/components/members/MembersShowcase.tsx` (keyboard-focus fix only; no redesign)
- `src/components/ui/BrandIcons.tsx` (Instagram, Facebook, TikTok marks)
- `src/components/ui/EmptyState.tsx` (optional `children` slot, backwards compatible)
- `src/data/club.ts` (socials, slogan, `joinUrl`, section copy), `src/data/types.ts`
- `src/styles/index.css` (orbit animation, reduced-motion safe)
- `vite.config.ts` (`/api` proxy for dev and preview), `package.json` (scripts)
- `README.md`, `qa/members_showcase_tests.py`

Untouched: Hero, 3D logo, fluid background, About, Domains, Projects, member cards, member portfolio pages and assets.

## 3. Architecture decisions

* **No backend or hosting config existed**, so a small independent service was created in `server/`
  (Express 5 + express-rate-limit; plain ESM JavaScript; Node's built-in test runner; CORS hand-written to avoid a
  dependency). It has its own `package.json` and deploys separately. No hosting provider was chosen or assumed.
* **The frontend never contacts Telegram.** It calls `POST /api/membership-applications` on this site's API; only the
  backend knows the bot token and chat id. In dev/preview Vite proxies `/api` to `localhost:3001`; in production
  `VITE_API_BASE_URL` (a non-secret URL) points at the API.
* **No database**, deliberately: delivery to Telegram is the single destination (documented).
* **Testability:** the HTTP client used for Telegram is injected, and the API base URL can be overridden by an environment
  variable (test hook), so tests and browser E2E use a fake Telegram.
* **Duplicate protection** is server-side as well as in the browser: an identical application already delivered in the
  last 10 minutes is not sent twice, and a failed delivery is *not* remembered (the retry reaches Telegram).
* **Honeypot** field `website`: a filled honeypot returns a normal-looking success but sends nothing.
* **Joins:** `club.joinUrl` defaults to the Instagram profile (the first social link) and can be changed or set to
  `#apply` without touching components.
* **Statistics** show only explicitly verified values; derived counts (for example the number of member cards) were
  intentionally *not* used, because they would not be verified club totals.

## 4. Telegram integration

1. The student submits the form; the browser posts JSON to the backend.
2. The backend validates (types, trimming, limits, control/bidi characters stripped), applies origin / HTTPS / rate-limit /
   honeypot / duplicate checks.
3. It POSTs `{ chat_id, text, disable_web_page_preview }` to `https://api.telegram.org/bot<TOKEN>/sendMessage`
   with a 10 s timeout. **Plain text only; no `parse_mode`.**
4. Success requires **both** an HTTP 2xx **and** Telegram's `ok: true`. A 200 with `ok:false`, a non-JSON body, a 4xx/5xx,
   a timeout or a network error all become a failure.
5. Only then does the backend answer `{ "success": true, … }`, and only then does the UI show success.

The message uses the exact layout requested (rule lines, NEW MEMBERSHIP APPLICATION / CYBER BRAINS, Name, Age,
University, Specialty, Experience, "Source: Cyber Brains Website") with the real submitted values. The worst-case message
(all fields at their maximum length) is under Telegram's 4096-character limit (asserted by a test).

**Manual requirement:** the administrator must open the bot and press Start / send `/start`; the chat id comes from
`getUpdates` afterwards. Documented in README section 3.

## 5. Security measures

* Telegram token and chat id exist only in server environment variables (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`);
  no `VITE_` variable carries a secret.
* CORS: exact-origin allowlist from `FRONTEND_ORIGIN`; a wildcard is rejected; production does not allow the local dev
  origins; an unlisted origin gets 403 and no CORS header.
* HTTPS required in production (via `TRUST_PROXY` + `X-Forwarded-Proto`), HSTS header, `nosniff`, `no-store`, no `X-Powered-By`.
* Per-IP rate limit (default 5 / 15 min, configurable); request body limit (10 kb, 413); content-type check (415);
  malformed JSON (400); per-field length limits; type checks.
* Errors returned to the browser are generic: no Telegram error text, no stack traces, no token or chat id.
* Logs contain outcomes only (for example "delivery failed (telegram_403)"), never application contents, the token, or URLs.
* `.gitignore` excludes `.env` and variants (but not the `.example` files); verified in a real Git repo.

## 6. Environment variables

Backend: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `FRONTEND_ORIGIN`, `PORT`, `NODE_ENV`; optional `TRUST_PROXY`,
`REQUIRE_HTTPS`, `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`, `BODY_LIMIT`, `TELEGRAM_TIMEOUT_MS`,
`TELEGRAM_API_BASE_URL` (test hook only). Frontend: `VITE_API_BASE_URL` (public URL only). Templates: `server/.env.example`
and `.env.example`.

## 7. Commands executed (final tree)

```
npm run typecheck                      -> clean
npm run build                          -> built (index JS 291 kB / 91 kB gzip; lazy 3D chunk 937 kB / 252 kB gzip, unchanged)
npm run test:server                    -> 55 tests, 55 pass, 0 fail
qa/run-stack.sh qa/phase3_tests.py     -> run in chunks (see section 8)
qa/run-populated.sh equivalent         -> 14/14 (see section 8)
qa/members_showcase_tests.py (sections 1,2,3,4,kb)
```

## 8. Test results (all actually executed)

### Backend (Node test runner, Telegram mocked): 55/55
Valid application; each field missing; invalid ages (16 cases incl. 0, -1, 13, 101, 21.5, "21abc", null, true, [], {});
empty/whitespace fields; over-long inputs (each field) and exact-maximum acceptance; wrong types; control/bidi stripping
and inert markup; malformed JSON (400); oversized body (413); wrong content type (415); rate limiting (429, counts invalid
requests, blocked requests never reach Telegram); honeypot; duplicates and retry-after-failure; missing Telegram
environment (all variants, placeholders count as missing); Telegram rejection (403), HTTP 200 with `ok:false`, non-JSON
200, Telegram 429, network failure, hang/timeout; no leaks of token/chat id/Telegram text in responses or logs; logs contain
no application content; CORS allowed/refused/preflight; production CORS (no localhost, wildcard ignored); production HTTPS
requirement; security headers.
**Mutation check:** I deliberately broke three behaviours (ignoring Telegram's `ok` flag, the honeypot, the CORS allowlist);
the suite failed 2, 1 and 2 tests respectively, then returned to 55/55 after restoring.

### Browser tests on the real stack (Chromium; real frontend + real backend + local fake Telegram), final build
| Chunk | Result |
|---|---|
| Navigation + content (25) | **25/25**: unique ids, no broken anchors, no placeholder text, all five nav links land and become active, Events is the real section, no link highlighted on Join, Join Us (desktop and mobile) = Instagram in a new tab with `noopener noreferrer`, mobile menu closes and lands, Events/Statistics empty states with exact copy and no fake data/digits, three social links exact in Join/Events/Footer, footer content and current year, no extra WebGL canvas in the footer, About/Domains/Projects/Members intact |
| Form (40) | **40/40**: labels and exactly 5 fields (+ honeypot); privacy notice exact text, readable size; empty submit flags all 5 fields, focuses the first, sends nothing; age 13/101/0/-4/2.5/1e2 rejected; over-long name/experience rejected; keyboard Tab order and Enter-to-submit; **real E2E success** (one correctly formatted message in the fake private chat, trimmed values, no `parse_mode`, request payload exact, form empty only after success); loading state (disabled, "Sending…", spinner, `aria-busy`, fields locked); repeated submits during the request create 1 request and 1 message; Telegram 403 and 200-`ok:false` both give the friendly error, no success, values kept, nothing leaked; retry works after the problem is fixed; filled honeypot sends nothing; nine mocked backend responses (200, 500, 502, 503, 429, 400-with-field-errors, unreadable 200, `success:false`, network failure) each give the correct UI |
| Responsive / a11y / motion / regression (15) | **15/15**: no horizontal overflow at 320, 390, 768, 1024, 1440, 1920 (Events, Statistics, Join, Footer, form fit); mobile inputs >=16 px and tap targets >=44 px; reduced motion (orbit off, content visible, form works); visible focus on fields and social buttons; **3D logo live, still rendering after scrolling to Join and back and after resizing**; only the hero and fluid canvases exist; six member portfolio links intact and a click still opens the right portfolio |

### Populated Events + Statistics (throwaway fixture bundle in `/tmp`; real data files stay empty): 14/14
Events replace the empty state; Upcoming then Past grouping and ordering; formatted dates without timezone shift; badges and
locations; Register link only on upcoming events that have a URL (never on past, never without a URL); images only when
provided and loading; counters start at 0 off-screen, animate on entering the viewport and settle on 42 / 12+ / 7; a `null`
entry is hidden; screen readers get the final value; reduced motion shows final values at once; no overflow on mobile; no
console errors. (An earlier version of this check failed twice because of mistakes in my test selectors, not the app; both
were corrected and the rendered markup was confirmed visually.)

### Members carousel
After the keyboard fix: direction/speed 4/4 (left to right, 45.2 px/s mean, range 44.2-45.7); loop seam, 21-phase coverage
and real-time wrap pass; hover pause/resume and scroll-away pause pass; keyboard 4/4 (all six cards visible with a focus
ring, focus holds the carousel, Enter opens the portfolio, blur resumes); manual controls 7/7 on two reruns ("Next" moved
exactly 306.0 px = one card; no drift while paused). **One intermittent miss:** in a third run, "stays still while
user-paused" failed once (about 1.5 px of drift before the first reading) and could not be reproduced in two reruns (0.00 px).
Likely the pause taking a frame to apply on a slow renderer; not proven. The previously-run Members sections for click-through,
tilt, touch, reduced motion, overflow and images were not re-run after the keyboard fix (the Phase 3 regression chunk did
re-verify card links and click-through).

### Security checks
* Frontend build **with fake secrets in the environment**: none of the token, chat id, `api.telegram.org`, `sendMessage`,
  `TELEGRAM_*` or any token-shaped string appears in `dist/` (11 text files scanned, run twice).
* No `VITE_` variable carries a secret. `.env`, `.env.local`, `.env.production`, `server/.env*` are ignored by Git; the two
  `.env.example` files are tracked. Only those two `.env.example` files exist in the tree.
* No token-shaped strings in source. Production CORS and error-message leakage are covered by the backend tests above.

## 9. Fix to the Members carousel (keyboard focus)

*Symptom:* tabbing to a card could leave it off-screen. *Cause:* after the reveal slide the loop was re-synced to the
equivalent phase, which showed the identical **copy** while the focused real card sat about 1,256 px off-screen. *Fix:* the
slide is held while a card has focus and released (visually identically) on blur; plus a watchdog that forces a slide to
its end state if the browser never starts it (observed: an animation stuck `pending`, which would have left the carousel
stuck). No visual redesign.

## 10. Known limitations

* Not verified against the **real** Telegram: needs the owner's bot token and the administrator pressing Start. Until then
  the live form shows its error state (it never fakes success).
* Telegram is the only destination; no application archive.
* Rate limiting and duplicate protection are in memory (reset on restart, not shared across instances).
* Honeypot + rate limit stop casual spam only; add a CAPTCHA if abuse appears.
* Performance was measured only on a one-core software renderer; no real-device or real-GPU profiling. All browser tests ran
  in headless Chromium; no real phone or screen reader was used.
* `qa/phase2_tests.py` is from an earlier phase and still asserts the old members empty state; it is superseded by the Phase 3
  and members suites.
* The member portfolio pages are bundled under `public/portfolios/` (about 5 MB) with Google Fonts loaded by those pages themselves.
* The lazy 3D chunk is still large (937 kB / 252 kB gzip) and loads after the page is idle (unchanged from earlier phases).

## 11. Remaining deployment steps (manual)

1. Create the bot with @BotFather; the administrator presses **Start** on it; fetch the chat id (README section 3).
2. Deploy `server/` to a Node >= 22.9 host over HTTPS with `NODE_ENV=production`, the two Telegram secrets,
   `FRONTEND_ORIGIN=<real site origin>` and `TRUST_PROXY=1`.
3. Build the frontend with `VITE_API_BASE_URL=<API origin>` and publish `dist/`.
4. Check `<api>/api/health`, then send one real application from the live site and confirm it arrives in Telegram.
5. Fill `src/data/events.ts` and `src/data/statistics.ts` when real information exists.
