# Cyber Brains: official club website

The website of **Cyber Brains**, a university technology club. A dark, futuristic single-page site with a live 3D
logo, a moving portfolio showcase of the club's members, and a **membership application form that delivers each
application to the administrator's private Telegram chat**.

| Part | What it is |
|---|---|
| **Frontend** (`/`) | React 19, TypeScript, Vite, Tailwind CSS 4, Lucide, Three.js / React Three Fiber (3D logo) |
| **Backend** (`/server`) | A small, independent Node.js + Express API. It validates applications and sends them to Telegram. Its own `package.json`, deployable separately. |

Sections: Hero (3D logo) → About → Domains → Members (moving portfolio showcase) → Projects → Events → Statistics →
Join (social links + application form) → Footer.

---

## 1. Quick start (local development)

Requirements: **Node.js 22.12 or newer** for the whole project (Vite 8 needs `^20.19.0 || >=22.12.0`; the backend uses Node's built-in
`--env-file-if-exists` and test runner). `.node-version` and the `engines` fields in both `package.json` files document this.

```bash
# 1. install both packages (frontend + server)
npm run setup

# 2. configure the backend (see section 3 for how to get the values)
cp server/.env.example server/.env
#    then edit server/.env  (TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID)

# 3. run, in two terminals
npm run server:dev      # API on http://localhost:3001
npm run dev             # website on http://localhost:5173
```

In development the Vite dev server (and `vite preview`) **proxies `/api` to `http://localhost:3001`**, so the form
works with no extra configuration and no CORS setup. Without Telegram credentials the site still works; submitting the
form shows the friendly error (the API answers 503) and nothing is claimed as sent.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Frontend dev server (port 5173) |
| `npm run typecheck` | TypeScript check of the frontend |
| `npm run build` | Production build of the frontend into `dist/` |
| `npm run preview` | Serve the production build (port 4173, also proxies `/api`) |
| `npm run server` / `npm run server:dev` | Start the API / start it with auto-reload |
| `npm run test:server` | Backend test suite (Telegram is mocked) |
| `npm run test:frontend` | Frontend unit test (API URL construction) |
| `npm test` | Both of the above |
| `npm run verify:dist` | After `npm run build`: scans `dist/` for Telegram secrets / token-shaped strings |

---

## 2. Environment variables

### Backend (`server/.env`, **never commit it**)

| Variable | Required | Meaning |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | **yes** | Bot token from @BotFather. Server-side only. |
| `TELEGRAM_ADMIN_CHAT_ID` | **yes** | Chat id of the administrator's **private** chat with the bot. |
| `FRONTEND_ORIGIN` | **yes in production** | The website's exact origin(s), comma-separated, e.g. `https://cyberbrains.example`. No wildcards: `*` is ignored. In development the local Vite origins are allowed automatically. |
| `PORT` | no (3001) | Port to listen on. Render injects it: do not set it there. |
| `NODE_ENV` | **yes in production** | Set `production` (enables the HTTPS requirement, removes the dev origins, and forces the real Telegram host). On Render the server also treats `RENDER=true` as production. |
| `TRUST_PROXY` | behind a proxy | Number of reverse proxies in front of the API (usually `1`). Needed so rate limiting sees the real client IP and HTTPS is detected behind a TLS-terminating proxy. |
| `REQUIRE_HTTPS` | no | Defaults to `true` in production: plain-HTTP submissions are refused. |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | no | Submissions per IP per window. Default **5 per 15 minutes**. |
| `BODY_LIMIT` | no | Largest request body. Default `10kb`. |
| `TELEGRAM_TIMEOUT_MS` | no | Telegram request timeout. Default 10000. |
| `TELEGRAM_API_BASE_URL` | no | **Test hook only** (points at a fake Telegram in development and automated tests). **Ignored in production**: production always uses `https://api.telegram.org`. |
| `HOST` | no | Interface to bind. Defaults to `0.0.0.0` in production (required by Render) and to Node's default in development. |

### Frontend (`.env`, optional; these values are PUBLIC)

| Variable | Meaning |
|---|---|
| `VITE_API_BASE_URL` | Origin of the deployed API, e.g. `https://cyber-brains-api.onrender.com` (no path, no trailing slash). **Leave empty in development** (the proxy is used). This is only a URL, never a secret. **Build-time variable:** after changing it on Cloudflare Pages a new deployment is required. |

