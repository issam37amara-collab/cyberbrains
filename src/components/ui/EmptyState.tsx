import type { ReactNode } from 'react'

interface EmptyStateProps {
  /** decorative illustration (aria-hidden) */
  visual: ReactNode
  title: string
  text: string
  /** optional actions under the text (e.g. social links) */
  children?: ReactNode
}

/** Honest "nothing published yet" panel, used by Members and Projects. */
export function EmptyState({ visual, title, text, children }: EmptyStateProps) {
  return (
    <div className="glass relative overflow-hidden rounded-card px-6 py-14 text-center sm:px-12 sm:py-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(163_6_221/0.16),transparent_70%)]"
      />
      <div className="relative">
        <div aria-hidden="true" className="mb-8 flex justify-center">{visual}</div>
        <h3 className="mx-auto max-w-[28rem] text-balance text-[clamp(1.4rem,3vw,2rem)] font-medium leading-tight tracking-[-0.01em] text-heading">
          {title}
        </h3>
        <p className="mx-auto mt-3 max-w-[30rem] text-[1.05rem] leading-relaxed text-body">{text}</p>
        {children && <div className="mt-8 flex flex-col items-center gap-3">{children}</div>}
      </div>
    </div>
  )
}
