import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import type { Member } from '../../data/types'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'
import { MemberPortfolioCard } from './MemberPortfolioCard'

/** Constant drift speed, px per second. One card passes roughly every six seconds. */
const SPEED = 45
/** After a finger is lifted, wait this long before the row drifts again. */
const TOUCH_RESUME_MS = 1400
const SLIDE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

interface Metrics {
  /** width of one group, px (the loop period) */
  g: number
  /** distance between two neighbouring cards, px */
  step: number
}

/** The running CSS animation of the track (the loop), so its phase can be re-synced after a manual slide. */
function loopAnimation(track: HTMLElement): CSSAnimation | undefined {
  return track.getAnimations().find((a): a is CSSAnimation => 'animationName' in a && a.animationName === 'members-ltr')
}

/** Shift `x` by whole multiples of `period` until it lies in [lo, hi]. Bounded, so stale geometry can never hang the page. */
function intoRange(x: number, period: number, lo: number, hi: number): number {
  let v = x
  for (let i = 0; i < 8 && v < lo; i++) v += period
  for (let i = 0; i < 8 && v > hi; i++) v -= period
  return Math.min(hi, Math.max(lo, v))
}

/**
 * Continuously moving, LEFT-TO-RIGHT portfolio carousel.
 *
 * LOOP: the track holds three identical groups [A][A][A]. A pure CSS keyframe animation moves it from
 * translateX(-2G) to translateX(-G) (G = width of one group), which moves the cards to the right. The
 * viewport only ever shows a window that is covered by the three groups, and after one period (G) the
 * window shows exactly what it showed at the start, so the loop restarts without a visible seam. A group
 * is repeated as many times as needed to be wider than the viewport, so any number of members works.
 *
 * Only the middle group is exposed to the keyboard and screen readers; the others are cosmetic copies.
 *
 * ANIMATION COST: the loop is a compositor-driven CSS transform animation (no JavaScript per frame, no
 * animation library). Pausing (hover, keyboard focus, finger down, off-screen, user pause) only flips
 * `animation-play-state`. The arrows play one short Web Animation to slide the track, then put the CSS
 * loop back at the equivalent phase, which looks identical because the content is periodic.
 *
 * With prefers-reduced-motion the row does not move by itself: it becomes a plain scrollable row.
 */
