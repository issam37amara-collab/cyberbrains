import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { CircleAlert, CircleCheck, LoaderCircle, Send } from 'lucide-react'
import { FIELD_ORDER, LIMITS, validateAll, validateField } from '../../lib/applicationRules'
import type { ApplicationValues, FieldErrors, FieldName } from '../../lib/applicationRules'
import { submitApplication } from '../../lib/submitApplication'

const EMPTY: ApplicationValues = { name: '', age: '', experience: '', university: '', specialty: '' }

const MESSAGES = {
  success: 'Your application has been sent successfully! The Cyber Brains team will review your information.',
  failed: "We couldn't send your application right now. Please try again later or contact us through our social media.",
  rateLimited: "We've received several submissions from your connection recently. Please try again a little later, or contact us through our social media.",
  privacy:
    'By submitting this form, you agree that the information you provide will be sent to the Cyber Brains administration through Telegram for membership application review.',
}

type Status = 'idle' | 'submitting' | 'success' | 'error'

const control =
  'w-full rounded-inner border border-white/15 bg-white/[0.05] px-4 text-base text-heading placeholder:text-body/55 outline-none ' +
  'transition-[border-color,box-shadow,background-color] duration-200 hover:border-white/25 ' +
  'focus-visible:border-cyan/70 focus-visible:bg-white/[0.07] focus-visible:ring-2 focus-visible:ring-cyan/40 ' +
  'aria-[invalid=true]:border-magenta/70 aria-[invalid=true]:focus-visible:ring-magenta/40 disabled:cursor-not-allowed disabled:opacity-60'

/**
 * The membership application form. It posts to OUR backend (src/lib/submitApplication.ts), which validates
 * again and forwards to a private Telegram chat. Success is shown only after the backend confirms delivery.
 */
