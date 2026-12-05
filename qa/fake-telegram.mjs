// A tiny stand-in for api.telegram.org used by the E2E tests. It never talks to the real Telegram.
//   POST /bot<token>/sendMessage        records the message and answers like Telegram (behaviour set by /__mode)
//   GET  /__messages                    what has been "delivered"
//   POST /__mode  {mode}                ok | reject (403 ok:false) | okfalse (200, ok:false) | slow
//   POST /__reset                       clear messages, mode = ok
import http from 'node:http'
const port = Number(process.argv[2] ?? 3999)
let messages = [], mode = 'ok'
const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
const read = (req) => new Promise((r) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => r(d)) })
http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/__messages') return send(res, 200, messages)
  if (req.method === 'POST' && req.url === '/__reset') { messages = []; mode = 'ok'; return send(res, 200, {}) }
  if (req.method === 'POST' && req.url === '/__mode') { mode = JSON.parse(await read(req)).mode; return send(res, 200, { mode }) }
  const m = req.url.match(/^\/bot([^/]+)\/sendMessage$/)
  if (req.method === 'POST' && m) {
    const body = JSON.parse((await read(req)) || '{}')
    if (mode === 'reject') return send(res, 403, { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' })
    if (mode === 'okfalse') return send(res, 200, { ok: false, description: 'chat not found' })
    if (mode === 'slow') await new Promise((r) => setTimeout(r, 2500))
    messages.push({ token: m[1], chat_id: body.chat_id, text: body.text, parse_mode: body.parse_mode ?? null })
    return send(res, 200, { ok: true, result: { message_id: messages.length } })
  }
  send(res, 404, { ok: false })
}).listen(port, '127.0.0.1', () => console.log(`fake telegram on :${port}`))
