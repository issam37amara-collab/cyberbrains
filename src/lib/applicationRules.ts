/**
 * Membership form rules. These MIRROR server/src/validation.js (the server is the authority and re-checks
 * everything); keeping them in sync means the browser rejects exactly what the server would.
 */
export const LIMITS = {
  name: { min: 2, max: 100 },
  age: { min: 14, max: 100 },
  experience: { min: 2, max: 1500 },
  university: { min: 2, max: 150 },
  specialty: { min: 2, max: 150 },
} as const

export type FieldName = 'name' | 'age' | 'experience' | 'university' | 'specialty'
export type ApplicationValues = Record<FieldName, string>
export type FieldErrors = Partial<Record<FieldName, string>>

export const FIELD_ORDER: readonly FieldName[] = ['name', 'age', 'university', 'specialty', 'experience']

/** Same normalisation as the server: collapse whitespace on single-line fields, trim everywhere. */
export const normalise = (field: FieldName, v: string): string =>
  field === 'experience' ? v.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : v.replace(/\s+/g, ' ').trim()

export function validateField(field: FieldName, raw: string): string | undefined {
  const v = normalise(field, raw)
  if (v === '') return 'This field is required.'
  if (field === 'age') {
    if (!/^\d{1,3}$/.test(v)) return 'Please enter your age as a whole number.'
    const n = Number(v)
    if (n < LIMITS.age.min || n > LIMITS.age.max) return `Please enter an age between ${LIMITS.age.min} and ${LIMITS.age.max}.`
    return undefined
  }
  const { min, max } = LIMITS[field]
  if (v.length < min) return `Please enter at least ${min} characters.`
  if (v.length > max) return `Please keep this under ${max} characters.`
  if (field !== 'experience' && !/\p{L}/u.test(v)) return 'Please enter a valid value.'
  return undefined
}

export function validateAll(values: ApplicationValues): FieldErrors {
  const errors: FieldErrors = {}
  for (const f of FIELD_ORDER) {
    const e = validateField(f, values[f])
    if (e) errors[f] = e
  }
  return errors
}
