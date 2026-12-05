import type { ReactNode } from 'react'

interface SectionProps {
  id: string
  /** id of the element that names the section (its h2) */
  labelledBy: string
  /** decorative, absolutely positioned layers (glows). Rendered behind the content. */
  decor?: ReactNode
  children: ReactNode
  /** Optional full-width content rendered after the width-limited container (e.g. an edge-to-edge carousel). */
  bleed?: ReactNode
}

/** Shared section shell: consistent rhythm, content width, and horizontal-overflow containment. */
export function Section({ id, labelledBy, decor, children, bleed }: SectionProps) {
  return (
    <section id={id} aria-labelledby={labelledBy} className="relative isolate overflow-x-clip py-20 sm:py-24 lg:py-28">
      {decor}
      <div className="relative mx-auto w-full max-w-[80rem] px-5 sm:px-10">{children}</div>
      {bleed}
    </section>
  )
}

/** A static, GPU-cheap colour wash (radial gradient, no blur filter). */
export function Glow({ className, color }: { className: string; color: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute -z-10 rounded-full ${className}`}
      style={{ background: `radial-gradient(closest-side, ${color}, transparent)` }}
    />
  )
}