> **Never** put the bot token or chat id in a `VITE_` variable or anywhere in `src/`. Anything beginning with `VITE_`
> is bundled into the public JavaScript. The frontend never talks to Telegram; it only calls this site's own API.

---

## 3. Telegram setup (the membership form's destination)

Applications are sent by the **backend** with the official Bot API
([`sendMessage`](https://core.telegram.org/bots/api#sendmessage)) to a **private one-to-one chat**, not a group.

### 3.1 Create the bot

1. In Telegram, open **@BotFather** and send `/newbot`.
2. Choose a display name and a username ending in `bot`.
3. BotFather replies with the **bot token** (looks like `123456789:AA...`). Treat it like a password.

### 3.2 Start the bot from the administrator's account (required)

A bot **cannot message anyone who has not started it**. The administrator must:

1. Open the new bot in Telegram (search its username, or use the `t.me/<bot_username>` link).
2. Press **Start** (or send `/start`).

Until this is done, Telegram rejects every message ("chat not found" / "Forbidden"), and the form will show its
error message (and will not claim success).

### 3.3 Get the private administrator chat id

1. After sending `/start` (3.2), open this address in a browser, replacing `<TOKEN>`:
   `https://api.telegram.org/bot<TOKEN>/getUpdates`
2. In the JSON find `"message":{"from":{...},"chat":{"id": 123456789, "type":"private" ...}}`.
   That **`chat.id`** is the value for `TELEGRAM_ADMIN_CHAT_ID`. For a private chat it is a positive number.
3. If the result is empty (`"result":[]`), send `/start` to the bot again and reload.

(Do not leave the token in browser history or shared screenshots. If it is ever exposed, revoke it with `/revoke` in
@BotFather and use the new one.)

### 3.4 Configure the credentials securely

* **Local:** put both values in `server/.env` (git-ignored).
* **Production:** set them as environment variables / secrets in your hosting dashboard. Do not commit them and do not
  put them in the frontend build.

### 3.5 What the administrator receives

```
━━━━━━━━━━━━━━━━━━━━
NEW MEMBERSHIP APPLICATION
CYBER BRAINS
━━━━━━━━━━━━━━━━━━━━

Name: …

Age: …

University: …

Specialty: …

Experience:
…

━━━━━━━━━━━━━━━━━━━━
Source: Cyber Brains Website
━━━━━━━━━━━━━━━━━━━━
```

Sent as plain text (no Markdown/HTML parse mode), so nothing an applicant types can be interpreted as formatting.

---

## 4. The API

`POST /api/membership-applications` with JSON `{ name, age, experience, university, specialty }`.
(`GET /api/health` returns `{ "ok": true }` for host health checks.)

| Status | Meaning |
|---|---|
| `200` `{ "success": true, "message": "Application submitted successfully." }` | Telegram **accepted** the message |
| `400` | Validation failed (field-level `errors`) or malformed JSON |
| `403` | Origin not allowed, or HTTPS required |
| `413` / `415` | Body too large / not `application/json` |
| `429` | Rate limit exceeded |
| `502` / `503` | Telegram rejected or was unreachable / Telegram not configured. Body: `{ "success": false, "message": "Unable to submit the application." }` |

Validation (server-side, mirrored in the browser): name 2–100 characters, age a whole number 14–100, university and
specialty 2–150, experience 2–1500 (beginners may simply write "none"). Text is trimmed; control and
bidirectional-override characters are stripped.

**Protections:** exact-origin CORS allowlist (never `*`), per-IP rate limit, request-size limit, a hidden honeypot field
(`website`: a filled honeypot is silently discarded and nothing is sent), duplicate protection (an identical application
already delivered in the last 10 minutes is not sent twice), HTTPS enforcement in production, no secrets or Telegram
error details ever returned to the browser, and logs that contain outcomes only, never application contents.

---

## 5. Tests

```bash
npm run typecheck && npm run build     # frontend
npm run test:frontend                  # frontend unit test (API URL construction)
npm run test:server                    # backend (75 tests, Telegram mocked, no network), incl. production-config regression tests
npm run build && npm run verify:dist   # no Telegram secrets or token-shaped strings in the public build
```

Browser tests (Playwright, real Chromium) live in `qa/`. They run the **real** frontend + **real** backend against a
local **fake Telegram** (`qa/fake-telegram.mjs`), so nothing ever reaches the real Telegram:

```bash
pip install playwright pillow && playwright install chromium
qa/run-stack.sh qa/phase3_tests.py        # navigation, content, form (success/loading/failure), responsive, regression
qa/run-populated.sh                       # Events/Statistics with temporary fixture data (restored automatically)
```

---

## 6. Editing the content (no code changes needed)

All editable content is in `src/data/`:

| File | Controls |
|---|---|
| `club.ts` | Club name, slogan, hero/About/section copy, **social links** (the three real profile URLs), and `joinUrl` (the destination of every "Join Us" button; defaults to Instagram) |
| `members.ts` | Members in the portfolio showcase: add one entry and a card + carousel slot appear (see the comment at the top of the file) |
| `projects.ts` | Projects (empty = "Projects are on the way") |
| `events.ts` | Events (empty = "Something exciting is on the horizon"). Supports title, description, date, location, image, optional registration URL, and `upcoming`/`past` |
| `statistics.ts` | Club numbers. **Set a value only when it is verified**: entries with `null` are never shown, and with none verified the section shows an honest empty state |
| `domains.ts` | The seven technology areas |

Member portfolio pages are hosted with the site under `public/portfolios/<id>/` (the card links to
`/portfolios/<id>/index.html`). A member who hosts elsewhere only needs their `portfolioUrl` changed to the full `https://` URL.

The static logo images are rendered from the real GLB: if `public/models/cyber-brains-logo.glb` or the lighting changes,
re-run `tools/render-poster.py` (see the header of that file).

---

## 7. Build and deploy

Target architecture (free tiers only): **frontend on Cloudflare Pages, backend on a Render Web Service**, Telegram as the delivery
destination. **Nothing has been deployed by this repository**: follow **[`DEPLOYMENT.md`](DEPLOYMENT.md)** for the exact, ordered dashboard steps,
the smoke-test checklist, and troubleshooting.

| | Cloudflare Pages (frontend) | Render Web Service (backend) |
|---|---|---|
| Source | repository root | Root Directory `server` |
| Framework / runtime | Vite preset | Node (22.12+) |
| Build command | `npm run build` | `npm ci` |
| Output / start | output directory `dist` | `npm start` |
| Health check | n/a | `/api/health` |
| Environment | `VITE_API_BASE_URL` (the Render origin; build time) | `NODE_ENV=production`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `FRONTEND_ORIGIN` (the exact Pages origin), `TRUST_PROXY=1` |

`render.yaml` is an optional Render Blueprint for the backend (secrets are entered in the dashboard, never in the file).
Cloudflare Pages needs no extra config file: the site is a single page and Pages serves `index.html` for unknown paths unless a
`404.html` exists (do not add one).

Local production-style build of the frontend: `VITE_API_BASE_URL=https://api.example npm run build` (output in `dist/`).
Local API start: `cd server && npm ci --omit=dev && npm start`.

Checklist (details in `DEPLOYMENT.md`):

1. Deploy the backend first and note its origin; deploy the frontend with `VITE_API_BASE_URL` set to it.
2. Put the exact Cloudflare Pages origin in Render's `FRONTEND_ORIGIN` (anything else gets `403 Origin not allowed.`, by design).
3. Keep `TRUST_PROXY=1` on Render so HTTPS and the client IP are detected correctly behind its proxy.
4. Verify `https://<api>/api/health` returns `{"ok":true}`, then submit one real application from the live site and confirm it arrives in Telegram.

---

## 8. Limitations and manual steps

* **Telegram is the only destination.** There is no database: applications that Telegram accepted are not archived anywhere
  else. Keep the Telegram chat as the record (or add storage later).
* The administrator **must press Start on the bot** (section 3.2) and the credentials must be configured (section 3.4) before
  applications can arrive. These are manual steps that code cannot do.
* The rate limiter and duplicate protection are **in memory**: they reset when the server restarts and are not shared between
  several server instances. That is fine for one instance; use a shared store if you scale out.
* On the **Render free plan** the API spins down when idle and needs about a minute to wake on the next request; the form waits up to 90 seconds
  for that. Free hosting has no uptime guarantee (see `DEPLOYMENT.md`, section F, for the official pages with the current limits).
* The honeypot and rate limit stop casual spam, not a determined attacker. Add a CAPTCHA if abuse appears.
* Events, Statistics, and Projects deliberately show empty states until the club supplies real data.
