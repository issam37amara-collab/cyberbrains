import { CalendarDays } from 'lucide-react'
import { EventCard } from '../cards/EventCard'
import { club } from '../../data/club'
import { events } from '../../data/events'
import type { ClubEvent } from '../../data/types'
import { EmptyState } from '../ui/EmptyState'
import { Reveal } from '../ui/Reveal'
import { Glow, Section } from '../ui/Section'
import { SectionHeading } from '../ui/SectionHeading'
import { SocialLinks } from '../ui/SocialLinks'

/** Decorative only: a calendar at the centre of three faint orbits, one slow dot circling the outer ring. */
function HorizonVisual() {
  return (
    <div className="relative grid size-40 place-items-center sm:size-48">
      <span className="absolute inset-0 rounded-full border border-dashed border-white/15" />
      <span className="absolute inset-5 rounded-full border border-white/10" />
      <span className="orbit-slow absolute inset-0">
        <span className="absolute left-1/2 top-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan shadow-[0_0_14px_3px_rgb(79_221_238/0.6)]" />
      </span>
      <span className="absolute inset-10 rounded-full bg-[radial-gradient(circle,rgb(163_6_221/0.25),transparent_70%)]" />
      <span className="relative grid size-16 place-items-center rounded-2xl border border-white/15 bg-white/[0.06] text-cyan sm:size-[4.5rem]">
        <CalendarDays size={30} strokeWidth={1.5} />
      </span>
    </div>
  )
}

const byDate = (dir: 1 | -1) => (a: ClubEvent, b: ClubEvent) => dir * (new Date(a.date).getTime() - new Date(b.date).getTime())

export function Events() {
  const copy = club.events
  const upcoming = events.filter((e) => e.status === 'upcoming').sort(byDate(1))
  const past = events.filter((e) => e.status === 'past').sort(byDate(-1))

  return (
    <Section
      id="events"
      labelledBy="events-title"
      decor={<Glow className="-left-[24rem] top-[6%] size-[44rem]" color="rgb(79 221 238 / 0.10)" />}
    >
      <Reveal>
        <SectionHeading id="events-title" title={copy.title} lead={copy.lead} />
      </Reveal>

      <Reveal delay={100} className="mt-12 sm:mt-16">
        {events.length === 0 ? (
          <EmptyState visual={<HorizonVisual />} title={copy.emptyTitle} text={copy.emptyText}>
            <p className="text-[0.95rem] text-body">Find Cyber Brains on social media</p>
            <SocialLinks variant="icon" className="justify-center" />
          </EmptyState>
        ) : (
          <div className="space-y-14">
            {[{ title: 'Upcoming', list: upcoming }, { title: 'Past events', list: past }]
              .filter((g) => g.list.length > 0)
              .map((g) => (
                <div key={g.title}>
                  {(upcoming.length > 0 && past.length > 0) && <h3 className="mb-6 text-[1.25rem] font-medium text-heading">{g.title}</h3>}
                  <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {g.list.map((e) => (
                      <li key={e.id} className="flex"><EventCard event={e} /></li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}
      </Reveal>
    </Section>
  )
}
