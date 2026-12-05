// Scans the production build (dist/) for anything that must never be public.
//   npm run build && npm run verify:dist
// Optional: EXPECT_API_BASE=https://your-api.onrender.com  -> also checks the API origin was baked into the bundle.
// Optional: TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_CHAT_ID in the environment -> their literal values are searched for too.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const TEXT = new Set(['.js', '.mjs', '.css', '.html', '.json', '.txt', '.map', '.svg', '.webmanifest', '.xml'])

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    statSync(p).isDirectory() ? yield* walk(p) : yield p
  }
}

try { statSync(DIST) } catch { console.error('dist/ not found: run "npm run build" first.'); process.exit(2) }

const literals = [process.env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_ADMIN_CHAT_ID].map((v) => v?.trim()).filter((v) => v && v.length >= 5)
const patterns = [
  ['Telegram bot token shape (123456789:AA...)', /\b\d{7,11}:[A-Za-z0-9_-]{30,}\b/],
  ['api.telegram.org host', /api\.telegram\.org/i],
  ['TELEGRAM_ variable name', /TELEGRAM_[A-Z_]+/],
  ['bot-token URL (/bot<token>/)', /\/bot\d+:/],
]

const problems = []
let files = 0
let combined = ''
for (const file of walk(DIST)) {
  const rel = relative(DIST, file)
  if (/(^|\/)\.env/.test(rel)) problems.push(`${rel}: an .env file is inside the build output`)
  if (!TEXT.has(extname(file).toLowerCase())) continue
  files++
  const text = readFileSync(file, 'utf8')
  if (/\.js$/.test(file)) combined += text
  for (const [label, re] of patterns) if (re.test(text)) problems.push(`${rel}: contains ${label}`)
  for (const lit of literals) if (text.includes(lit)) problems.push(`${rel}: contains the literal value of a Telegram secret from the environment`)
}

const expected = process.env.EXPECT_API_BASE?.trim().replace(/\/+$/, '')
if (expected) {
  if (!combined.includes(expected)) problems.push(`the JavaScript bundle does not contain EXPECT_API_BASE (${expected}); rebuild with VITE_API_BASE_URL set`)
  if (!combined.includes('/api/membership-applications')) problems.push('the JavaScript bundle does not contain the /api/membership-applications path')
}

if (problems.length) { console.error(`verify-dist: FAILED\n - ${problems.join('\n - ')}`); process.exit(1) }
console.log(`verify-dist: OK (${files} text files scanned, no Telegram secrets or token-shaped strings${expected ? `, API base ${expected} present` : ''}${literals.length ? ', environment secrets absent' : ''})`)
