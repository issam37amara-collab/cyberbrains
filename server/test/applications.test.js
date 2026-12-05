import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config.js'
import { formatApplication, TELEGRAM_MAX_TEXT } from '../src/telegram.js'

const TOKEN = '123456:TEST-TOKEN-not-a-real-token'
const CHAT = '555000111'
const baseEnv = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_ADMIN_CHAT_ID: CHAT, FRONTEND_ORIGIN: 'http://localhost:5173', RATE_LIMIT_MAX: '1000' }
const valid = { name: 'Ahmed Benali', age: 21, university: 'University of Naama', specialty: 'Computer Science', experience: 'Web development, Python, and React.' }

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** A fake Telegram: records every call, answers with `reply(callNumber)`. */
function fakeTelegram(reply = () => json(200, { ok: true, result: { message_id: 1 } })) {
  const calls = []
  const fetchImpl = async (url, opts) => { calls.push({ url, opts, body: JSON.parse(opts.body) }); return reply(calls.length, opts) }
  return { calls, fetchImpl }
}

async function boot(env = {}, fetchImpl = fakeTelegram().fetchImpl) {
  const logs = []
  const config = loadConfig({ ...baseEnv, ...env })
  const app = createApp({ config, fetchImpl, log: (m) => logs.push(m) })
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const url = `http://127.0.0.1:${server.address().port}`
  return {
    url, logs,
    close: () => new Promise((r) => server.close(r)),
    post: (body, headers = {}) =>
      fetch(`${url}/api/membership-applications`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }),
  }
}

/** run a test body with a booted server, always closing it */
const withServer = (env, tg, fn) => async () => {
  const s = await boot(env, tg?.fetchImpl)
  try { await fn(s) } finally { await s.close() }
}

/* ------------------------------------------------------------------ happy path */
test('valid application: 200 + exact success body, one Telegram sendMessage to the private chat', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    const res = await s.post(valid)
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { success: true, message: 'Application submitted successfully.' })
    assert.equal(tg.calls.length, 1)
    const { url, opts, body } = tg.calls[0]
    assert.equal(url, `https://api.telegram.org/bot${TOKEN}/sendMessage`)
    assert.equal(opts.method, 'POST')
    assert.equal(body.chat_id, CHAT)
    assert.equal(body.parse_mode, undefined, 'plain text: no Markdown/HTML parse mode')
    for (const part of ['NEW MEMBERSHIP APPLICATION', 'CYBER BRAINS', 'Name: Ahmed Benali', 'Age: 21', 'University: University of Naama', 'Specialty: Computer Science', 'Experience:\nWeb development, Python, and React.', 'Source: Cyber Brains Website'])
      assert.ok(body.text.includes(part), `message contains "${part}"`)
  })()
})

test('the browser never receives the token, chat id or anything Telegram-specific on success', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    const text = await (await s.post(valid)).text()
    for (const secret of [TOKEN, CHAT, 'telegram', 'bot']) assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), `response must not contain "${secret}"`)
  })()
})

test('string age made of digits is accepted; text is trimmed', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    const res = await s.post({ ...valid, age: ' 22 ', name: '  Sara   Amrani  ', experience: '  None yet, I am a beginner.  ' })
    assert.equal(res.status, 200)
    assert.ok(tg.calls[0].body.text.includes('Name: Sara Amrani'))
    assert.ok(tg.calls[0].body.text.includes('Age: 22'))
    assert.ok(tg.calls[0].body.text.includes('Experience:\nNone yet, I am a beginner.'))
  })()
})

test('a beginner may say they have no experience', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    assert.equal((await s.post({ ...valid, experience: 'No previous experience' })).status, 200)
    assert.equal((await s.post({ ...valid, name: 'Karim Z', experience: 'None' })).status, 200)
  })()
})

/* ------------------------------------------------------------------ validation */
for (const field of ['name', 'university', 'specialty', 'experience', 'age']) {
  test(`missing ${field}: 400 with a field error, nothing sent`, async () => {
    const tg = fakeTelegram()
    await withServer({}, tg, async (s) => {
      const body = { ...valid }; delete body[field]
      const res = await s.post(body)
      assert.equal(res.status, 400)
      const out = await res.json()
      assert.equal(out.success, false)
      assert.ok(out.errors[field], `error for ${field}`)
      assert.equal(tg.calls.length, 0)
    })()
  })
}

test('empty / whitespace-only experience, name, university, specialty are rejected', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    for (const field of ['experience', 'name', 'university', 'specialty']) {
      const res = await s.post({ ...valid, [field]: '   \n  ' })
      assert.equal(res.status, 400, field)
      assert.ok((await res.json()).errors[field])
    }
    assert.equal(tg.calls.length, 0)
  })()
})

