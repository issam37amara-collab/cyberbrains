import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'

/**
 * Number that counts up once when it scrolls into view. The loop runs for ~1.4s and then stops.
 * Reduced motion: the final value is shown at once. Screen readers always get the final value, never the
 * intermediate numbers (the animated copy is aria-hidden).
 */
export function CountUp({ value, suffix = '' }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = usePrefersReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)

  useEffect(() => {
    if (reduced) { setShown(value); return }
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setShown(value); return }
    let raf = 0
    let started = false
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || started) return
      started = true
      io.disconnect()
      const t0 = performance.now()
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / 1400)
        setShown(Math.round(value * (1 - Math.pow(1 - p, 3))))
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, { threshold: 0.4 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [value, reduced])

  return (
    <>
      <span ref={ref} aria-hidden="true">{shown.toLocaleString('en-US')}{suffix}</span>
      <span className="sr-only">{value.toLocaleString('en-US')}{suffix}</span>
    </>
  )
}
