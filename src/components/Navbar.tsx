import { useCallback, useEffect, useRef, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { club, joinHref, navItems } from '../data/club'
import { useActiveSection } from '../hooks/useActiveSection'
// Static render of the real GLB (tools/render-poster.py): a second WebGL context in the header would cost more than it adds.
import logo from '../assets/logo/cyber-brains-3d-nav.webp'
import { Button } from './ui/Button'

// statistics + join are tracked too (no nav item is active there) so "Events" doesn't stay highlighted past its section
const SECTION_IDS = ['top', ...navItems.map((n) => n.id), 'statistics', 'join'] as const

export function Navbar() {
  const [open, setOpen] = useState(false)
  const active = useActiveSection(SECTION_IDS)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => { setOpen(false); toggleRef.current?.focus() }, [])

  // Mobile sheet: lock scroll, Escape to close, keep Tab inside the sheet.
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    sheetRef.current?.querySelector<HTMLElement>('a')?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); return }
      if (e.key !== 'Tab') return
      const f = [toggleRef.current, ...Array.from(sheetRef.current?.querySelectorAll<HTMLElement>('a') ?? [])].filter(Boolean) as HTMLElement[]
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    // Close if the viewport grows past the mobile layout while open.
    const mq = window.matchMedia('(min-width: 1024px)')
    const onMq = () => { if (mq.matches) setOpen(false) }
    document.addEventListener('keydown', onKey)
    mq.addEventListener('change', onMq)
    return () => {
      document.documentElement.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
      mq.removeEventListener('change', onMq)
    }
  }, [open, close])

  const join = joinHref()
  const joinExternal = /^https?:/.test(join)

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      {/* Only this bar animates. The mobile sheet below must NOT be inside an animated
          element: a running/filling transform animation makes it the containing block
          for position:fixed children and would clip the sheet to the header height. */}
      <div data-intro-bar className="rise relative z-[60] mx-auto flex h-[4.5rem] max-w-[90rem] items-center justify-between px-5 sm:h-24 sm:px-10" style={{ '--d': '150ms', '--y': '-0.75rem' } as React.CSSProperties}>
        <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap text-[1.1rem] font-medium tracking-[-0.01em] text-heading sm:text-[1.25rem]" aria-label={`${club.name} — back to top`}>
          <img data-intro-target src={logo} width={128} height={128} alt="" className="size-9 sm:size-11" />
          {club.name}
        </a>

        <nav aria-label="Primary" className="glass absolute left-1/2 hidden h-12 -translate-x-1/2 items-center gap-1 rounded-full px-2 lg:flex">
          {navItems.map((item) => {
            const isActive = active === item.id
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={isActive ? 'location' : undefined}
                className={`rounded-full px-4 py-2 text-[0.95rem] transition-[color,background-color] duration-150 ease-entrance hover:text-heading ${isActive ? 'bg-white/10 text-heading' : 'text-body'}`}
              >
                {item.label}
              </a>
            )
          })}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden sm:block">
            <Button href={join} size="sm" external={joinExternal}>Join Us</Button>
          </div>
          <button
            ref={toggleRef}
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => (open ? close() : setOpen(true))}
            className="glass relative z-[60] inline-flex size-11 items-center justify-center rounded-full text-heading transition-[color,background-color] hover:bg-white/15 lg:hidden"
          >
            {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* mobile / tablet sheet */}
      <div
        id="mobile-menu"
        ref={sheetRef}
        hidden={!open}
        className="fixed inset-0 z-[55] flex flex-col bg-ink/90 px-6 pb-10 pt-28 backdrop-blur-xl lg:hidden"
      >
        <nav aria-label="Mobile" className="flex flex-1 flex-col justify-center gap-1">
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={() => setOpen(false)}
              aria-current={active === item.id ? 'location' : undefined}
              className={`rounded-2xl px-4 py-3.5 text-[2rem] font-medium tracking-[-0.02em] transition-[color] ${active === item.id ? 'text-heading' : 'text-body'} hover:text-heading`}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <Button href={join} external={joinExternal} className="w-full">Join Us</Button>
      </div>
    </header>
  )
}
