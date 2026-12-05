import { buildApplicationEndpoint } from './apiUrl'
import { normalise } from './applicationRules'
import type { ApplicationValues, FieldErrors, FieldName } from './applicationRules'

/** Non-secret endpoint base. Empty in development (the Vite dev/preview proxy forwards /api to the backend). */
export const APPLICATION_ENDPOINT = buildApplicationEndpoint(import.meta.env.VITE_API_BASE_URL as string | undefined)
// Generous on purpose: a free Render web service that has gone idle needs about a minute to wake up on the first request.
const TIMEOUT_MS = 90_000

export type SubmitResult =
  | { ok: true }
  | { ok: false; kind: 'validation'; errors: FieldErrors }
  | { ok: false; kind: 'rate-limited' }
  | { ok: false; kind: 'failed' }

const FIELDS: readonly FieldName[] = ['name', 'age', 'experience', 'university', 'specialty']

/**
 * Sends the application to OUR backend (never to Telegram: the bot token lives only on the server).
 * Reports success ONLY when the backend answers 2xx with `success: true`, which it does only after
 * Telegram has accepted the message.
 */
export async function submitApplication(values: ApplicationValues, honeypot: string): Promise<SubmitResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(APPLICATION_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        name: normalise('name', values.name),
        age: Number(normalise('age', values.age)),
        experience: normalise('experience', values.experience),
        university: normalise('university', values.university),
        specialty: normalise('specialty', values.specialty),
        website: honeypot, // hidden honeypot field: empty for humans
      }),
      signal: controller.signal,
    })
    let body: { success?: unknown; errors?: Record<string, unknown> } | null = null
    try { body = await res.json() } catch { /* not JSON */ }

    if (res.ok && body?.success === true) return { ok: true }
    if (res.status === 429) return { ok: false, kind: 'rate-limited' }
    if (res.status === 400 && body?.errors && typeof body.errors === 'object') {
      const errors: FieldErrors = {}
      for (const f of FIELDS) { const e = body.errors[f]; if (typeof e === 'string') errors[f] = e }
      if (Object.keys(errors).length) return { ok: false, kind: 'validation', errors }
    }
    return { ok: false, kind: 'failed' }
  } catch {
    return { ok: false, kind: 'failed' } // network error, timeout, or an unreadable response: never "success"
  } finally {
    clearTimeout(timer)
  }
}
