import type { ReactNode } from 'react'

type Variant = 'primary' | 'glass'
type Size = 'md' | 'sm'

interface ButtonProps {
  children: ReactNode
  /** Without an href the button renders disabled (honest "not available yet" state). */
  href?: string
  variant?: Variant
  size?: Size
  className?: string
  external?: boolean
}

const base =
  'inline-flex items-center justify-center whitespace-nowrap rounded-full font-medium select-none ' +
  'transition-[background-color,border-color,transform,box-shadow] duration-200 ease-entrance ' +
  'motion-reduce:transition-none motion-reduce:hover:transform-none'

const variants: Record<Variant, string> = {
  primary:
    'bg-action text-action-fg shadow-[0_1px_2px_rgb(0_0_0/0.05)] ' +
    'hover:-translate-y-px hover:bg-white/90 hover:shadow-[0_10px_34px_-10px_rgb(79_221_238/0.55)] active:translate-y-0',
  glass:
    'glass text-heading hover:-translate-y-px hover:border-white/30 hover:bg-white/[0.14] active:translate-y-0',
}

const sizes: Record<Size, string> = {
  md: 'h-12 px-6 text-[0.95rem] sm:h-[3.25rem] sm:px-7 sm:text-base',
  sm: 'h-11 px-5 text-[0.9rem]',
}

export function Button({ children, href, variant = 'primary', size = 'md', className = '', external }: ButtonProps) {
  const cls = `${base} ${variants[variant]} ${sizes[size]} ${className}`
  if (!href) {
    return (
      <button type="button" disabled className={`${cls} cursor-not-allowed opacity-50`}>
        {children}
      </button>
    )
  }
  return (
    <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </a>
  )
}
