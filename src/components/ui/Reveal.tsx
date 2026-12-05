import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'

interface RevealProps {
  children: ReactNode
  /** ms before the transition starts once the block scrolls into view */
  delay?: number
  className?: string
}

/**
 * One-time scroll reveal. Content is shown immediately (no hidden state) when the user prefers
 * reduced motion or IntersectionObserver is missing. Transition lives in CSS (.reveal).
 */
export function Reveal({ children, delay = 0, className = '' }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (reduced || !el || typeof IntersectionObserver === 'undefined') { setSeen(true); return }
    const io = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setSeen(true); io.disconnect() } },
      { rootMargin: '0px 0px -10% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [reduced])

  return (
    <div ref={ref} className={`reveal ${className}`} data-in={seen} style={{ '--d': `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  )
}