export function MembershipApplicationForm() {
  const uid = useId()
  const [values, setValues] = useState<ApplicationValues>(EMPTY)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<Status>('idle')
  const [failure, setFailure] = useState<'failed' | 'rate-limited'>('failed')
  const [honeypot, setHoneypot] = useState('')
  const busy = useRef(false) // synchronous guard: a double click can never start two requests
  const successRef = useRef<HTMLDivElement>(null)

  const id = (f: FieldName) => `${uid}-${f}`
  const submitting = status === 'submitting'

  useEffect(() => { if (status === 'success') successRef.current?.focus() }, [status])

  const focusFirstInvalid = (errs: FieldErrors) => {
    const first = FIELD_ORDER.find((f) => errs[f])
    if (first) document.getElementById(id(first))?.focus()
  }

  const onChange = (f: FieldName) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const v = e.target.value
    setValues((p) => ({ ...p, [f]: v }))
    if (errors[f]) setErrors((p) => ({ ...p, [f]: validateField(f, v) })) // live-clear an error once it is fixed
  }
  const onBlur = (f: FieldName) => () => {
    if (values[f] !== '') setErrors((p) => ({ ...p, [f]: validateField(f, values[f]) }))
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy.current) return
    const errs = validateAll(values)
    setErrors(errs)
    if (Object.keys(errs).length) { focusFirstInvalid(errs); return }

    busy.current = true
    setStatus('submitting')
    const result = await submitApplication(values, honeypot)
    busy.current = false

    if (result.ok) {
      setValues(EMPTY) // cleared ONLY after confirmed delivery
      setErrors({})
      setStatus('success')
    } else if (result.kind === 'validation') {
      setErrors(result.errors) // the server disagreed with a field: show its message, keep everything typed
      setStatus('idle')
      focusFirstInvalid(result.errors)
    } else {
      setFailure(result.kind === 'rate-limited' ? 'rate-limited' : 'failed')
      setStatus('error') // values are kept so the person can simply try again
    }
  }

  if (status === 'success') {
    return (
      <div ref={successRef} tabIndex={-1} role="status" className="rounded-card border border-cyan/30 bg-cyan/[0.06] p-8 text-center outline-none sm:p-10">
        <CircleCheck className="mx-auto text-cyan" size={44} strokeWidth={1.5} aria-hidden="true" />
        <h3 className="mt-5 text-[1.5rem] font-medium tracking-[-0.01em] text-heading">Application sent</h3>
        <p className="mx-auto mt-3 max-w-[26rem] text-[1.05rem] leading-relaxed text-body">{MESSAGES.success}</p>
        <button
          type="button"
          onClick={() => setStatus('idle')}
          className="mt-7 inline-flex h-11 items-center rounded-full border border-white/20 px-5 text-[0.95rem] text-heading transition-colors hover:bg-white/10"
        >
          Send another application
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby={`${uid}-title`} className="relative">
      <h3 id={`${uid}-title`} className="text-[1.5rem] font-medium leading-tight tracking-[-0.01em] text-heading sm:text-[1.75rem]">
        Become part of Cyber Brains.
      </h3>
      <p className="mt-3 max-w-[34rem] text-[1rem] leading-relaxed text-body">
        Tell us a little about yourself. We would love to know what interests you and what you would like to explore with our community.
      </p>

      {/* honeypot: invisible and unreachable for people (not focusable, hidden from assistive tech); bots tend to fill it */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
        </label>
      </div>

      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        <Field label="Full Name" id={id('name')} error={errors.name} className="sm:col-span-2">
          <input id={id('name')} name="name" type="text" autoComplete="name" className={`${control} h-12`} value={values.name} disabled={submitting}
            aria-required="true" aria-invalid={!!errors.name} aria-describedby={errors.name ? `${id('name')}-err` : undefined}
            onChange={onChange('name')} onBlur={onBlur('name')} placeholder="Your full name" />
        </Field>

        <Field label="Age" id={id('age')} error={errors.age}>
          <input id={id('age')} name="age" type="number" inputMode="numeric" min={LIMITS.age.min} max={LIMITS.age.max} step={1} autoComplete="off" className={`${control} h-12`}
            value={values.age} disabled={submitting} aria-required="true" aria-invalid={!!errors.age} aria-describedby={errors.age ? `${id('age')}-err` : undefined}
            onChange={onChange('age')} onBlur={onBlur('age')} placeholder="e.g. 20" />
        </Field>

        <Field label="University" id={id('university')} error={errors.university}>
          <input id={id('university')} name="university" type="text" autoComplete="off" className={`${control} h-12`} value={values.university} disabled={submitting}
            aria-required="true" aria-invalid={!!errors.university} aria-describedby={errors.university ? `${id('university')}-err` : undefined}
            onChange={onChange('university')} onBlur={onBlur('university')} placeholder="Your university" />
        </Field>

        <Field label="Specialty / Field of Study" id={id('specialty')} error={errors.specialty} className="sm:col-span-2">
          <input id={id('specialty')} name="specialty" type="text" autoComplete="off" className={`${control} h-12`} value={values.specialty} disabled={submitting}
            aria-required="true" aria-invalid={!!errors.specialty} aria-describedby={errors.specialty ? `${id('specialty')}-err` : undefined}
            onChange={onChange('specialty')} onBlur={onBlur('specialty')} placeholder="e.g. Computer Science" />
        </Field>

        <Field
          label="Previous Experience and social media"
          id={id('experience')}
          error={errors.experience}
          className="sm:col-span-2"
          hint={`New to tech? Just tell us so: no previous experience is needed to apply.`}
          counter={`${values.experience.length}/${LIMITS.experience.max}`}
          overLimit={values.experience.length > LIMITS.experience.max}
        >
          <textarea id={id('experience')} name="experience" rows={5} className={`${control} min-h-32 resize-y py-3 leading-relaxed`} value={values.experience} disabled={submitting}
            aria-required="true" aria-invalid={!!errors.experience}
            aria-describedby={[`${id('experience')}-hint`, errors.experience ? `${id('experience')}-err` : ''].filter(Boolean).join(' ')}
            onChange={onChange('experience')} onBlur={onBlur('experience')} placeholder="Projects, courses, skills, or “none yet, I'd love to learn”." />
        </Field>
      </div>

      {status === 'error' && (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-inner border border-magenta/40 bg-magenta/[0.08] p-4 text-[0.98rem] leading-relaxed text-heading">
          <CircleAlert className="mt-0.5 shrink-0 text-magenta" size={20} aria-hidden="true" />
          <p>{failure === 'rate-limited' ? MESSAGES.rateLimited : MESSAGES.failed}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        aria-busy={submitting}
        className="mt-6 inline-flex h-[3.25rem] w-full items-center justify-center gap-2.5 rounded-full bg-action px-7 text-base font-medium text-action-fg transition-[background-color,box-shadow,transform] duration-200 ease-entrance hover:-translate-y-px hover:bg-white/90 hover:shadow-[0_10px_34px_-10px_rgb(79_221_238/0.55)] disabled:translate-y-0 disabled:cursor-wait disabled:opacity-70 disabled:hover:shadow-none motion-reduce:transition-none sm:w-auto"
      >
        {submitting ? (
          <>
            <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Sending…
          </>
        ) : (
          <>
            Submit Application <Send size={17} aria-hidden="true" />
          </>
        )}
      </button>

      <p className="mt-5 max-w-[36rem] text-[0.95rem] leading-relaxed text-body">{MESSAGES.privacy}</p>
      <span className="sr-only" role="status">{submitting ? 'Sending your application' : ''}</span>
    </form>
  )
}

interface FieldProps {
  label: string
  id: string
  error?: string
  hint?: string
  counter?: string
  overLimit?: boolean
  className?: string
  children: ReactNode
}

function Field({ label, id, error, hint, counter, overLimit, className = '', children }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-[0.95rem] font-medium text-heading">
        {label} <span className="text-magenta" aria-hidden="true">*</span>
        <span className="sr-only"> (required)</span>
      </label>
      {children}
      <div className="mt-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          {hint && <p id={`${id}-hint`} className="text-[0.9rem] leading-snug text-body">{hint}</p>}
          {error && <p id={`${id}-err`} className="text-[0.9rem] leading-snug text-[#ff7ac8]">{error}</p>}
        </div>
        {counter && <span className={`shrink-0 text-[0.85rem] tabular-nums ${overLimit ? 'text-[#ff7ac8]' : 'text-body/80'}`}>{counter}</span>}
      </div>
    </div>
  )
}