for (const bad of [0, -1, 13, 101, 150, 21.5, '21abc', 'abc', '', null, true, [], {}, 1e9, '-5', '1e2']) {
  test(`invalid age ${JSON.stringify(bad)}: 400`, async () => {
    const tg = fakeTelegram()
    await withServer({}, tg, async (s) => {
      const res = await s.post({ ...valid, age: bad })
      assert.equal(res.status, 400)
      assert.ok((await res.json()).errors.age)
      assert.equal(tg.calls.length, 0)
    })()
  })
}

test('age boundaries 14 and 100 are accepted', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    assert.equal((await s.post({ ...valid, age: 14 })).status, 200)
    assert.equal((await s.post({ ...valid, name: 'Old Timer', age: 100 })).status, 200)
  })()
})

test('excessively long inputs are rejected (each field)', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    const cases = { name: 101, university: 151, specialty: 151, experience: 1501 }
    for (const [field, len] of Object.entries(cases)) {
      const res = await s.post({ ...valid, [field]: 'a'.repeat(len) })
      assert.equal(res.status, 400, field)
      assert.ok((await res.json()).errors[field], field)
    }
    assert.equal(tg.calls.length, 0)
  })()
})

test('maximum-length fields are accepted and the Telegram message stays under 4096 characters', async () => {
  const tg = fakeTelegram()
  await withServer({ BODY_LIMIT: '20kb' }, tg, async (s) => {
    const res = await s.post({ name: 'a'.repeat(100), age: 99, university: 'u'.repeat(150), specialty: 's'.repeat(150), experience: 'e'.repeat(1500) })
    assert.equal(res.status, 200)
    assert.ok(tg.calls[0].body.text.length < TELEGRAM_MAX_TEXT)
  })()
  const worst = formatApplication({ name: 'n'.repeat(100), age: 100, university: 'u'.repeat(150), specialty: 's'.repeat(150), experience: 'e'.repeat(1500) })
  assert.ok(worst.length < TELEGRAM_MAX_TEXT, `worst case ${worst.length}`)
})

test('wrong types (arrays/objects instead of strings) are rejected, not crashed on', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    const res = await s.post({ ...valid, name: ['a'], experience: { x: 1 } })
    assert.equal(res.status, 400)
  })()
  await withServer({}, fakeTelegram(), async (s) => assert.equal((await s.post([1, 2, 3])).status, 400))()
})

test('control and bidi-override characters are stripped; markup is sent as inert plain text', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    const res = await s.post({ ...valid, name: 'Ahmed\u202E Ben\u0000ali', experience: '<b>bold</b> & *star* _x_ [l](http://x)\u0007' })
    assert.equal(res.status, 200)
    const { text, parse_mode } = tg.calls[0].body
    assert.ok(text.includes('Name: Ahmed Benali'))
    assert.ok(!/[\u202E\u0000\u0007]/.test(text))
    assert.ok(text.includes('<b>bold</b> & *star* _x_ [l](http://x)'))
    assert.equal(parse_mode, undefined)
  })()
})

/* ------------------------------------------------------------------ transport-level */
test('malformed JSON: 400', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    const res = await s.post('{"name": "x", ')
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { success: false, message: 'Invalid request.' })
  })()
})

test('oversized body: 413', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    const res = await s.post(JSON.stringify({ ...valid, experience: 'x'.repeat(20_000) }))
    assert.equal(res.status, 413)
    assert.equal((await res.json()).success, false)
    assert.equal(tg.calls.length, 0)
  })()
})

test('non-JSON content type: 415', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    const res = await s.post('name=x', { 'content-type': 'text/plain' })
    assert.equal(res.status, 415)
  })()
})

test('unknown route and wrong method: JSON 404; health check works', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    assert.equal((await fetch(`${s.url}/api/nope`)).status, 404)
    const get = await fetch(`${s.url}/api/membership-applications`)
    assert.equal(get.status, 404)
    assert.equal((await get.json()).success, false)
    const h = await fetch(`${s.url}/api/health`)
    assert.equal(h.status, 200)
    assert.deepEqual(await h.json(), { ok: true })
  })()
})

/* ------------------------------------------------------------------ abuse protection */
test('rate limiting: the 4th submission from one IP inside the window gets 429', async () => {
  const tg = fakeTelegram()
  await withServer({ RATE_LIMIT_MAX: '3', RATE_LIMIT_WINDOW_MS: '60000' }, tg, async (s) => {
    const statuses = []
    for (let i = 0; i < 5; i++) statuses.push((await s.post({ ...valid, name: `Person Number${i}` })).status)
    assert.deepEqual(statuses, [200, 200, 200, 429, 429])
    const blocked = await s.post({ ...valid, name: 'Another One' })
    assert.deepEqual(await blocked.json(), { success: false, message: 'Too many submissions. Please try again later.' })
    assert.equal(tg.calls.length, 3, 'blocked requests never reach Telegram')
  })()
})

