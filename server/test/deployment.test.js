/**
 * Deployment / production-configuration regression tests (Render + Cloudflare Pages).
 * Nothing here ever reaches the network or the real Telegram: Telegram is always a recording fake `fetchImpl`,
 * or a throw-away local HTTP server (development mode only).
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createApp } from '../src/app.js'
import { loadConfig, TELEGRAM_PRODUCTION_API_BASE } from '../src/config.js'

const TOKEN = '123456:TEST-TOKEN-not-a-real-token'
const CHAT = '555000111'
const PAGES = 'https://cyber-brains.pages.dev'
const creds = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_ADMIN_CHAT_ID: CHAT, RATE_LIMIT_MAX: '1000' }
const prod = { ...creds, NODE_ENV: 'production', FRONTEND_ORIGIN: PAGES, TRUST_PROXY: '1' }
const https = { 'x-forwarded-proto': 'https' }
const valid = { name: 'Ahmed Benali', age: 21, university: 'University of Naama', specialty: 'Computer Science', experience: 'Web development, Python, and React.' }

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
function fakeTelegram() {
  const calls = []
  return { calls, fetchImpl: async (url, opts) => { calls.push({ url, body: JSON.parse(opts.body) }); return json(200, { ok: true, result: {} }) } }
}

async function boot(env, fetchImpl = fakeTelegram().fetchImpl) {
  const logs = []
  const config = loadConfig(env)
  const app = createApp({ config, fetchImpl, log: (m) => logs.push(m) })
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const url = `http://127.0.0.1:${server.address().port}`
  return {
    url, logs, config,
    close: () => new Promise((r) => server.close(r)),
    post: (body, headers = {}) => fetch(`${url}/api/membership-applications`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }),
    preflight: (origin) => fetch(`${url}/api/membership-applications`, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } }),
  }
}
const withServer = (env, tg, fn) => async () => {
  const s = await boot(env, tg?.fetchImpl)
  try { await fn(s) } finally { await s.close() }
}

/* ============================================================ Telegram host cannot be redirected in production */
test('production ignores TELEGRAM_API_BASE_URL: config always points at https://api.telegram.org', () => {
  for (const evil of ['http://evil.example', 'https://evil.example/', 'http://127.0.0.1:3999', 'https://api.telegram.org.evil.example']) {
    const c = loadConfig({ ...prod, TELEGRAM_API_BASE_URL: evil })
    assert.equal(c.telegram.apiBase, TELEGRAM_PRODUCTION_API_BASE)
    assert.equal(c.telegram.apiBase, 'https://api.telegram.org')
    assert.ok(c.warnings.some((w) => w.includes('TELEGRAM_API_BASE_URL is ignored in production')))
    assert.ok(!c.warnings.join('\n').includes('evil'), 'the warning never echoes the override value')
  }
})

