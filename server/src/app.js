import { createHash } from 'node:crypto'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { telegramConfigured } from './config.js'
import { formatApplication, sendTelegramMessage } from './telegram.js'
import { validateApplication } from './validation.js'

const GENERIC_FAILURE = 'Unable to submit the application.'
const DEDUPE_TTL_MS = 10 * 60 * 1000
const DEDUPE_MAX = 500

const fail = (res, status, message, extra = {}) => res.status(status).json({ success: false, message, ...extra })

/**
 * @param {{ config: ReturnType<typeof import('./config.js').loadConfig>, fetchImpl?: typeof fetch, log?: (msg: string) => void }} deps
 */
export function createApp({ config, fetchImpl = fetch, log = (m) => console.log(m) }) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.trustProxy)

  // delivered applications (hash -> expiry) and in-flight ones, so a double click or a refresh cannot post twice
  const delivered = new Map()
  const inflight = new Set()

  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    if (config.production && req.secure) res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains')
    next()
  })

  // ---- CORS: exact-origin allowlist, never "*" ----
  app.use((req, res, next) => {
    res.vary('Origin')
    const origin = req.get('origin')
    if (!origin) return next() // not a browser cross-origin request (curl, health checks)
    if (!config.allowedOrigins.has(origin)) return fail(res, 403, 'Origin not allowed.')
    res.set('Access-Control-Allow-Origin', origin)
    if (req.method === 'OPTIONS') {
      res.set({ 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' })
      return res.sendStatus(204)
    }
    next()
  })

  app.get('/api/health', (_req, res) => res.json({ ok: true }))

  const limiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    limit: config.rateLimit.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => fail(res, 429, 'Too many submissions. Please try again later.'),
  })

  const requireHttps = (req, res, next) =>
    config.requireHttps && !req.secure ? fail(res, 403, 'HTTPS is required.') : next()

  const requireJson = (req, res, next) =>
    req.is('application/json') ? next() : fail(res, 415, 'Content-Type must be application/json.')

  app.post(
    '/api/membership-applications',
    requireHttps,
    limiter,
    requireJson,
    express.json({ limit: config.bodyLimit, strict: true }),
    async (req, res) => {
      // honeypot: humans never see this field. Bots get a normal-looking answer and nothing is sent.
      if (typeof req.body?.website === 'string' && req.body.website.trim() !== '') {
        log('[applications] honeypot triggered, submission discarded')
        return res.json({ success: true, message: 'Application submitted successfully.' })
      }

      const result = validateApplication(req.body)
      if (!result.ok) return fail(res, 400, 'Please check the highlighted fields.', { errors: result.errors })

      if (!telegramConfigured(config)) {
        log('[applications] Telegram is not configured: application NOT delivered')
        return fail(res, 503, GENERIC_FAILURE)
      }

      const key = createHash('sha256').update(JSON.stringify(result.value)).digest('hex')
      const now = Date.now()
      for (const [k, exp] of delivered) if (exp <= now) delivered.delete(k)
      if (delivered.has(key)) return res.json({ success: true, message: 'Application submitted successfully.' }) // already delivered
      if (inflight.has(key)) return fail(res, 409, 'This application is already being sent.')

      inflight.add(key)
      try {
        const sent = await sendTelegramMessage({ config, text: formatApplication(result.value), fetchImpl })
        if (!sent.ok) {
          log(`[applications] delivery failed (${sent.reason})`) // reason only, never the application or credentials
          return fail(res, sent.reason === 'not_configured' ? 503 : 502, GENERIC_FAILURE)
        }
        if (delivered.size >= DEDUPE_MAX) delivered.delete(delivered.keys().next().value)
        delivered.set(key, now + DEDUPE_TTL_MS)
        log('[applications] application delivered')
        return res.json({ success: true, message: 'Application submitted successfully.' })
      } finally {
        inflight.delete(key)
      }
    },
  )

  app.use((_req, res) => fail(res, 404, 'Not found.'))

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.too.large') return fail(res, 413, 'Request is too large.')
    if (err?.type === 'entity.parse.failed' || err?.type === 'encoding.unsupported' || err?.status === 400) return fail(res, 400, 'Invalid request.')
    log(`[applications] unexpected error (${err?.name ?? 'Error'})`)
    return fail(res, 500, GENERIC_FAILURE)
  })

  return app
}
