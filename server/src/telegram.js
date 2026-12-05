/** Telegram Bot API: sendMessage to the private administrator chat. Plain text only (no parse_mode). */

export const TELEGRAM_MAX_TEXT = 4096
const RULE = '━━━━━━━━━━━━━━━━━━━━'

export function formatApplication(a) {
  return [
    RULE,
    'NEW MEMBERSHIP APPLICATION',
    'CYBER BRAINS',
    RULE,
    '',
    `Name: ${a.name}`,
    '',
    `Age: ${a.age}`,
    '',
    `University: ${a.university}`,
    '',
    `Specialty: ${a.specialty}`,
    '',
    'Experience:',
    a.experience,
    '',
    RULE,
    'Source: Cyber Brains Website',
    RULE,
  ].join('\n')
}

/**
 * Delivers text to the admin chat. Success requires BOTH an HTTP 2xx and Telegram's `ok: true`.
 * Never returns or logs the token, the URL, or Telegram's error body to the caller's caller.
 * @returns {Promise<{ ok: true } | { ok: false, reason: string }>}
 */
export async function sendTelegramMessage({ config, text, fetchImpl = fetch }) {
  const { token, chatId, apiBase, timeoutMs } = config.telegram
  if (!token || !chatId) return { ok: false, reason: 'not_configured' }
  if (text.length > TELEGRAM_MAX_TEXT) return { ok: false, reason: 'too_long' }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(`${apiBase}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: controller.signal,
    })
    let body = null
    try { body = await res.json() } catch { /* not JSON */ }
    if (res.ok && body && body.ok === true) return { ok: true }
    return { ok: false, reason: `telegram_${res.status}` } // status only: the description may contain details
  } catch (err) {
    return { ok: false, reason: err?.name === 'AbortError' ? 'timeout' : 'network' }
  } finally {
    clearTimeout(timer)
  }
}
