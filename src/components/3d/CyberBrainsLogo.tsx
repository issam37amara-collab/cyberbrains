import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import poster from '../../assets/logo/cyber-brains-3d-poster.webp'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'
import { afterIntro } from '../../lib/intro'

// three.js + R3F live in their own chunk, fetched only after the page has painted.
const CyberBrainsScene = lazy(() => import('./CyberBrainsScene'))

/** How long a lost WebGL context may stay lost before we stop waiting for a restore. */
const RESTORE_GRACE_MS = 4000

const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches

/** Data-saver or a very low-memory device: keep the static logo and skip WebGL entirely. */
function isLowPower(): boolean {
  const n = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  return !!n.connection?.saveData || (n.deviceMemory !== undefined && n.deviceMemory <= 2)
}

/** Probed once per page: every probe creates (then drops) a real WebGL context, which is not free. */
let webglProbe: boolean | undefined
function webglAvailable(): boolean {
  if (webglProbe === undefined) webglProbe = probeWebgl()
  return webglProbe
}
function probeWebgl(): boolean {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') ?? c.getContext('webgl')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

/** Runs cb when the browser is idle (never blocks first paint). Returns a cancel function. */
function whenIdle(cb: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(cb, { timeout: 1500 })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(cb, 350)
  return () => window.clearTimeout(id)
}

/** true only while the element is on screen AND the tab is visible: the render loop pauses otherwise. */
function useIsActive(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true)
  const [tabVisible, setTabVisible] = useState(() => !document.hidden)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [ref])

  useEffect(() => {
    const onChange = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  return inView && tabVisible
}

/** Catches load/render errors from the 3D chunk or the scene and reports them once. */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown) {
    console.warn('[CyberBrainsLogo] 3D scene unavailable, showing the static logo.', error)
    this.props.onError()
  }
  render() { return this.state.failed ? null : this.props.children }
}

interface CyberBrainsLogoProps {
  /** Sizing/positioning classes. The component is always square. */
  className?: string
}

/**
 * The 3D Cyber Brains logo.
 *
 *  - A static render of the real GLB is the base layer: it is the loading state, and the
 *    fallback when WebGL is unavailable, fails, is lost, or when motion/data is restricted.
 *  - The live WebGL scene fades in over it once the model has drawn its first frame.
 *  - prefers-reduced-motion, data-saver and low-memory devices keep the static render only.
 */
export function CyberBrainsLogo({ className = '' }: CyberBrainsLogoProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const active = useIsActive(hostRef)
  const [load, setLoad] = useState(false)
  const [ready, setReady] = useState(false)
  const [staticOnly, setStaticOnly] = useState(false)
  const [lost, setLost] = useState(false)
  const lostTimer = useRef<number | undefined>(undefined)

  const live = load && !reduced && !staticOnly

  useEffect(() => {
    if (reduced || staticOnly) return
    // Wait for the opening intro, so loading three.js never stutters it.
    return afterIntro(() => whenIdle(() => {
      if (isLowPower() || !webglAvailable()) setStaticOnly(true)
      else setLoad(true)
    }))
  }, [reduced, staticOnly])

  // Stable callbacks: the scene must not see new function identities on every render of this component.
  const onReady = useCallback(() => setReady(true), [])
  const fail = useCallback(() => { setReady(false); setStaticOnly(true) }, [])

  // Context loss: show the static poster at once, give the browser a grace period to restore the
  // context (common after a mobile tab is backgrounded), and only then downgrade permanently.
  const onContextLost = useCallback(() => {
    setLost(true)
    window.clearTimeout(lostTimer.current)
    lostTimer.current = window.setTimeout(fail, RESTORE_GRACE_MS)
  }, [fail])
  const onContextRestored = useCallback(() => {
    window.clearTimeout(lostTimer.current)
    setLost(false)
  }, [])
  useEffect(() => () => window.clearTimeout(lostTimer.current), [])

  const showLive = live && ready && !lost

  return (
    <div ref={hostRef} className={`relative aspect-square ${className}`}>
      {/* soft brand glow behind the model (static, GPU-cheap) */}
      <div aria-hidden="true" className="logo-glow pointer-events-none absolute -inset-[8%] rounded-full" />

      <img
        src={poster}
        width={640}
        height={640}
        alt="Cyber Brains club logo"
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 size-full select-none object-contain"
        style={{ opacity: showLive ? 0 : 1, transition: showLive ? 'opacity 0ms linear 650ms' : 'none' }}
        draggable={false}
      />

      {live && (
        <SceneBoundary onError={fail}>
          <Suspense fallback={null}>
            <div
              aria-hidden="true"
              className="absolute inset-0 transition-opacity duration-700 ease-out"
              style={{ opacity: ready ? 1 : 0 }}
            >
              <CyberBrainsScene
                active={active}
                motion="sway"
                pointerTilt={finePointer()}
                maxDpr={coarsePointer() ? 1.5 : 2}
                onReady={onReady}
                onContextLost={onContextLost}
                onContextRestored={onContextRestored}
              />
            </div>
          </Suspense>
        </SceneBoundary>
      )}
    </div>
  )
}
