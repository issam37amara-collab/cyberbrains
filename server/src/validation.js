/**
 * Validation + sanitising for a membership application.
 * The limits are mirrored in the frontend (src/lib/applicationRules.ts); keep the two in sync.
 */

export const LIMITS = {
  name: { min: 2, max: 100 },
  age: { min: 14, max: 100 },
  experience: { min: 2, max: 1500 },
  university: { min: 2, max: 150 },
  specialty: { min: 2, max: 150 },
}

// C0/C1 control characters (except \n and \t, handled separately), and bidi overrides/isolates that could
// make a Telegram message display text in a misleading order.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g

/** Trim, normalise newlines, strip control/bidi characters. Single-line fields also lose line breaks. */
export function clean(value, { multiline = false } = {}) {
  let s = String(value).normalize('NFC').replace(/\r\n?/g, '\n').replace(CONTROL, '')
  s = multiline ? s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')
  return s.trim()
}

const messages = {
  required: 'This field is required.',
  type: 'Invalid value.',
}

/**
 * @returns {{ ok: true, value: {name:string, age:number, experience:string, university:string, specialty:string} }
 *          | { ok: false, errors: Record<string,string> }}
 */
export function validateApplication(body) {
  const errors = {}
  const src = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  const text = (key, { multiline = false, letters = false } = {}) => {
    const raw = src[key]
    if (raw === undefined || raw === null) { errors[key] = messages.required; return '' }
    if (typeof raw !== 'string') { errors[key] = messages.type; return '' }
    const v = clean(raw, { multiline })
    const { min, max } = LIMITS[key]
    if (v.length === 0) errors[key] = messages.required
    else if (v.length < min) errors[key] = `Please enter at least ${min} characters.`
    else if (v.length > max) errors[key] = `Please keep this under ${max} characters.`
    else if (letters && !/\p{L}/u.test(v)) errors[key] = 'Please enter a valid value.'
    return v
  }

  const name = text('name', { letters: true })
  const experience = text('experience', { multiline: true })
  const university = text('university', { letters: true })
  const specialty = text('specialty', { letters: true })

  let age = NaN
  const rawAge = src.age
  if (rawAge === undefined || rawAge === null || rawAge === '') errors.age = messages.required
  else {
    // a number, or a string made only of digits (form posts); never "21abc", "21.5", true, [], {}
    const n = typeof rawAge === 'number' ? rawAge : typeof rawAge === 'string' && /^\d{1,3}$/.test(rawAge.trim()) ? Number(rawAge.trim()) : NaN
    if (!Number.isInteger(n)) errors.age = 'Please enter your age as a whole number.'
    else if (n < LIMITS.age.min || n > LIMITS.age.max) errors.age = `Please enter an age between ${LIMITS.age.min} and ${LIMITS.age.max}.`
    else age = n
  }

  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { name, age, experience, university, specialty } }
}
