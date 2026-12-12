/**
 * Shared state of the opening logo intro, kept on <html data-intro="…"> so CSS can read it too.
 *   playing   intro covers the page; page entrance animations are held
 *   revealing logo has landed, the overlay is fading out
 *   done      finished
 * No attribute at all means the intro did not run on this page load.
 */
export type IntroPhase = 'playing' | 'revealing' | 'done'

const SEEN_KEY = 'cb-intro-seen'
const PHASE_EVENT = 'cb:intro-phase'

/** Once per browser tab session; never for reduced motion or a deep link to a section. Read-only. */
export function shouldPlayIntro(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  if (window.location.hash && window.location.hash !== '#top') return false
  try {
    return sessionStorage.getItem(SEEN_KEY) === null
  } catch {
    return true
  }
}

export function markIntroSeen(): void {
  try { sessionStorage.setItem(SEEN_KEY, '1') } catch { /* storage blocked: the intro may replay */ }
}

export function setIntroPhase(phase: IntroPhase): void {
  document.documentElement.dataset.intro = phase
  window.dispatchEvent(new Event(PHASE_EVENT))
}

/** True while the overlay is opaque, so nothing behind it can be seen. */
export function introCoversPage(): boolean {
  return document.documentElement.dataset.intro === 'playing'
}

export function onIntroPhaseChange(cb: () => void): () => void {
  window.addEventListener(PHASE_EVENT, cb)
  return () => window.removeEventListener(PHASE_EVENT, cb)
}

/** Runs `start` now, or once the intro is over. `start` returns its own cancel function. */
export function afterIntro(start: () => () => void): () => void {
  const phase = document.documentElement.dataset.intro
  if (!phase || phase === 'done') return start()
  let cancel: (() => void) | undefined
  const off = onIntroPhaseChange(() => {
    if (document.documentElement.dataset.intro !== 'done') return
    off()
    cancel = start()
  })
  return () => {
    off()
    cancel?.()
  }
}
