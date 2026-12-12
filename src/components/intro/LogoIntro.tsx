import { useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
// Static renders of the real GLB with identical framing, so the landing matches the navbar exactly.
import poster from '../../assets/logo/cyber-brains-3d-poster.webp'
import navLogo from '../../assets/logo/cyber-brains-3d-nav.webp'
import { markIntroSeen, setIntroPhase } from '../../lib/intro'

/** Hard limit: whatever goes wrong, the website is shown after this long. */
const WATCHDOG_MS = 6000

export function LogoIntro({ onDone }: { onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    let cancelled = false
    let finished = false

    setIntroPhase('playing')
    markIntroSeen()

    const finish = () => {
      if (finished || cancelled) return
      finished = true
      setIntroPhase('done')
      onDone()
    }

    const ctx = gsap.context((self) => {
      const q = self.selector!
      const [backdrop] = q('[data-backdrop]') as HTMLElement[]
      const [flyer] = q('[data-flyer]') as HTMLElement[]
      const [art] = q('[data-art]') as HTMLImageElement[]
      const [landing] = q('[data-landing]') as HTMLImageElement[]
      const [glow] = q('[data-glow]') as HTMLElement[]

      /** Offset and scale that put the centred logo exactly over the navbar logo. */
      const target = () => {
        const to = document.querySelector('[data-intro-target]')?.getBoundingClientRect()
        if (!to?.width) { finish(); return { x: 0, y: 0, scale: 1 } }
        const from = flyer.getBoundingClientRect()
        return {
          x: to.left + to.width / 2 - (from.left + from.width / 2),
          y: to.top + to.height / 2 - (from.top + from.height / 2),
          scale: to.width / from.width,
        }
      }
      let end = { x: 0, y: 0, scale: 1 }

      gsap.set(art, { autoAlpha: 0, scale: 0.7, rotationY: -55, y: 28, transformPerspective: 900 })
      gsap.set([glow, landing], { autoAlpha: 0 })

      const tl = gsap.timeline({ paused: true, onComplete: finish })
      tl.to(art, { autoAlpha: 1, scale: 1, rotationY: 0, y: 0, duration: 1.3, ease: 'power3.out' })
        .to(glow, { autoAlpha: 1, duration: 1, ease: 'power1.out' }, 0.2)
        .add('fly', '+=0.25')
        .call(() => { end = target() }, undefined, 'fly')
        .to(flyer, { x: () => end.x, y: () => end.y, scale: () => end.scale, duration: 0.95, ease: 'power3.inOut' }, 'fly+=0.01')
        .to(glow, { autoAlpha: 0, duration: 0.45 }, 'fly')
        .to(landing, { autoAlpha: 1, duration: 0.3 }, 'fly+=0.66')
        .set(art, { autoAlpha: 0 })
        .call(() => setIntroPhase('revealing'))
        .to(backdrop, { autoAlpha: 0, duration: 0.55, ease: 'power1.inOut' })

      // Start only once both images can be painted; if either fails, go straight to the site.
      Promise.all([art.decode(), landing.decode()]).then(
        () => { if (!cancelled && !finished) tl.play() },
        finish,
      )
    }, root)

    // Any interaction, or a layout change that would move the target, ends the intro at once.
    const width = window.innerWidth
    const onResize = () => { if (window.innerWidth !== width) finish() }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, finish, { passive: true }))
    window.addEventListener('resize', onResize)
    window.addEventListener('hashchange', finish)
    const watchdog = window.setTimeout(finish, WATCHDOG_MS)

    return () => {
      cancelled = true
      window.clearTimeout(watchdog)
      events.forEach((e) => window.removeEventListener(e, finish))
      window.removeEventListener('resize', onResize)
      window.removeEventListener('hashchange', finish)
      ctx.revert()
    }
  }, [onDone])

  return (
    <div ref={rootRef} aria-hidden="true" data-logo-intro className="fixed inset-0 z-[100]">
      <div data-backdrop className="absolute inset-0 bg-ink" />
      <div className="absolute inset-0 grid place-items-center">
        <div data-flyer className="relative size-[min(62vw,46svh,22rem)]">
          <div data-glow className="logo-glow invisible absolute -inset-[8%] rounded-full" />
          <img data-art src={poster} width={640} height={640} alt="" draggable={false} className="invisible absolute inset-0 size-full select-none" />
          <img data-landing src={navLogo} width={128} height={128} alt="" draggable={false} className="invisible absolute inset-0 size-full select-none" />
        </div>
      </div>
    </div>
  )
}
