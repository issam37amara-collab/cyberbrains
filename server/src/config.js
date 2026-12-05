/** Reads and normalises configuration from environment variables. Nothing here is ever sent to the browser. */

const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173']

/** The only Telegram host ever contacted in production. It cannot be overridden by any environment variable. */
export const TELEGRAM_PRODUCTION_API_BASE = 'https://api.telegram.org'

const toInt = (v, fallback) => {
  const n = Number.parseInt(v ?? '', 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/**
 * Turns one FRONTEND_ORIGIN entry into an exact browser origin (scheme + host + optional port), or null if unusable.
 * `https://Site.pages.dev/` -> `https://site.pages.dev`. Browsers send exactly this form in the Origin header.
 */
function normaliseOrigin(entry, warnings) {
  let url
  try { url = new URL(entry) } catch { warnings.push('A FRONTEND_ORIGIN entry is not a valid URL and is ignored (expected e.g. https://your-site.pages.dev).'); return null }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') { warnings.push('A FRONTEND_ORIGIN entry must start with https:// (or http://); it is ignored.'); return null }
  if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) {
    warnings.push('A FRONTEND_ORIGIN entry contains a path or query: only its origin (scheme + host) is used.')
  }
  return url.origin
}

export function loadConfig(env = process.env) {
  // Case/whitespace-insensitive so "Production" or " production" cannot silently fall back to development behaviour.
  // Render also sets RENDER=true on every service it runs: on Render we never behave as a development server.
  const production = (env.NODE_ENV ?? '').trim().toLowerCase() === 'production' || env.RENDER === 'true'

  // FRONTEND_ORIGIN: comma-separated list of exact origins. A wildcard is never accepted.
  const warnings = []
  const configured = (env.FRONTEND_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((o) => {
      if (o.includes('*')) { warnings.push('FRONTEND_ORIGIN contains a wildcard, which is ignored.'); return false }
      return true
    })
    .map((o) => normaliseOrigin(o, warnings))
    .filter(Boolean)
  const allowedOrigins = new Set(production ? configured : [...configured, ...DEV_ORIGINS])
  if (production && allowedOrigins.size === 0) warnings.push('FRONTEND_ORIGIN is not set: browsers will be refused in production.')

  const token = (env.TELEGRAM_BOT_TOKEN ?? '').trim()
  const chatId = (env.TELEGRAM_ADMIN_CHAT_ID ?? '').trim()
  const placeholder = (v) => v.startsWith('replace_with')

  const trustProxy = env.TRUST_PROXY ? (/^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY) : false
  const requireHttps = env.REQUIRE_HTTPS ? env.REQUIRE_HTTPS === 'true' : production
  if (production && requireHttps && !trustProxy) {
    warnings.push('TRUST_PROXY is not set: behind a TLS-terminating proxy (Render) every submission would be refused as non-HTTPS. Set TRUST_PROXY=1.')
  }

  // Telegram host. TELEGRAM_API_BASE_URL is a TEST-ONLY hook (point the server at a local fake Telegram).
  // In production it is ignored completely, so no environment variable can redirect the bot token to another host.
  const apiBaseOverride = (env.TELEGRAM_API_BASE_URL ?? '').trim()
  if (production && apiBaseOverride) warnings.push('TELEGRAM_API_BASE_URL is ignored in production: https://api.telegram.org is always used.')
  const apiBase = production ? TELEGRAM_PRODUCTION_API_BASE : (apiBaseOverride || TELEGRAM_PRODUCTION_API_BASE).replace(/\/+$/, '')

  return {
    production,
    port: toInt(env.PORT, 3001),
    // Production listens on all interfaces (required by Render). Development keeps Node's default.
    host: env.HOST?.trim() || (production ? '0.0.0.0' : undefined),
    allowedOrigins,
    warnings,
    trustProxy,
    requireHttps,
    bodyLimit: env.BODY_LIMIT || '10kb',
    rateLimit: { max: toInt(env.RATE_LIMIT_MAX, 5), windowMs: toInt(env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000) },
    telegram: {
      token: placeholder(token) ? '' : token,
      chatId: placeholder(chatId) ? '' : chatId,
      apiBase,
      timeoutMs: toInt(env.TELEGRAM_TIMEOUT_MS, 10_000),
    },
  }
}

export const telegramConfigured = (config) => Boolean(config.telegram.token && config.telegram.chatId)
