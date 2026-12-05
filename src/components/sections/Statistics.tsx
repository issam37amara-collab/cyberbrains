import { ChartNoAxesColumn } from 'lucide-react'
import { club } from '../../data/club'
import { statistics } from '../../data/statistics'
import { CountUp } from '../ui/CountUp'
import { EmptyState } from '../ui/EmptyState'
import { Reveal } from '../ui/Reveal'
import { Glow, Section } from '../ui/Section'
import { SectionHeading } from '../ui/SectionHeading'

/** Decorative only: three bars inside a ring. */
function BarsVisual() {
  return (
    <span className="relative grid size-24 place-items-center rounded-full border border-dashed border-white/20">
      <span className="grid size-14 place-items-center rounded-2xl border border-white/15 bg-white/[0.06] text-azure">
        <ChartNoAxesColumn size={28} strokeWidth={1.5} />
      </span>
    </span>
  )
}

export function Statistics() {
  const copy = club.statistics
  // Only verified numbers are ever shown: entries whose value is still null are skipped.
  const verified = statistics.filter((s): s is typeof s & { value: number } => typeof s.value === 'number' && Number.isFinite(s.value) && s.value >= 0)

  return (
    <Section
      id="statistics"
      labelledBy="statistics-title"
      decor={<Glow className="-right-[24rem] top-[10%] size-[42rem]" color="rgb(66 129 236 / 0.11)" />}
    >
      <Reveal>
        <SectionHeading id="statistics-title" title={copy.title} lead={copy.lead} />
      </Reveal>

      <Reveal delay={100} className="mt-12 sm:mt-16">
        {verified.length === 0 ? (
          <EmptyState visual={<BarsVisual />} title={copy.emptyTitle} text={copy.emptyText} />
        ) : (
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {verified.map((s) => (
              <div key={s.id} className="rounded-card border border-white/10 bg-white/[0.035] p-7">
                <dd className="bg-gradient-to-r from-cyan to-azure bg-clip-text text-[clamp(2.5rem,5vw,3.5rem)] font-medium leading-none tracking-[-0.03em] text-transparent">
                  <CountUp value={s.value} suffix={s.suffix} />
                </dd>
                <dt className="mt-3 text-[1.05rem] text-body">{s.label}</dt>
              </div>
            ))}
          </dl>
        )}
      </Reveal>
    </Section>
  )
}
