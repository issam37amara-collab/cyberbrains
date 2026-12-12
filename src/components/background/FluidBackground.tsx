import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'
import { introCoversPage, onIntroPhaseChange } from '../../lib/intro'
import { AuroraFallback } from './AuroraFallback'

type Mode = 'loading' | 'webgl' | 'fallback'

/**
 * Fills its (relatively positioned) parent with the fluid simulation.
 *  - the WebGL engine is a separate lazy chunk, loaded after first paint
 *  - runs only while visible and while the tab is visible
 *  - falls back to the CSS aurora on: reduced motion, no WebGL, init error, context loss
 *  - the canvas is created/destroyed inside the effect, so React StrictMode
 *    double-mounting never reuses a lost context
 */
export function FluidBackground() {
  const hostRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const [mode, setMode] = useState<Mode>('loading')

  useEffect(() => {
    if (reduced) { setMode('fallback'); return }
    const host = hostRef.current
    if (!host) return

    let cancelled = false
    let sim: import('../../lib/fluid/engine').FluidSimulation | null = null
    let canvas: HTMLCanvasElement | null = null
    let io: IntersectionObserver | null = null
    let visible = true
    let offIntro: (() => void) | undefined

    const sync = () => {
      if (!sim) return
      // Don't simulate behind the opaque intro overlay: it would only steal frames from it.
      if (visible && !document.hidden && !introCoversPage()) sim.start()
      else sim.pause()
    }
    const dispose = () => {
      io?.disconnect()
      offIntro?.()
      document.removeEventListener('visibilitychange', sync)
      sim?.destroy()
      sim = null
      canvas?.remove()
      canvas = null
    }

    const timer = window.setTimeout(async () => {
      try {
        const { FluidSimulation } = await import('../../lib/fluid/engine')
        if (cancelled) return
        canvas = document.createElement('canvas')
        canvas.className = 'fluid-canvas'
        canvas.setAttribute('aria-hidden', 'true')
        host.appendChild(canvas)

        const lowPower = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
        sim = new FluidSimulation(canvas, {
          quality: lowPower ? 'medium' : 'high',
          onContextLost: () => { dispose(); if (!cancelled) setMode('fallback') },
        })

        io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() }, { threshold: 0 })
        io.observe(host)
        document.addEventListener('visibilitychange', sync)
        offIntro = onIntroPhaseChange(sync)
        sync()

        const c = canvas
        requestAnimationFrame(() => c.classList.add('is-ready'))
        setMode('webgl')
      } catch (err) {
        console.warn('[FluidBackground] WebGL unavailable, using CSS fallback.', err)
        dispose()
        if (!cancelled) setMode('fallback')
      }
    }, 120)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      dispose()
    }
  }, [reduced])

  return (
    <div ref={hostRef} className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
      <AuroraFallback active={mode !== 'webgl'} />
    </div>
  )
}
