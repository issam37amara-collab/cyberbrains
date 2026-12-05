# Deployment preparation report: Cyber Brains

Scope: prepare the existing, approved project for **Cloudflare Pages (frontend) + Render (backend) + Telegram**, free tiers only.
This is configuration, security and documentation work. No section of the website was redesigned or changed.

**Honesty note.** The project is **not deployed**. Nothing was sent to any real Telegram account, and no Render or Cloudflare account was
touched. Everything under "Tests executed" was really run; things that could not be run here are listed in "Not verified".

---

## 1. Findings from inspecting the project

| Area | Finding | Consequence |
|---|---|---|
| Architecture | Two independent packages: Vite frontend at the root, Express API in `server/`. No router (single page + static member portfolio pages under `public/portfolios/`). | Deploys separately; no SPA rewrite file needed (see 5). |
| `server/src/config.js` | **`TELEGRAM_API_BASE_URL` was honoured in every environment**, including `NODE_ENV=production`. Confirmed by running the original file: production returned `http://evil.example`. | Real security flaw: a mistaken/hostile environment value would send the bot token to another host. **Fixed.** |
| Node version | Root had no `engines`; server said `>=22.9`; Vite 8.3.8 requires `^20.19.0 \|\| >=22.12.0` (checked in `node_modules`). | Unified on **>=22.12.0**. |
| Listening | `app.listen(port)` without a host. | Production now binds `0.0.0.0` explicitly (Render requirement). |
| Proxy | `TRUST_PROXY` already supported and numeric; without it HTTPS detection fails behind Render and every submission would get 403. | Kept; added a startup warning when production lacks it. |
| CORS | Exact-origin allowlist already existed, trailing slash stripped, no wildcard, dev origins removed in production. | Kept; made origin parsing stricter (see 3). |
| Health | `GET /api/health` already returned `{"ok":true}`. | Unchanged; now covered by production tests. |
| Frontend API URL | `submitApplication.ts` already used `VITE_API_BASE_URL` with an empty default. | Logic moved into a tiny testable helper, behaviour unchanged. |
| Form timeout | The browser gave up after **20 s**. Render's own FAQ says an idle free service takes **about a minute** to wake. | The first submission after idle would have shown a false failure. Raised to **90 s** (see 3). |
| `.gitignore` | Already ignored `.env*` (keeping the `.example` files), `node_modules`, `dist`. | Small additions only. |

---

## 2. What changed, and why

### Backend (`server/`)

| File | Change | Why |
|---|---|---|
| `src/config.js` | In production, `telegram.apiBase` is **always** `https://api.telegram.org`; `TELEGRAM_API_BASE_URL` is ignored (with a warning that never echoes the value). Outside production the override still works. | Prevent redirecting the token. Keeps the fake Telegram for automated tests. |
| `src/config.js` | Production = `NODE_ENV` equals `production` **case/space-insensitively**, **or** `RENDER=true` (set by Render itself). | A forgotten or mistyped `NODE_ENV` on Render can no longer silently enable development behaviour (localhost CORS origins, no HTTPS requirement, Telegram override). |
| `src/config.js` | `FRONTEND_ORIGIN` entries are parsed with `URL`: lower-cased host, default port and trailing slash removed, path/query dropped with a warning, invalid values and wildcards ignored. | Matches exactly what browsers send in `Origin`; catches typos such as a missing `https://`. Still an exact allowlist, never `*`. |
| `src/config.js` | New `host` setting: `0.0.0.0` in production (override with `HOST`), Node default in development. | Render requires binding to all interfaces; development exposure is unchanged. |
| `src/config.js` | Warning when production has HTTPS enforcement but no `TRUST_PROXY`. | That misconfiguration makes every submission fail with 403. |
| `src/index.js` | Uses `config.host` when set. Port still comes from `process.env.PORT`. | See above. |
| `package.json` / lock | `engines.node` `>=22.12.0`. | Shared Node requirement. |
| `.env.example` | Rewritten for production vs development, `TRUST_PROXY` marked required on Render, `TELEGRAM_API_BASE_URL` marked test-only and ignored in production. | Documentation. |
| `test/deployment.test.js` | **20 new tests** (see 4). | Regression protection. |

Unchanged: `app.js`, `telegram.js`, `validation.js`, the Telegram message format, the rate limiter, the duplicate protection, the honeypot, the
`/api/health` response, the existing 55 tests.

### Frontend

