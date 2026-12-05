import type { ClubEvent } from './types'

/**
 * Club events. The Events section displays whatever is in this array, with no redesign needed.
 * While it is empty, the section shows its "something exciting is on the horizon" state.
 *
 * ADD AN EVENT: append an entry. Upcoming events are listed first (soonest first), then past events
 * (most recent first).
 *
 *   {
 *     id: 'intro-workshop',                       // unique, url-safe
 *     title: 'Intro to Web Development',
 *     description: 'One or two sentences about the event.',
 *     date: '2026-12-05',                         // ISO date
 *     location: 'Room B12, Faculty of Sciences',  // real venue (or "Online")
 *     image: { src: '/events/intro-workshop.webp', alt: 'Participants at the workshop' }, // optional, file in public/events/
 *     registrationUrl: 'https://forms.example/xyz', // optional, shown on upcoming events only
 *     status: 'upcoming',                         // 'upcoming' | 'past'
 *   }
 *
 * Only add real events: nothing here is invented.
 */
export const events: readonly ClubEvent[] = []
