import { club } from '../../data/club'
import { domains } from '../../data/domains'
import type { Accent } from '../../data/types'
import { Reveal } from '../ui/Reveal'
import { Glow, Section } from '../ui/Section'
import { SectionHeading } from '../ui/SectionHeading'

/** Tailwind needs complete class names, so the accent look-up is spelled out. */
const ACCENT: Record<Accent, { icon: string; glow: string }> = {
  magenta: { icon: 'text-magenta', glow: 'rgb(244 15 157 / 0.18)' },
  azure: { icon: 'text-azure', glow: 'rgb(66 129 236 / 0.2)' },
  cyan: { icon: 'text-cyan', glow: 'rgb(79 221 238 / 0.16)' },
}

/** Desktop grid is 12 columns, split into two balanced rows (7 domains -> 4 + 3). */
const SPAN: Record<number, string> = { 1: 'lg:col-span-12', 2: 'lg:col-span-6', 3: 'lg:col-span-4', 4: 'lg:col-span-3', 6: 'lg:col-span-2' }

export function Domains() {
  const copy = club.sections.domains
  const firstRow = Math.ceil(domains.length / 2)
  const secondRow = domains.length - firstRow

  return (
    <Section
      id="domains"
      labelledBy="domains-title"
      decor={<Glow className="-right-[20rem] top-[4%] size-[42rem]" color="rgb(163 6 221 / 0.14)" />}
    >
      <Reveal>
        <SectionHeading id="domains-title" title={copy.title} lead={copy.lead} />
      </Reveal>

      <Reveal delay={100} className="mt-12 sm:mt-16">
        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-12">
          {domains.map((d, i) => {
            const accent = ACCENT[d.accent]
            const Icon = d.icon
            const span = SPAN[i < firstRow ? firstRow : secondRow] ?? 'lg:col-span-4'
            return (
              <li
                key={d.id}
                className={`group relative overflow-hidden rounded-card border border-white/10 bg-white/[0.035] p-6 transition-[border-color,background-color] duration-300 ease-entrance hover:border-white/25 hover:bg-white/[0.06] sm:p-7 sm:max-lg:last:col-span-2 ${span}`}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 -top-12 size-56 rounded-full opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                  style={{ background: `radial-gradient(closest-side, ${accent.glow}, transparent)` }}
                />
                <span className={`relative flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] ${accent.icon}`}>
                  <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <h3 className="relative mt-7 text-[1.25rem] sm:mt-10 font-medium tracking-[-0.01em] text-heading">{d.name}</h3>
                <p className="relative mt-2 max-w-[28rem] text-[0.975rem] leading-relaxed text-body">{d.description}</p>
              </li>
            )
          })}
        </ul>
      </Reveal>
    </Section>
  )
}