test('rate limit counts invalid requests too', async () => {
  await withServer({ RATE_LIMIT_MAX: '2' }, fakeTelegram(), async (s) => {
    assert.equal((await s.post({})).status, 400)
    assert.equal((await s.post({})).status, 400)
    assert.equal((await s.post(valid)).status, 429)
  })()
})

test('honeypot filled: looks successful to the bot, nothing is sent', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    const res = await s.post({ ...valid, website: 'http://spam.example' })
    assert.equal(res.status, 200)
    assert.equal((await res.json()).success, true)
    assert.equal(tg.calls.length, 0)
    assert.ok(s.logs.some((l) => l.includes('honeypot')))
  })()
})

test('honeypot empty or whitespace: a normal submission', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    assert.equal((await s.post({ ...valid, website: '' })).status, 200)
    assert.equal((await s.post({ ...valid, name: 'Second Person', website: '   ' })).status, 200)
    assert.equal(tg.calls.length, 2)
  })()
})

test('an identical application sent twice is delivered once (double click / refresh)', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    assert.equal((await s.post(valid)).status, 200)
    assert.equal((await s.post(valid)).status, 200)
    assert.equal(tg.calls.length, 1)
  })()
})

test('a failed delivery is NOT remembered as delivered: the retry reaches Telegram again', async () => {
  const tg = fakeTelegram((n) => (n === 1 ? json(500, { ok: false }) : json(200, { ok: true })))
  await withServer({}, tg, async (s) => {
    assert.equal((await s.post(valid)).status, 502)
    assert.equal((await s.post(valid)).status, 200)
    assert.equal(tg.calls.length, 2)
  })()
})

/* ------------------------------------------------------------------ Telegram failure modes */
test('missing Telegram env (either / both): 503, generic message, Telegram never called', async () => {
  for (const env of [{ TELEGRAM_BOT_TOKEN: '' }, { TELEGRAM_ADMIN_CHAT_ID: '' }, { TELEGRAM_BOT_TOKEN: '', TELEGRAM_ADMIN_CHAT_ID: '' }, { TELEGRAM_BOT_TOKEN: 'replace_with_bot_token' }]) {
    const tg = fakeTelegram()
    await withServer(env, tg, async (s) => {
      const res = await s.post(valid)
      assert.equal(res.status, 503)
      assert.deepEqual(await res.json(), { success: false, message: 'Unable to submit the application.' })
      assert.equal(tg.calls.length, 0)
    })()
  }
})

test('Telegram rejects the message (HTTP 4xx, ok:false): 502 generic, no details or secrets leaked', async () => {
  const tg = fakeTelegram(() => json(403, { ok: false, error_code: 403, description: `Forbidden: bot was blocked by the user (chat ${CHAT}) token ${TOKEN}` }))
  await withServer({}, tg, async (s) => {
    const res = await s.post(valid)
    const text = await res.text()
    assert.equal(res.status, 502)
    assert.deepEqual(JSON.parse(text), { success: false, message: 'Unable to submit the application.' })
    for (const leak of [TOKEN, CHAT, 'Forbidden', 'blocked']) assert.ok(!text.includes(leak))
    assert.ok(!s.logs.join('\n').includes(TOKEN) && !s.logs.join('\n').includes(CHAT) && !s.logs.join('\n').includes('Forbidden'))
  })()
})

test('HTTP 200 but Telegram says ok:false is NOT success', async () => {
  const tg = fakeTelegram(() => json(200, { ok: false, description: 'chat not found' }))
  await withServer({}, tg, async (s) => {
    const res = await s.post(valid)
    assert.equal(res.status, 502)
    assert.equal((await res.json()).success, false)
  })()
})

test('Telegram returns HTTP 200 with a non-JSON body: failure', async () => {
  const tg = fakeTelegram(() => new Response('<html>gateway</html>', { status: 200 }))
  await withServer({}, tg, async (s) => assert.equal((await s.post(valid)).status, 502))()
})

test('Telegram rate-limits us (HTTP 429): failure, not success', async () => {
  const tg = fakeTelegram(() => json(429, { ok: false, parameters: { retry_after: 5 } }))
  await withServer({}, tg, async (s) => assert.equal((await s.post(valid)).status, 502))()
})

