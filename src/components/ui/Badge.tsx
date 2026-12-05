import type { ReactNode } from 'react'

export function Badge({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <p className={`glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[0.78rem] text-body sm:text-[0.85rem] ${className}`} style={style}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-gradient-to-br from-magenta to-cyan" />
      {children}
    </p>
  )
}