export function MembersShowcase({ members }: { members: readonly Member[] }) {
  const reduced = usePrefersReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const groupRef = useRef<HTMLUListElement>(null)

  const [reps, setReps] = useState(1)
  const [userPaused, setUserPaused] = useState(false)

  // Every reason the loop may be paused lives in a ref, so none of them cause a re-render.
  const reasons = useRef({ inView: true, hover: false, touch: false, focus: false, busy: false, user: false })
  const metrics = useRef<Metrics>({ g: 0, step: 0 })
  const touchTimer = useRef<number | undefined>(undefined)
  /** A reveal slide kept in place while a card has keyboard focus (see revealCard / release). */
  const held = useRef<Animation | null>(null)

  const syncPlayState = useCallback(() => {
    const r = reasons.current
    const playing = r.inView && !r.hover && !r.touch && !r.focus && !r.busy && !r.user
    const track = trackRef.current
    if (track) track.dataset.playing = String(playing)
    if (rootRef.current) rootRef.current.dataset.inview = String(r.inView)
  }, [])

  /* ---- measure: loop period, card step, and how many times a group must repeat ---- */
  useLayoutEffect(() => {
    const viewport = viewportRef.current
    const track = trackRef.current
    const group = groupRef.current
    if (reduced || !viewport || !track || !group) return

    const measure = () => {
      const first = group.firstElementChild as HTMLElement | null
      if (!first) return
      const step = first.getBoundingClientRect().width
      const v = viewport.clientWidth
      if (step === 0 || v === 0) return
      // A group must be at least as wide as the viewport (so the loop never shows a gap) and wide enough
      // that a one-card slide always stays inside the three groups.
      const need = Math.max(v, v / 2 + step)
      setReps(Math.max(1, Math.ceil(need / (members.length * step))))
      const g = group.getBoundingClientRect().width
      metrics.current = { g, step }
      track.style.setProperty('--g', `${g}px`)
      track.style.setProperty('--dur', `${g / SPEED}s`)
    }

    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(viewport)
    ro.observe(group)
    return () => ro.disconnect()
  }, [members.length, reduced, reps])

  /* ---- pause while off-screen ---- */
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    syncPlayState()
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => {
      reasons.current.inView = entry.isIntersecting
      syncPlayState()
    })
    io.observe(root)
    return () => io.disconnect()
  }, [syncPlayState])

  useEffect(() => () => window.clearTimeout(touchTimer.current), [])

  /* ---- manual movement ---- */
  /** Put the CSS loop at the phase that matches window position `x` (x in [G, 2G) <-> progress in (0, 1]). */
  const rephase = useCallback((x: number) => {
    const track = trackRef.current
    const { g } = metrics.current
    const loop = track && loopAnimation(track)
    if (!loop || g <= 0) return
    const xr = g + (((x % g) + g) % g)
    const total = Number(loop.effect?.getComputedTiming().duration ?? 0)
    loop.currentTime = Math.min((2 * g - xr) / g, 0.9999) * total
  }, [])

  /** Hand a held reveal slide back to the CSS loop. The picture does not change: the content is periodic. */
  const release = useCallback(() => {
    const track = trackRef.current
    const s = held.current
    if (!track || !s) return
    rephase(-new DOMMatrixReadOnly(getComputedStyle(track).transform).m41)
    s.cancel()
    held.current = null
  }, [rephase])

  /**
   * Slide the window from `fromX` to `toX` (positions in the track). With `hold` the slide stays in place when
   * it ends (used for keyboard focus: the REAL card that has focus must stay on screen, and a loop phase cannot
   * always show it). Otherwise the CSS loop is put back at the equivalent phase.
   */
  const slide = useCallback(
    async (fromX: number, toX: number, hold = false) => {
      const track = trackRef.current
      if (!track) return
      const distance = Math.abs(toX - fromX)
      const duration = Math.min(1100, 480 + distance * 0.45)
      const s = track.animate(
        [{ transform: `translate3d(${-fromX}px,0,0)` }, { transform: `translate3d(${-toX}px,0,0)` }],
        { duration, easing: SLIDE_EASE, fill: 'forwards' },
      )
      // Watchdog: an animation that never starts (stalled frames, throttled tab) must not wedge the carousel.
      // After its duration plus a margin it is forced to its end state, so the cards always land where intended.
      let timer = 0
      await Promise.race([
        s.finished.catch(() => undefined),
        new Promise<void>((resolve) => { timer = window.setTimeout(resolve, duration + 500) }),
      ])
      window.clearTimeout(timer)
      if (s.playState !== 'finished') {
        try { s.finish() } catch { /* already cancelled */ }
      }
      if (hold) {
        const previous = held.current
        held.current = s
        previous?.cancel() // the new slide already covers it: no visible change
        return
      }
      rephase(toX)
      s.cancel()
    },
    [rephase],
  )

  /** Move the cards one step. dir -1 = show earlier members (cards move right, same way the row drifts). */
  const nudge = useCallback(
    async (dir: -1 | 1) => {
      const viewport = viewportRef.current
      const track = trackRef.current
      if (!viewport || !track || reasons.current.busy) return
      release()
      if (reduced) {
        const card = groupRef.current?.firstElementChild as HTMLElement | null
        if (card) viewport.scrollBy({ left: dir * card.getBoundingClientRect().width, behavior: 'auto' })
        return
      }
      const { g, step } = metrics.current
      if (!g || !step) return
      reasons.current.busy = true
      syncPlayState()
      try {
        const dx = -dir * step // dx > 0: content moves right: the window moves left
        const x = -new DOMMatrixReadOnly(getComputedStyle(track).transform).m41
        const maxX = 3 * g - viewport.clientWidth
        // Equivalent starting position (same picture, whole groups away) from which the slide stays inside the track.
        const lo = Math.max(0, dx)
        const hi = Math.min(maxX, maxX + dx)
        const from = intoRange(x, g, lo, hi)
        await slide(from, from - dx)
      } finally {
        reasons.current.busy = false
        syncPlayState()
      }
    },
    [reduced, release, slide, syncPlayState],
  )

  /** Keyboard focus must never land on a card that is out of view: slide it to the middle. */
  const revealCard = useCallback(
    async (card: HTMLElement) => {
      const viewport = viewportRef.current
      const track = trackRef.current
      if (!viewport || !track || reasons.current.busy) return
      const vr = viewport.getBoundingClientRect()
      const cr = card.getBoundingClientRect()
      // The outer ~9% of the viewport is the fading mask (see --edge in member-showcase.css). A card there is
      // faint, so it counts as "not visible": only the clear middle area is good enough for a focused card.
      const edge = Math.min(144, Math.max(28, vr.width * 0.09))
      if (cr.left >= vr.left + edge && cr.right <= vr.right - edge) return

      if (reduced) {
        card.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'auto' })
        return
      }
      const { g } = metrics.current
      if (!g) return
      reasons.current.busy = true
      syncPlayState()
      try {
        const maxX = 3 * g - viewport.clientWidth
        const cardX = cr.left - track.getBoundingClientRect().left // position inside the track, independent of the current translate
        const target = Math.min(maxX, Math.max(0, cardX + cr.width / 2 - viewport.clientWidth / 2))
        const x = -new DOMMatrixReadOnly(getComputedStyle(track).transform).m41
        // closest equivalent starting point (whole groups away) so the slide is short
        const near = target + ((((x - target) % g) + g + g / 2) % g) - g / 2
        await slide(intoRange(near, g, 0, maxX), target, true)
        // focus may have left while the slide was running: then there is nothing to hold for
        if (!reasons.current.focus) release()
      } finally {
        reasons.current.busy = false
        syncPlayState()
      }
    },
    [reduced, release, slide, syncPlayState],
  )

  const toggleUser = () => {
    release()
    const next = !userPaused
    reasons.current.user = next
    setUserPaused(next)
    syncPlayState()
  }

  /* ---- pointer / focus rules ---- */
  const onPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    reasons.current.hover = true
    syncPlayState()
  }
  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    reasons.current.hover = false
    syncPlayState()
  }
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return
    window.clearTimeout(touchTimer.current)
    reasons.current.touch = true
    syncPlayState()
  }
  const endTouch = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return
    window.clearTimeout(touchTimer.current)
    touchTimer.current = window.setTimeout(() => {
      reasons.current.touch = false
      syncPlayState()
    }, TOUCH_RESUME_MS)
  }
  const onFocus = (e: React.FocusEvent) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.mcard-scene')
    if (!card) return
    // only keyboard focus holds the row still; a mouse click (which also focuses the link) must not freeze it
    if (card.matches(':focus-visible')) {
      reasons.current.focus = true
      syncPlayState()
    }
    void revealCard(card)
  }
  const onBlur = (e: React.FocusEvent) => {
    if (e.relatedTarget instanceof Node && rootRef.current?.contains(e.relatedTarget)) return
    reasons.current.focus = false
    release()
    syncPlayState()
  }

  const copies = reduced ? 1 : 3
  const mode = reduced ? 'scroll' : 'marquee'

  return (
    <div ref={rootRef} className="mshow" data-mode={mode} onFocus={onFocus} onBlur={onBlur}>
      <div
        ref={viewportRef}
        className="mshow-viewport"
        role="region"
        aria-roledescription="carousel"
        aria-label="Cyber Brains members and their portfolios"
        tabIndex={reduced ? 0 : undefined}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={endTouch}
        onPointerCancel={endTouch}
      >
        <div ref={trackRef} className="mshow-track">
          {Array.from({ length: copies }, (_, group) => {
            const realGroup = reduced || group === 1
            return (
              <ul
                key={group}
                ref={realGroup ? groupRef : undefined}
                className="mshow-group"
                aria-label={realGroup ? 'Members' : undefined}
                aria-hidden={realGroup ? undefined : true}
              >
                {Array.from({ length: reduced ? 1 : reps }, (_, rep) =>
                  members.map((m) => (
                    <li key={`${m.id}-${rep}`} className="mshow-item" aria-hidden={realGroup && rep === 0 ? undefined : true}>
                      <MemberPortfolioCard member={m} duplicate={!(realGroup && rep === 0)} />
                    </li>
                  )),
                )}
              </ul>
            )
          })}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-center gap-3" role="group" aria-label="Carousel controls">
        <ControlButton label="Previous members" onClick={() => void nudge(-1)}>
          <ChevronLeft size={20} aria-hidden="true" />
        </ControlButton>
        {!reduced && (
          <ControlButton label={userPaused ? 'Play carousel' : 'Pause carousel'} onClick={toggleUser}>
            {userPaused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
          </ControlButton>
        )}
        <ControlButton label="Next members" onClick={() => void nudge(1)}>
          <ChevronRight size={20} aria-hidden="true" />
        </ControlButton>
      </div>
    </div>
  )
}

function ControlButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="glass inline-flex size-11 items-center justify-center rounded-full text-heading transition-colors duration-200 hover:bg-white/15"
    >
      {children}
    </button>
  )
}