test('Telegram network failure: 502 generic, nothing leaked', async () => {
  const fetchImpl = async () => { throw new TypeError(`fetch failed for https://api.telegram.org/bot${TOKEN}/sendMessage`) }
  const s = await boot({}, fetchImpl)
  try {
    const res = await s.post(valid)
    const text = await res.text()
    assert.equal(res.status, 502)
    assert.deepEqual(JSON.parse(text), { success: false, message: 'Unable to submit the application.' })
    assert.ok(!text.includes(TOKEN))
    assert.ok(!s.logs.join('\n').includes(TOKEN), 'the error text (which contains the token URL) is never logged')
  } finally { await s.close() }
})

test('Telegram hangs: aborted after TELEGRAM_TIMEOUT_MS, 502', async () => {
  const fetchImpl = (_url, { signal }) => new Promise((_res, rej) => signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e) }))
  const s = await boot({ TELEGRAM_TIMEOUT_MS: '60' }, fetchImpl)
  try {
    const t0 = Date.now()
    assert.equal((await s.post(valid)).status, 502)
    assert.ok(Date.now() - t0 < 2000)
  } finally { await s.close() }
})

test('logs never contain application contents', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    await s.post(valid)
    await s.post({ ...valid, name: 'Bad Bot', website: 'x' })
    const all = s.logs.join('\n')
    for (const v of ['Ahmed', 'Benali', 'Naama', 'Computer Science', 'Python', TOKEN, CHAT]) assert.ok(!all.includes(v), `log must not contain "${v}"`)
  })()
})

/* ------------------------------------------------------------------ CORS + HTTPS */
test('CORS: allowed origin gets the header; preflight answers 204', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    const ok = await s.post(valid, { origin: 'http://localhost:5173' })
    assert.equal(ok.status, 200)
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173')
    assert.notEqual(ok.headers.get('access-control-allow-origin'), '*')
    const pre = await fetch(`${s.url}/api/membership-applications`, { method: 'OPTIONS', headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'POST' } })
    assert.equal(pre.status, 204)
    assert.equal(pre.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  })()
})

test('CORS: an unlisted origin is refused (403) and gets no CORS header', async () => {
  const tg = fakeTelegram()
  await withServer({}, tg, async (s) => {
    const res = await s.post(valid, { origin: 'https://evil.example' })
    assert.equal(res.status, 403)
    assert.equal(res.headers.get('access-control-allow-origin'), null)
    assert.equal(tg.calls.length, 0)
  })()
})

test('production CORS: only the configured origin; localhost dev origins and "*" are NOT allowed', async () => {
  const prod = { NODE_ENV: 'production', FRONTEND_ORIGIN: 'https://club.example/', TRUST_PROXY: '1' }
  const https = { 'x-forwarded-proto': 'https' }
  await withServer(prod, fakeTelegram(), async (s) => {
    const good = await s.post(valid, { ...https, origin: 'https://club.example' })
    assert.equal(good.status, 200)
    assert.equal(good.headers.get('access-control-allow-origin'), 'https://club.example')
    assert.equal((await s.post(valid, { ...https, origin: 'http://localhost:5173' })).status, 403)
    assert.equal((await s.post(valid, { ...https, origin: 'https://club.example.evil.com' })).status, 403)
  })()
  await withServer({ NODE_ENV: 'production', FRONTEND_ORIGIN: '*', TRUST_PROXY: '1' }, fakeTelegram(), async (s) => {
    assert.equal((await s.post(valid, { ...https, origin: 'https://anything.example' })).status, 403, 'wildcard is ignored, so nothing is allowed')
  })()
})

test('production requires HTTPS (via TLS-terminating proxy header); health stays reachable', async () => {
  const prod = { NODE_ENV: 'production', FRONTEND_ORIGIN: 'https://club.example', TRUST_PROXY: '1' }
  const tg = fakeTelegram()
  await withServer(prod, tg, async (s) => {
    const plain = await s.post(valid)
    assert.equal(plain.status, 403)
    assert.deepEqual(await plain.json(), { success: false, message: 'HTTPS is required.' })
    assert.equal(tg.calls.length, 0)
    const secure = await s.post(valid, { 'x-forwarded-proto': 'https' })
    assert.equal(secure.status, 200)
    assert.ok(secure.headers.get('strict-transport-security'))
    assert.equal((await fetch(`${s.url}/api/health`)).status, 200)
  })()
})

test('security headers are set and the server does not advertise Express', async () => {
  await withServer({}, fakeTelegram(), async (s) => {
    const res = await s.post(valid)
    assert.equal(res.headers.get('x-powered-by'), null)
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(res.headers.get('cache-control'), 'no-store')
  })()
})

test('config: placeholders from .env.example count as "not configured"', () => {
  const c = loadConfig({ TELEGRAM_BOT_TOKEN: 'replace_with_bot_token', TELEGRAM_ADMIN_CHAT_ID: 'replace_with_private_admin_chat_id' })
  assert.equal(c.telegram.token, '')
  assert.equal(c.telegram.chatId, '')
})