test('production: the bot token is only ever sent to https://api.telegram.org, even if an override is set', async () => {
  const tg = fakeTelegram()
  await withServer({ ...prod, TELEGRAM_API_BASE_URL: 'http://evil.example' }, tg, async (s) => {
    const res = await s.post(valid, { ...https, origin: PAGES })
    assert.equal(res.status, 200)
    assert.equal(tg.calls.length, 1)
    assert.equal(tg.calls[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`)
    assert.ok(!tg.calls[0].url.includes('evil'))
  })()
})

test('NODE_ENV=Production / " production " (case, whitespace) is still production', () => {
  for (const v of ['Production', 'PRODUCTION', ' production ']) {
    const c = loadConfig({ ...prod, NODE_ENV: v, TELEGRAM_API_BASE_URL: 'http://evil.example' })
    assert.equal(c.production, true, v)
    assert.equal(c.telegram.apiBase, 'https://api.telegram.org', v)
    assert.equal(c.allowedOrigins.has('http://localhost:5173'), false, v)
  }
})

test('on Render (RENDER=true) the server is production even if NODE_ENV was forgotten', () => {
  const c = loadConfig({ ...creds, RENDER: 'true', FRONTEND_ORIGIN: PAGES, TRUST_PROXY: '1', TELEGRAM_API_BASE_URL: 'http://evil.example' })
  assert.equal(c.production, true)
  assert.equal(c.requireHttps, true)
  assert.equal(c.telegram.apiBase, 'https://api.telegram.org')
  assert.deepEqual([...c.allowedOrigins], [PAGES], 'no localhost development origins')
})

test('development / test mode keeps the override, so automated tests can use a fake Telegram', () => {
  const c = loadConfig({ ...creds, TELEGRAM_API_BASE_URL: 'http://127.0.0.1:3999/' })
  assert.equal(c.production, false)
  assert.equal(c.telegram.apiBase, 'http://127.0.0.1:3999')
  assert.equal(loadConfig({ ...creds, NODE_ENV: 'test', TELEGRAM_API_BASE_URL: 'http://127.0.0.1:3999' }).telegram.apiBase, 'http://127.0.0.1:3999')
  assert.equal(loadConfig(creds).telegram.apiBase, 'https://api.telegram.org', 'default without override')
})

test('development: a real HTTP fake Telegram server receives the sendMessage call (end to end, real fetch)', async () => {
  const received = []
  const fake = http.createServer((req, res) => {
    let data = ''
    req.on('data', (c) => { data += c })
    req.on('end', () => { received.push({ method: req.method, path: req.url, body: JSON.parse(data) }); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ ok: true, result: {} })) })
  })
  await new Promise((r) => fake.listen(0, '127.0.0.1', r))
  const s = await boot({ ...creds, FRONTEND_ORIGIN: 'http://localhost:5173', TELEGRAM_API_BASE_URL: `http://127.0.0.1:${fake.address().port}` }, fetch)
  try {
    const res = await s.post(valid)
    assert.equal(res.status, 200)
    assert.equal(received.length, 1)
    assert.equal(received[0].method, 'POST')
    assert.equal(received[0].path, `/bot${TOKEN}/sendMessage`)
    assert.equal(received[0].body.chat_id, CHAT)
  } finally { await s.close(); await new Promise((r) => fake.close(r)) }
})

/* ============================================================ missing credentials in production */
test('production without Telegram credentials: safe 503, generic body, Telegram never called', async () => {
  for (const env of [{ TELEGRAM_BOT_TOKEN: '' }, { TELEGRAM_ADMIN_CHAT_ID: '' }, { TELEGRAM_BOT_TOKEN: '', TELEGRAM_ADMIN_CHAT_ID: '' }]) {
    const tg = fakeTelegram()
    await withServer({ ...prod, ...env }, tg, async (s) => {
      const res = await s.post(valid, { ...https, origin: PAGES })
      assert.equal(res.status, 503)
      assert.deepEqual(await res.json(), { success: false, message: 'Unable to submit the application.' })
      assert.equal(tg.calls.length, 0)
      assert.equal((await fetch(`${s.url}/api/health`)).status, 200, 'the service stays healthy so Render does not restart-loop it')
    })()
  }
})

/* ============================================================ production CORS (Cloudflare Pages origin) */
test('production CORS: the exact Cloudflare Pages origin is accepted (POST and preflight)', async () => {
  const tg = fakeTelegram()
  await withServer(prod, tg, async (s) => {
    const pre = await s.preflight(PAGES)
    assert.equal(pre.status, 204)
    assert.equal(pre.headers.get('access-control-allow-origin'), PAGES)
    assert.equal(pre.headers.get('access-control-allow-methods'), 'POST, OPTIONS')
    assert.match(pre.headers.get('access-control-allow-headers') ?? '', /content-type/i)
    const res = await s.post(valid, { ...https, origin: PAGES })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('access-control-allow-origin'), PAGES)
    assert.equal(tg.calls.length, 1)
  })()
})

test('production CORS: other origins are rejected, with no CORS header and nothing sent', async () => {
  const tg = fakeTelegram()
  await withServer(prod, tg, async (s) => {
    for (const origin of ['https://evil.example', 'http://cyber-brains.pages.dev', 'https://cyber-brains.pages.dev.evil.com', 'https://preview.cyber-brains.pages.dev', 'https://cyber-brains.pages.dev:8443', 'http://localhost:5173', 'http://127.0.0.1:4173', 'null']) {
      const res = await s.post(valid, { ...https, origin })
      assert.equal(res.status, 403, origin)
      assert.equal(res.headers.get('access-control-allow-origin'), null, origin)
      const pre = await s.preflight(origin)
      assert.equal(pre.status, 403, `preflight ${origin}`)
      assert.equal(pre.headers.get('access-control-allow-origin'), null, `preflight ${origin}`)
    }
    assert.equal(tg.calls.length, 0)
  })()
})

test('FRONTEND_ORIGIN is normalised: trailing slash, upper case host, default port; several origins allowed', () => {
  assert.deepEqual([...loadConfig({ ...prod, FRONTEND_ORIGIN: `${PAGES}/` }).allowedOrigins], [PAGES])
  assert.deepEqual([...loadConfig({ ...prod, FRONTEND_ORIGIN: 'https://Cyber-Brains.PAGES.dev' }).allowedOrigins], [PAGES])
  assert.deepEqual([...loadConfig({ ...prod, FRONTEND_ORIGIN: 'https://cyber-brains.pages.dev:443' }).allowedOrigins], [PAGES])
  assert.deepEqual([...loadConfig({ ...prod, FRONTEND_ORIGIN: ` ${PAGES}/ , https://club.example ` }).allowedOrigins].sort(), [PAGES, 'https://club.example'].sort())
})

test('FRONTEND_ORIGIN with a path keeps only the origin and warns; garbage and wildcards are ignored', () => {
  const withPath = loadConfig({ ...prod, FRONTEND_ORIGIN: `${PAGES}/index.html` })
  assert.deepEqual([...withPath.allowedOrigins], [PAGES])
  assert.ok(withPath.warnings.some((w) => w.includes('path')))
  for (const bad of ['cyber-brains.pages.dev', 'not a url', 'ftp://x.example', '*', 'https://*.pages.dev']) {
    const c = loadConfig({ ...prod, FRONTEND_ORIGIN: bad })
    assert.equal(c.allowedOrigins.size, 0, bad)
    assert.ok(c.warnings.length > 0, bad)
  }
})

test('production with FRONTEND_ORIGIN unset: every browser origin is refused and a warning is raised', async () => {
  const env = { ...prod }; delete env.FRONTEND_ORIGIN
  const c = loadConfig(env)
  assert.equal(c.allowedOrigins.size, 0)
  assert.ok(c.warnings.some((w) => w.includes('FRONTEND_ORIGIN is not set')))
  await withServer(env, fakeTelegram(), async (s) => {
    assert.equal((await s.post(valid, { ...https, origin: PAGES })).status, 403)
  })()
})

/* ============================================================ HTTPS + proxy */
test('production requires HTTPS: plain HTTP is refused, https via the trusted proxy header works', async () => {
  const tg = fakeTelegram()
  await withServer(prod, tg, async (s) => {
    const plain = await s.post(valid, { origin: PAGES })
    assert.equal(plain.status, 403)
    assert.deepEqual(await plain.json(), { success: false, message: 'HTTPS is required.' })
    assert.equal(tg.calls.length, 0)
    const secure = await s.post(valid, { ...https, origin: PAGES })
    assert.equal(secure.status, 200)
    assert.match(secure.headers.get('strict-transport-security') ?? '', /max-age=\d+/)
  })()
})

test('without TRUST_PROXY a client-supplied X-Forwarded-Proto is NOT trusted, and a warning explains how to fix it', async () => {
  const env = { ...prod }; delete env.TRUST_PROXY
  const c = loadConfig(env)
  assert.ok(c.warnings.some((w) => w.includes('TRUST_PROXY')))
  await withServer(env, fakeTelegram(), async (s) => {
    const res = await s.post(valid, { ...https, origin: PAGES })
    assert.equal(res.status, 403, 'spoofed forwarded header ignored: still treated as plain HTTP')
  })()
})

test('REQUIRE_HTTPS can only be relaxed explicitly; the production default is on', () => {
  assert.equal(loadConfig(prod).requireHttps, true)
  assert.equal(loadConfig({ ...prod, REQUIRE_HTTPS: 'false' }).requireHttps, false)
  assert.equal(loadConfig(creds).requireHttps, false, 'development default')
})

test('TRUST_PROXY=1: the rate limiter keys on the address the nearest proxy appended, not on spoofable left-hand entries', async () => {
  await withServer({ ...prod, RATE_LIMIT_MAX: '2', RATE_LIMIT_WINDOW_MS: '60000' }, fakeTelegram(), async (s) => {
    const h = (xff) => ({ ...https, origin: PAGES, 'x-forwarded-for': xff })
    const statuses = []
    // the client invents a different left-hand address every time; the proxy-appended address (203.0.113.7) is the same
    for (let i = 0; i < 4; i++) statuses.push((await s.post({ ...valid, name: `Person Number${i}` }, h(`10.0.0.${i}, 203.0.113.7`))).status)
    assert.deepEqual(statuses, [200, 200, 429, 429], 'spoofing the left-hand entry does not escape the limit')
    // a genuinely different client (different proxy-appended address) has its own allowance
    assert.equal((await s.post({ ...valid, name: 'Someone Else' }, h('198.51.100.9'))).status, 200)
  })()
})

test('production listens on 0.0.0.0 (Render); development keeps the Node default; HOST can override', () => {
  assert.equal(loadConfig(prod).host, '0.0.0.0')
  assert.equal(loadConfig(creds).host, undefined)
  assert.equal(loadConfig({ ...prod, HOST: '127.0.0.1' }).host, '127.0.0.1')
})

test('PORT comes from the environment (Render) with a safe default', () => {
  assert.equal(loadConfig({ ...prod, PORT: '10000' }).port, 10000)
  assert.equal(loadConfig(prod).port, 3001)
  assert.equal(loadConfig({ ...prod, PORT: 'abc' }).port, 3001)
})

/* ============================================================ health check */
test('GET /api/health (production): 200 {"ok":true} with nothing internal, over plain HTTP and without an Origin', async () => {
  await withServer({ ...prod, NODE_VERSION: '22', SECRET_THING: 'hunter2' }, fakeTelegram(), async (s) => {
    const res = await fetch(`${s.url}/api/health`)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') ?? '', /application\/json/)
    const text = await res.text()
    assert.deepEqual(JSON.parse(text), { ok: true })
    for (const leak of [TOKEN, CHAT, 'telegram', 'bot', 'hunter2', 'production', 'node', 'express', 'version', 'uptime']) assert.ok(!text.toLowerCase().includes(leak.toLowerCase()), leak)
    assert.equal(res.headers.get('x-powered-by'), null)
  })()
})

test('warnings and logs never contain the token or the chat id', async () => {
  const tg = fakeTelegram()
  await withServer({ ...prod, TELEGRAM_API_BASE_URL: 'http://evil.example' }, tg, async (s) => {
    await s.post(valid, { ...https, origin: PAGES })
    await s.post(valid, { origin: 'https://evil.example' })
    const all = [...s.config.warnings, ...s.logs].join('\n')
    for (const secret of [TOKEN, CHAT, 'Ahmed', 'Benali']) assert.ok(!all.includes(secret), secret)
  })()
})
