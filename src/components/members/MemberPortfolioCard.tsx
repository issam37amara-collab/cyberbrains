import { useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Member } from '../../data/types'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'

/** Maximum tilt in degrees. The reference card goes to ±20°/±10°, which reads as exaggerated on a moving row. */
const MAX_TILT_X = 8
const MAX_TILT_Y = 10

interface MemberPortfolioCardProps {
  member: Member
  /**
   * Cosmetic copy used by the infinite loop. It stays clickable for mouse and touch, but is hidden
   * from assistive technology and skipped by the Tab key so keyboard users meet each member once.
   */
  duplicate?: boolean
}

/**
 * One member's portfolio card. The WHOLE card is a single link (no nested interactive elements)
 * that opens the member's portfolio in a new tab.
 *
 * Tilt: the link itself never rotates (so its hit area is stable). Pointer position is turned into
 * CSS variables (--rx/--ry/--mx/--my) on the link, and the inner face rotates through CSS. Nothing
 * re-renders while the pointer moves. Only a real mouse tilts: touch and pen input are ignored, and
 * prefers-reduced-motion disables the movement.
 */
export function MemberPortfolioCard({ member, duplicate = false }: MemberPortfolioCardProps) {
  const ref = useRef<HTMLAnchorElement>(null)
  const reduced = usePrefersReducedMotion()
  const { name, image, portfolioUrl, role, specialization } = member

  const meta = [role, specialization].filter(Boolean).join(' · ')
  const label = `${name}${meta ? `, ${meta}` : ''}: open portfolio (opens in a new tab)`

  const reset = () => {
    const el = ref.current
    if (!el) return
    delete el.dataset.hover
    delete el.dataset.tilting
    el.style.removeProperty('--rx')
    el.style.removeProperty('--ry')
  }

  const onPointerEnter = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return
    ref.current.dataset.hover = 'true'
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    const el = ref.current
    if (!el || e.pointerType !== 'mouse') return
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return
    const nx = Math.min(1, Math.max(-1, ((e.clientX - r.left) / r.width) * 2 - 1))
    const ny = Math.min(1, Math.max(-1, ((e.clientY - r.top) / r.height) * 2 - 1))
    el.style.setProperty('--mx', `${((nx + 1) / 2) * 100}%`)
    el.style.setProperty('--my', `${((ny + 1) / 2) * 100}%`)
    if (reduced) return
    el.dataset.tilting = 'true'
    el.style.setProperty('--ry', `${(nx * MAX_TILT_Y).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${(-ny * MAX_TILT_X).toFixed(2)}deg`)
  }

  return (
    <a
      ref={ref}
      className="mcard-scene"
      href={portfolioUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      aria-hidden={duplicate || undefined}
      tabIndex={duplicate ? -1 : undefined}
      draggable={false}
      data-member={member.id}
      onPointerEnter={onPointerEnter}
      onPointerMove={onPointerMove}
      onPointerLeave={reset}
      onPointerCancel={reset}
    >
      <div className="mcard">
        <div className="mglare" aria-hidden="true" />
        <div className="mlines" aria-hidden="true"><span /><span /><span /><span /></div>
        <img className="mphoto" src={image} alt={`Portrait of ${name}`} width={600} height={800} decoding="async" draggable={false} />
        <div className="mfade" aria-hidden="true" />
        <div className="mtext">
          {meta && <span className="mmeta">{meta}</span>}
          <span className="mtitle">{name}</span>
        </div>
        <div className="mcta" aria-hidden="true">
          VIEW MY<b>PORTFOLIO</b>
        </div>
        <div className="mparticles" aria-hidden="true"><span /><span /><span /><span /><span /><span /></div>
        <div className="mcorners" aria-hidden="true"><span /><span /><span /><span /></div>
        <div className="mscan" aria-hidden="true" />
      </div>
    </a>
  )
}