| File | Change | Why |
|---|---|---|
| `src/lib/apiUrl.ts` (new) | `buildApplicationEndpoint(base)`: trims, removes trailing slashes, appends `/api/membership-applications`. | Single, testable place for URL construction. Empty base keeps the relative URL used with the Vite dev proxy. |
| `src/lib/submitApplication.ts` | Uses the helper; request timeout `20_000` → `90_000` ms. **Nothing else.** | Free Render cold start. This is a judgment call: revert the constant if you prefer a shorter wait. |
| `package.json` / lock | `engines.node` `>=22.12.0`; scripts `test:frontend`, `verify:dist`, `test`. | Node requirement; verification tooling. |
| `scripts/verify-dist.mjs` (new) | Scans `dist/` for token-shaped strings, `api.telegram.org`, `TELEGRAM_` names, `.env` files; optionally the literal secrets from the environment and the expected API base. | "No secret in the frontend build" check. |
| `test/apiUrl.test.ts` (new) | 4 tests for URL construction. | Required check. |
| `.node-version` (new) | `22` | Tells Cloudflare Pages which Node to use. |
| `vite.config.ts` | **Unchanged** (the dev/preview `/api` proxy stays; it is irrelevant to the production build). | Requirement: keep local behaviour. |

No React component, style, asset, data file or portfolio page was touched.

### Configuration and documentation

`render.yaml` (new), `.env.example`, `server/.env.example`, `.gitignore` (adds `.wrangler/`, `.dev.vars`, `cyber-brains-*.zip`),
`README.md` (Node 22.12, env tables, new commands, deployment section), `DEPLOYMENT.md` (new, exact steps), this report, and a pointer note in `PHASE3_REPORT.md`.

---

## 3. Configuration summary

### Cloudflare Pages
Framework preset **Vite**; root directory **`/`**; build command **`npm run build`** (`tsc -b && vite build`); output directory **`dist`**;
production branch `main`; variable **`VITE_API_BASE_URL`** = the Render origin (build time; a new deployment is required after changing it).
No Workers/Functions. **No `_redirects` file:** Cloudflare's documentation states Pages serves the SPA fallback automatically when there is no top-level
`404.html`, and that `_redirects` rules are applied even when a real file matches (and lists status-200 rewrites as unsupported), so a catch-all rule could shadow the
portfolio pages. Cloudflare also redirects `/portfolios/<id>/index.html` to `/portfolios/<id>/`, which the member cards tolerate.

### Render
Web Service, runtime Node, **Root Directory `server`**, build **`npm ci`**, start **`npm start`**, health check **`/api/health`**, Free instance.
Environment: `NODE_ENV=production`, `TRUST_PROXY=1`, `NODE_VERSION=22`, secrets `TELEGRAM_BOT_TOKEN` and `TELEGRAM_ADMIN_CHAT_ID`, and
`FRONTEND_ORIGIN` (the exact Pages origin). `PORT` is supplied by Render and read from `process.env.PORT`. `render.yaml` encodes the same,
with `sync: false` for the three values that must be entered in the dashboard.

### API communication
Browser on `https://<site>.pages.dev` → `POST https://<api>.onrender.com/api/membership-applications` → CORS check → validation → Telegram `sendMessage`
to `https://api.telegram.org` (backend only) → JSON result → form shows success or the friendly error. Success is reported only after Telegram accepted the message.

### Production CORS
Exact allowlist from `FRONTEND_ORIGIN` (comma-separated), no wildcard, no localhost origins in production, `OPTIONS` preflight answered with 204,
anything else gets 403 and no CORS header. Cloudflare **preview** URLs are different origins and are rejected unless added explicitly (documented).

### Telegram secret handling
Token and chat id exist only in Render's environment. Not in React, `VITE_` variables, Git or `dist/`. Production cannot change the Telegram host.
Logs contain outcomes only; tests assert the token, chat id and application contents never appear in logs, warnings or responses.

### Node.js
**>=22.12.0** everywhere (root and server `engines`, `.node-version`, README, DEPLOYMENT). Installed Vite engine range confirmed as `^20.19.0 || >=22.12.0`.

---

## 4. Tests actually executed

Environment: Node v22.23.5, npm 10.9.9, clean `npm ci` of both packages (0 vulnerabilities reported).

