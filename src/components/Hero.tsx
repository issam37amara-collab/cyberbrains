import { club } from '../data/club'
import { CyberBrainsLogo } from './3d/CyberBrainsLogo'
import { FluidBackground } from './background/FluidBackground'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { RevealWords } from './ui/RevealWords'

const d = (ms: number) => ({ '--d': `${ms}ms` }) as React.CSSProperties

export function Hero() {
  const { hero } = club
  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden bg-ink px-5 pb-20 pt-24 sm:px-10 sm:pb-24 sm:pt-28 [@media(max-height:600px)]:pb-8 [@media(max-height:600px)]:pt-[5.25rem]"
    >
      <FluidBackground />
      <div className="scrim pointer-events-none absolute inset-0 z-[1]" aria-hidden="true" />

      {/* Stacked (logo above text, centred) below lg; two columns (text left, logo right) from lg. */}
      <div className="relative z-10 mx-auto grid w-full max-w-[80rem] justify-items-center gap-y-[clamp(0.25rem,1.6svh,1.25rem)] text-center lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:justify-items-stretch lg:gap-x-12 lg:text-left">
        <div className="rise order-1 lg:order-2 lg:justify-self-center" style={{ ...d(120), '--y': '1.5rem' } as React.CSSProperties}>
          <CyberBrainsLogo className="w-[clamp(7rem,min(54vw,30svh),15rem)] md:w-[clamp(12rem,min(48vw,32svh),22rem)] lg:w-[clamp(18rem,min(38vw,66svh),36rem)]" />
        </div>

        <div className="order-2 flex w-full max-w-[52rem] flex-col items-center lg:order-1 lg:items-start">
          <Badge className="rise mt-[clamp(0.5rem,2svh,1.5rem)] lg:mt-0" style={d(420)}>{club.badge}</Badge>

          <h1 id="hero-title" className="mt-[clamp(0.875rem,2.6svh,1.75rem)] text-[clamp(2.125rem,min(8.2vw,9.5svh),5rem)] font-medium leading-[1.08] tracking-[-0.02em] text-heading [text-shadow:0_2px_24px_rgb(4_5_12/0.5)] lg:text-[clamp(2.75rem,min(5.2vw,9.5svh),4.5rem)]">
            <RevealWords text={hero.headline} delay={560} stagger={85} />
          </h1>

          <p className="mt-[clamp(0.75rem,2.2svh,1.5rem)] max-w-[34rem] text-[1rem] leading-relaxed text-body [text-shadow:0_1px_16px_rgb(4_5_12/0.7)] sm:text-[1.15rem] lg:text-[1.2rem]">
            <RevealWords text={hero.description} delay={1250} stagger={22} duration={600} distance="0.9rem" />
          </p>

          <div className="rise mt-[clamp(1.25rem,4svh,2.5rem)] flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row sm:gap-4 lg:justify-start" style={d(1750)}>
            <Button href={hero.primaryCta.href} className="w-full sm:w-auto">{hero.primaryCta.label}</Button>
            <Button href={hero.secondaryCta.href} variant="glass" className="w-full sm:w-auto">{hero.secondaryCta.label}</Button>
          </div>
        </div>
      </div>

      <a
        href="#about"
        aria-label="Scroll to the About section"
        className="rise absolute bottom-6 left-1/2 z-10 flex h-12 w-11 -translate-x-1/2 items-center justify-center sm:bottom-8 [@media(max-height:600px)]:hidden"
        style={d(2100)}
      >
        <span aria-hidden="true" className="relative block h-10 w-px overflow-hidden bg-white/20">
          <span className="cue-dot absolute inset-x-0 top-0 block h-4 bg-gradient-to-b from-transparent via-cyan to-transparent" />
        </span>
      </a>
    </section>
  )
}
