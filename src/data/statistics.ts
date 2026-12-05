import type { Statistic } from './types'

/**
 * Club statistics. SET A NUMBER ONLY WHEN IT IS VERIFIED.
 *
 * Entries with `value: null` are never displayed. While every value is null, the section shows an honest
 * "our numbers are on the way" state instead of counters. As soon as at least one entry has a real number,
 * the counters appear (animated once when scrolled into view; static for users who prefer reduced motion).
 *
 *   { id: 'members', label: 'Members', value: 42 }
 *   { id: 'projects', label: 'Projects', value: 12, suffix: '+' }   // suffix only if the club says "more than 12"
 *
 * No placeholder or estimated figures belong here.
 */
export const statistics: readonly Statistic[] = [
  { id: 'members', label: 'Members', value: null },
  { id: 'projects', label: 'Projects', value: null },
  { id: 'events', label: 'Events', value: null },
  { id: 'workshops', label: 'Workshops', value: null },
]