| Check | Result |
|---|---|
| `npm ci` (root) and `npm ci` (server) | pass |
| `npm run typecheck` | pass, no errors |
| `npm run build` (with and without `VITE_API_BASE_URL`) | pass (the existing large-chunk warning for the Three.js scene is unchanged) |
| `npm run test:frontend` | **4 / 4 pass** (empty base → relative URL; Render origin → full URL; trailing slash / whitespace; path constant) |
| `npm run test:server` | **75 / 75 pass** (55 existing + 20 new), 0 fail |
| Original `config.js` under production with an override | reproduced the flaw (`http://evil.example`); new code returns `https://api.telegram.org` |
| `EXPECT_API_BASE=… npm run verify:dist` after a build with a fake Render origin | pass: origin and `/api/membership-applications` present in the bundle, no secrets |
| `verify:dist` negative tests | a planted token-shaped string **and** a planted `.env` in `dist/` were both detected (exit 1) |
| Live production-mode server (`npm start`, `NODE_ENV=production`, `TRUST_PROXY=1`, `PORT=10000`, no Telegram variables) via curl | health 200 `{"ok":true}` over plain HTTP; preflight from the Pages origin 204 with the right header; preflight from `evil.example` and from `localhost` 403; POST without HTTPS 403; POST with valid proxy header + invalid body 400; valid body without credentials **503 generic**; startup log showed `0.0.0.0:10000 (production)` |
| Start with only `RENDER=true` | treated as production (no dev origins, HTTPS required, warnings for missing settings) |
| QA harness path (`qa/fake-telegram.mjs` + development API with `TELEGRAM_API_BASE_URL`) via curl | still works: 200 and delivered to the local fake |
| Git ignore check in a throw-away repo | `.env`, `server/.env`, `.env.production`, `server/.env.local`, `.dev.vars`, `dist/`, both `node_modules/` ignored; both `.env.example` files, lockfiles, `render.yaml`, `.node-version` trackable; no token-shaped string in tracked files |

The 20 new server tests cover: production ignoring `TELEGRAM_API_BASE_URL` (config level and end-to-end URL recorded, several hostile values), case/space-insensitive
`NODE_ENV`, `RENDER=true`, development override kept (including a real HTTP fake Telegram server received the call), missing credentials → 503 in production with
health still 200, exact-origin CORS (POST and preflight), rejection of look-alike origins (`http://`, subdomain, suffix, other port, `null`, localhost), origin
normalisation and bad values, unset `FRONTEND_ORIGIN`, HTTPS enforcement, no trust of a forwarded header without `TRUST_PROXY`, rate limiting that ignores spoofed
left-hand `X-Forwarded-For` entries, host/port handling, health body leaking nothing, and no secret in warnings or logs.

### Not verified (could not be done here)

* **Browser E2E (Playwright suites in `qa/`)**: Playwright is not installed in this environment and its browser download host is not reachable, so those suites were **not run**.
  Only the HTTP-level path of the harness was exercised (above). The only frontend code changes are the URL helper and the timeout constant.
* **Anything on real Render or Cloudflare**: platform defaults, whether a bare `22` is accepted for `NODE_VERSION` / `.node-version` (if not, use an exact 22.x ≥ 22.12), build duration, cold-start time.
* **Client IP behind Render** with `TRUST_PROXY=1`. Public forum reports about Render and `X-Forwarded-For` conflict with each other, and I found no official statement of the hop count.
  `1` (the value you asked for) cannot be spoofed; if Render adds more hops the failure is a shared rate-limit counter, not a bypass. Smoke-test item 14 checks this.
* **Real Telegram delivery** (deliberately not tested; smoke-test item 10 does it once, by you).
* Viewing the site in a browser after the changes: not done; the build output and every non-test source file other than the two frontend files above are unchanged.

---

## 5. Remaining manual steps (yours)

1. Push the project to GitHub (checks in `DEPLOYMENT.md`, section A).
2. Deploy the backend on Render and record its URL (section B).
3. Deploy the frontend on Cloudflare Pages with `VITE_API_BASE_URL` and record its URL (section C).
4. Set `FRONTEND_ORIGIN` on Render to the exact Pages origin and wait for the redeploy (section D).
5. Run the smoke-test checklist (section G), including one real application and the rate-limit check.
6. Confirm the production branch and auto-deploy in both dashboards (section E).

## 6. Decisions worth your review

* **Form timeout 20 s → 90 s** (the only visible-behaviour change in the frontend, driven by Render's free-plan cold start).
* **`RENDER=true` counts as production** (extra safety net; delete the `|| env.RENDER === 'true'` clause if you do not want it).
* **No `_redirects` file** and no `404.html` (see 3).
* **`NODE_VERSION=22`** as a major-only value on Render and in `.node-version` rather than an exact patch, so security patch releases are picked up.

I have stopped here and will wait for your review before changing anything else.
