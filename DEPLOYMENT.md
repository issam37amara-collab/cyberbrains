# Deploying Cyber Brains (Cloudflare Pages + Render, $0)

This is the exact, ordered procedure for putting the website online with **free tiers only**:

| Part | Host | What is deployed |
|---|---|---|
| Frontend | **Cloudflare Pages** | The React + Vite site, built from the **repository root** (`dist/`) |
| Backend | **Render Web Service** | The Express API in `server/` (validates applications, sends them to your private Telegram chat) |
| Notifications | **Telegram Bot API** | Called **only by the backend**, only at `https://api.telegram.org` |

```
Visitor ──▶ Cloudflare Pages (static site)
   │
   └─ submits the form ──▶ Render API  POST /api/membership-applications
                              │  1. checks Origin against FRONTEND_ORIGIN (CORS)
                              │  2. validates the application
                              └─ 3. sends it to your private Telegram chat ──▶ 4. answers the browser
```

There is no database and nothing else to host. The Telegram chat is the record of applications.

> **Nothing in this repository has been deployed.** The steps below are performed by you in the Cloudflare, Render and
> GitHub dashboards. Dashboard wording changes over time; if a label differs slightly, look for the closest equivalent.

---

## 0. What you need first

* A GitHub account and the existing repository for this project.
* Your working Telegram **bot token** and **private admin chat id** (see `README.md` section 3 if you need to look them up again).
  Keep them out of chats, screenshots and Git.
* **Node.js 22.12 or newer** locally if you want to run the tests (`node -v`). Vite 8 requires `^20.19.0 || >=22.12.0` and the
  API uses Node's built-in `--env-file-if-exists` and test runner, so **22.12+ is the shared requirement** for the whole project.

---

## A. GitHub preparation

The repository **must contain**:

* the frontend source (`src/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig*.json`)
* the backend source (`server/src/`, `server/test/`)
* **both** package manifests **and both lockfiles**: `package.json`, `package-lock.json`, `server/package.json`, `server/package-lock.json`
  (the build commands use `npm ci`, which requires the lockfile)
* `README.md`, `DEPLOYMENT.md`, `PHASE3_REPORT.md`, `DEPLOYMENT_PREPARATION_REPORT.md`
* `.env.example`, `server/.env.example`, `.gitignore`, `.node-version`, `render.yaml`

It **must NOT contain**: `node_modules/`, `dist/`, a nested `.git/` folder, `.env`, `server/.env`, Telegram
credentials, or any other secret. `.gitignore` already excludes all of these.

Before the first push, check:

```bash
git status --short                       # no .env, node_modules or dist in the list
git check-ignore -v .env server/.env     # both must be reported as ignored
git ls-files | grep -E '(^|/)\.env($|\.)' # must print only .env.example and server/.env.example
git ls-files | grep -i -E 'bot[0-9]+:|TELEGRAM_BOT_TOKEN=[0-9]'   # must print nothing
```

Then push to your production branch (normally `main`):

```bash
git add -A && git commit -m "Prepare production deployment" && git push origin main
```

> If a token was ever committed, **revoke it** in @BotFather (`/revoke`), use the new one, and treat the old one as public.
> Deleting the file in a later commit does not remove it from Git history.

---

## B. Deploy the backend to Render (do this first)

1. Create an account at <https://render.com> (sign in with GitHub for the simplest repository access).
2. In the dashboard choose **New → Web Service**.
3. Choose **Build and deploy from a Git repository**, and authorise Render to read your GitHub account/repository when asked.
4. **Select your Cyber Brains repository.**
5. Fill the form:

   | Field | Value |
   |---|---|
   | Name | `cyber-brains-api` (any name; it becomes `<name>.onrender.com`) |
   | Language / Runtime | **Node** |
   | Branch | `main` (your production branch) |
   | **Root Directory** | **`server`** |
   | **Build Command** | **`npm ci`** |
   | **Start Command** | **`npm start`** |
   | Instance type | **Free** |

