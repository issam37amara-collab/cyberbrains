import { createApp } from './app.js'
import { loadConfig, telegramConfigured } from './config.js'

const config = loadConfig()
const app = createApp({ config })

for (const w of config.warnings) console.warn(`[config] ${w}`)
if (!telegramConfigured(config)) {
  console.warn('[config] TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_CHAT_ID are missing: applications will be refused (503) until they are set.')
}

const onListening = () => {
  console.log(`[api] listening on ${config.host ?? ''}:${config.port} (${config.production ? 'production' : 'development'}), telegram ${telegramConfigured(config) ? 'configured' : 'NOT configured'}`)
  console.log(`[api] allowed origins: ${[...config.allowedOrigins].join(', ') || '(none)'}`)
}
// Host is set in production (0.0.0.0, as Render requires); in development Node's default is kept.
const server = config.host ? app.listen(config.port, config.host, onListening) : app.listen(config.port, onListening)

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)))
