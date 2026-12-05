import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react'
import type { ClubEvent } from '../../data/types'
import { Button } from '../ui/Button'

/** Date-only ISO strings are calendar dates: format them in UTC so they never shift a day with the visitor's timezone. */
export function formatEventDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', ...(iso.length === 10 ? { timeZone: 'UTC' } : {}) }).format(d)
}

export function EventCard({ event }: { event: ClubEvent }) {
  const { title, description, date, location, image, registrationUrl, status } = event
  const upcoming = status === 'upcoming'
  return (
    <article className="group flex w-full flex-col overflow-hidden rounded-card border border-white/10 bg-white/[0.035] transition-[border-color,background-color] duration-300 ease-entrance hover:border-white/25 hover:bg-white/[0.06]">
      {image && (
        <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-violet/25 via-ink to-azure/25">
          <img src={image.src} alt={image.alt} loading="lazy" decoding="async" className="size-full object-cover transition-transform duration-700 ease-entrance group-hover:scale-[1.035] motion-reduce:transition-none" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <span className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-[0.8rem] font-medium ${upcoming ? 'border-cyan/40 bg-cyan/10 text-cyan' : 'border-white/15 bg-white/[0.05] text-body'}`}>
          {upcoming ? 'Upcoming' : 'Past event'}
        </span>
        <h3 className="mt-4 text-[1.4rem] font-medium leading-snug tracking-[-0.015em] text-heading">{title}</h3>
        <dl className="mt-3 space-y-1.5 text-[0.95rem] text-body">
          <div className="flex items-center gap-2.5"><dt className="sr-only">Date</dt><CalendarDays size={16} aria-hidden="true" className="shrink-0 text-azure" /><dd><time dateTime={date}>{formatEventDate(date)}</time></dd></div>
          <div className="flex items-center gap-2.5"><dt className="sr-only">Location</dt><MapPin size={16} aria-hidden="true" className="shrink-0 text-magenta" /><dd>{location}</dd></div>
        </dl>
        <p className="mt-4 text-[1rem] leading-relaxed text-body">{description}</p>
        {upcoming && registrationUrl && (
          <div className="mt-auto pt-6">
            <Button href={registrationUrl} size="sm" external className="gap-2">Register <ArrowUpRight size={16} aria-hidden="true" /></Button>
          </div>
        )}
      </div>
    </article>
  )
}