6. Open **Advanced** and set **Health Check Path** to **`/api/health`**.
7. Add these **environment variables** (Environment section of the form, or later under the service's **Environment** tab):

   | Key | Value | Secret? |
   |---|---|---|
   | `NODE_ENV` | `production` | no |
   | `NODE_VERSION` | `22` (any 22.x ≥ 22.12; if Render rejects a bare major, use an exact version such as `22.12.0` or newer) | no |
   | `TRUST_PROXY` | `1` | no |
   | `TELEGRAM_BOT_TOKEN` | your bot token | **yes** |
   | `TELEGRAM_ADMIN_CHAT_ID` | your private chat id | **yes** |
   | `FRONTEND_ORIGIN` | leave empty for now (you get the real value in step D), or a temporary `https://placeholder.invalid` if the form insists on a value | no |

   Do **not** set `PORT` (Render provides it) and do **not** set `TELEGRAM_API_BASE_URL` (it is a test hook and is ignored in production).
8. Click **Create Web Service** (Deploy). Auto-deploy on every push to the branch is on by default.
9. Wait until the deploy log ends with the service being **Live**. The log should contain lines like
   `[api] listening on 0.0.0.0:10000 (production), telegram configured` and **no** line saying
   `TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_CHAT_ID are missing`.
   (`[config] FRONTEND_ORIGIN is not set` is expected until step D.)
10. Test the health check in a browser or terminal:

    ```bash
    curl -i https://<your-service>.onrender.com/api/health
    # HTTP/2 200   {"ok":true}
    ```

    The first request after the service has been idle can take about a minute (see section F).
11. **Record the backend URL**, e.g. `https://cyber-brains-api.onrender.com` (the origin only: no path, no trailing slash).

**Alternative: Blueprint.** `render.yaml` in the repository root describes the same service. In Render choose **New → Blueprint**,
select the repository, and Render asks you for the three `sync: false` values (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`,
`FRONTEND_ORIGIN`). The secrets are never stored in the file.

---

## C. Deploy the frontend to Cloudflare Pages

1. Create a free account at <https://dash.cloudflare.com>.
2. Open **Workers & Pages**.
3. **Create application**, then choose the **Pages** tab and **Connect to Git** (Cloudflare's screen may also promote Workers; this project
   is a Pages project and needs no Worker).
4. Authorise GitHub and **select the same repository**, then **Begin setup**.
5. Configure the build:

   | Field | Value |
   |---|---|
   | Project name | e.g. `cyber-brains` (this becomes `https://<project-name>.pages.dev`) |
   | Production branch | `main` |
   | **Framework preset** | **Vite** |
   | **Root directory** | **`/`** (leave empty / repository root) |
   | **Build command** | **`npm run build`** |
   | **Build output directory** | **`dist`** |

6. Under **Environment variables** add, for the **Production** environment:

   | Variable | Value |
   |---|---|
   | `VITE_API_BASE_URL` | the Render origin from step B.11, e.g. `https://cyber-brains-api.onrender.com` |

   No path, no trailing slash. The site then calls `https://cyber-brains-api.onrender.com/api/membership-applications`.
   Do **not** add any Telegram variable here; Vite would publish it to every visitor.
   If the build log shows a Node version older than 22.12, also add `NODE_VERSION` = `22` (the repository contains `.node-version`).
7. Click **Save and Deploy**.
8. When the build finishes, open the project and **record the final URL**, e.g. `https://cyber-brains.pages.dev`.
   If the name was already taken Cloudflare adds a suffix: always copy the real URL from the dashboard, do not guess it.

**Important: `VITE_API_BASE_URL` is a build-time variable.** Vite writes its value into the JavaScript during the build. Changing it
in the dashboard does nothing until you start a **new deployment** (Deployments → the latest one → **Retry deployment**, or push a commit).

**Routing.** The site is a single page with in-page anchors and static member portfolio pages under `/portfolios/…`. Cloudflare Pages
serves `index.html` for any path that is not a file as long as the project has **no top-level `404.html`**, so refreshing or
opening a URL directly works with no extra file. Therefore **no `_redirects` file is included** (a catch-all rewrite there would be
applied even when a real file exists and could shadow the portfolio pages). Do not add a `404.html`, or Pages stops behaving as a SPA.
Cloudflare also redirects `/portfolios/<id>/index.html` to `/portfolios/<id>/`; the member cards keep working.

---

## D. Connect the two services (this order avoids CORS errors)

The two services need each other's address, and each address is only known after that service exists. That is why the order is
**Render → Cloudflare → back to Render**:

1. Render created first → you now know the API origin → it goes into Cloudflare's `VITE_API_BASE_URL` (step C.6).
2. Cloudflare created second → you now know the site origin → it goes into Render's `FRONTEND_ORIGIN` (below).

Now finish the loop:

1. In Render open your service → **Environment**.
2. Set **`FRONTEND_ORIGIN`** to the **exact** Cloudflare Pages origin, for example `https://cyber-brains.pages.dev`
   (scheme + host only: `https://`, no path, no wildcard; a trailing slash is tolerated and removed).
   Several origins may be listed, comma-separated (for example a custom domain later).
3. **Save changes.** Render redeploys/restarts the service so the new value is used. Wait for **Live**.
4. In Cloudflare confirm **`VITE_API_BASE_URL`** equals the Render origin. If you changed it after the first build, trigger a new
   deployment (see the note above).
5. Check CORS from a terminal (replace both URLs):

   ```bash
   curl -i -X OPTIONS https://<api>.onrender.com/api/membership-applications \
     -H "Origin: https://<site>.pages.dev" -H "Access-Control-Request-Method: POST"
   # expect: HTTP 204 and  access-control-allow-origin: https://<site>.pages.dev

   curl -i -X OPTIONS https://<api>.onrender.com/api/membership-applications \
     -H "Origin: https://evil.example" -H "Access-Control-Request-Method: POST"
   # expect: HTTP 403 and NO access-control-allow-origin header
   ```

**How the CORS rules work** (so you can diagnose them): the API accepts a browser request only when its `Origin` header **exactly**
equals an entry of `FRONTEND_ORIGIN`. No wildcard is ever accepted, localhost origins are not allowed in production, and
anything else gets `403 Origin not allowed.`

**Common ways to get a CORS error:**

* `FRONTEND_ORIGIN` still empty or a placeholder (step D.2 not done or not saved/redeployed).
* A typo, `http://` instead of `https://`, or the wrong project suffix in `FRONTEND_ORIGIN`.
* **Cloudflare preview deployments** (`https://<hash>.<project>.pages.dev`) and branch URLs have *different* origins from the
  production URL, so the API rejects them by design. Test on the production URL, or add that exact preview origin to
  `FRONTEND_ORIGIN` temporarily (comma-separated). Wildcards are not supported.
* You added a custom domain to Cloudflare later: add it to `FRONTEND_ORIGIN` too.

---

## E. Automatic deployment from GitHub

* **Cloudflare Pages** builds and publishes automatically after every push to the **production branch** you selected (C.5). Pushes to other
  branches create *preview* deployments (see the CORS note above).
* **Render** redeploys automatically after every push to the connected branch while **Auto-Deploy** is enabled for the service
  (check it in the service's **Settings**; it is normally on by default). A push that only touches the frontend may or may not rebuild the API
  depending on Render's monorepo settings; either is harmless.
* **Verify the branch** in both dashboards (normally `main`). If your repository's default branch has another name, select that one in both places.
* Environment variable edits do not need a push: Render restarts the service; Cloudflare needs a **new deployment** for `VITE_` variables.

---

## F. Free hosting: what to expect (honestly)

Both services are used on their **free plans**; no paid upgrade is required for this project. Limits and behaviour change over time, so
this document intentionally quotes **no numbers**: read the current official pages.

* **Render free web services spin down after a period without traffic.** The first request after that has to wake the service up and
  Render's own FAQ describes this as taking about a minute. The membership form therefore waits up to **90 seconds** before reporting a failure,
  and the visitor sees the normal sending state meanwhile. Later requests are fast until the next idle period.
* Free instances have usage and resource limits, may be restarted by Render at any time, and carry **no uptime guarantee**.
* The API keeps its rate-limit and duplicate-protection memory **in RAM**: it resets whenever the service restarts or spins down. That is acceptable for this use.
* **Cloudflare Pages** gives you a free `*.pages.dev` subdomain. A **custom domain is optional and not needed**.
* If the API is down or asleep for longer than the form waits, the visitor sees the friendly error message (nothing is falsely reported as sent) and can retry.
  Applications are not queued: Telegram is the only destination.

Official, current information:

* Render free plan, spin-down and limits: <https://render.com/docs/free>
* Render Node.js version: <https://render.com/docs/node-version>
* Render Blueprint spec (`render.yaml`): <https://render.com/docs/blueprint-spec>
* Render health checks: <https://render.com/docs/health-checks>
* Cloudflare Pages limits: <https://developers.cloudflare.com/pages/platform/limits/>
* Cloudflare Pages build configuration: <https://developers.cloudflare.com/pages/configuration/build-configuration/>
* Cloudflare Pages Vite guide: <https://developers.cloudflare.com/pages/framework-guides/deploy-a-vite3-project/>
* Cloudflare Pages serving behaviour (SPA, 404): <https://developers.cloudflare.com/pages/configuration/serving-pages/>
* Cloudflare Pages preview deployments: <https://developers.cloudflare.com/pages/configuration/preview-deployments/>

---

## G. Deployment smoke-test checklist (run after both services are live)

Do these on the **production** URL (`https://<site>.pages.dev`), not a preview URL.

- [ ] 1. Open the Cloudflare Pages website.
- [ ] 2. The **3D logo** renders and moves (and the static fallback appears if WebGL is unavailable).
- [ ] 3. Desktop and mobile layout look right (resize the window or use a phone).
- [ ] 4. Navigate through **all sections** from the menu: Hero, About, Domains, Members, Projects, Events, Statistics, Join, Footer.
- [ ] 5. Open **each member portfolio** from the Members section (all six; they open under `/portfolios/…` and their images load).
- [ ] 6. Open the **Instagram, Facebook and TikTok** buttons: each opens the correct club profile in a new tab.
- [ ] 7. Submit an **invalid** application (empty fields, age 5, one-letter name).
- [ ] 8. Field-level validation messages appear and nothing is sent.
- [ ] 9. Submit one **valid** application. *This sends a real message to your real Telegram chat; it is the only step that does.*
      (If the API was asleep this first submission can take up to about a minute; wait for the result.)
- [ ] 10. The application **arrives in your private Telegram chat** (title `NEW MEMBERSHIP APPLICATION`, the five fields, `Source: Cyber Brains Website`),
      and the form shows the success message.
- [ ] 11. **Refresh** the page (also try a direct URL such as `https://<site>.pages.dev/portfolios/<member-id>/`): it still loads.
- [ ] 12. Test the backend health endpoint: `https://<api>.onrender.com/api/health` shows `{"ok":true}`.
- [ ] 13. In the browser developer tools (Network tab) the form's request goes to `https://<api>.onrender.com/api/membership-applications`, status 200, and no request goes to `api.telegram.org`.
- [ ] 14. Rate-limit sanity check (optional but recommended, see "Client IP" below): from one device submit invalid forms until you get
      "Too many submissions"; a **different device on a different network** must still be able to submit.

### Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Form says it could not send; Network tab shows a CORS error / `403 Origin not allowed.` | `FRONTEND_ORIGIN` on Render is missing, mistyped, or not the exact production origin (section D). Fix it, wait for the redeploy. |
| Form fails instantly; request goes to the Cloudflare site itself (`/api/...` on `pages.dev`) or returns HTML | `VITE_API_BASE_URL` was empty/missing **when the site was built**. Set it, then trigger a new Cloudflare deployment. |
| Request goes to `…onrender.com/api/api/membership-applications` or similar | `VITE_API_BASE_URL` contains a path. Use the origin only. Rebuild. |
| `403 HTTPS is required.` | `TRUST_PROXY=1` is missing on Render (the API cannot see that the connection was HTTPS). Set it. |
| `503 Unable to submit the application.` | `TELEGRAM_BOT_TOKEN` / `TELEGRAM_ADMIN_CHAT_ID` missing or still placeholders on Render. Check the service logs for the `[config]` warning. |
| `502 Unable to submit the application.` | Telegram refused or was unreachable: wrong token or chat id, or you never pressed **Start** on the bot. Logs show only a short reason such as `telegram_403`. |
| `429 Too many submissions` | The per-IP limit (default 5 per 15 minutes) was reached. Wait, or see "Client IP" below if different visitors are affected. |
| First submission after a quiet period is very slow | Render free service waking up (section F). |
| The change you made on Render has no effect | The service has not finished redeploying: check **Events/Logs**. |
| Changed `VITE_API_BASE_URL` but nothing changed | Build-time variable: trigger a new Cloudflare deployment. |

---

## H. Security notes

* The Telegram token and chat id exist **only** in Render's environment. They are not in `VITE_` variables, React code, Git, or the public build output
  (`npm run verify:dist` scans the build for token-shaped strings, `api.telegram.org`, and `TELEGRAM_` names).
* In production the API **always** calls `https://api.telegram.org`. `TELEGRAM_API_BASE_URL` (a hook for the local fake Telegram used in automated tests) is **ignored**
  when `NODE_ENV=production` or when running on Render (`RENDER=true`), so no environment variable can redirect the token to another host.
* Logs record outcomes only: never the token, the Telegram URL, or application contents.
* HTTPS is required for submissions in production (`REQUIRE_HTTPS` defaults to true there). Render also serves the site over HTTPS.
* **Client IP / `TRUST_PROXY=1`.** Express trusts only the **one** nearest proxy hop, so a visitor cannot invent their own IP by sending
  an `X-Forwarded-For` header. If the real number of proxy hops in front of the service is higher than 1, the limiter would see a
  proxy address instead of the visitor; the failure mode is a *shared* counter (visitors limited too early), not a bypass. Check item 14
  of the smoke test. If it fails, raise `RATE_LIMIT_MAX` or consult Render's documentation on client IPs before changing `TRUST_PROXY`.
  This could not be verified without a live Render service.
* If the bot token is ever exposed, send `/revoke` to @BotFather, then update `TELEGRAM_BOT_TOKEN` on Render.
