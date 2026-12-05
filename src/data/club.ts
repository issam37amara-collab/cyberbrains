import type { Cta, NavItem, SectionCopy, SocialLink } from './types'

/**
 * The club's real social profiles. These exact URLs were supplied by the club; do not replace them with
 * guessed ones. Order matters: the first entry is the default "Join Us" destination.
 */
export const socials: readonly SocialLink[] = [
  { id: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/cyber_brain_club/?hl=en' },
  { id: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/share/1QoFiu2GYg/' },
  { id: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/@cyber.brins.club?lang=en' },
]

/**
 * Central club configuration. Edit values here, not inside components.
 * Empty strings mean "not provided yet": the UI shows an honest fallback
 * instead of a fake link.
 */
export const club = {
  name: 'Cyber Brains',
  badge: 'University Technology Club',
  slogan: 'Think Beyond. Build the Future.',

  hero: {
    // Use "\n" to control the line break in the headline.
    headline: 'Think Beyond.\nBuild the Future.',
    description:
      'A community of passionate minds exploring technology, sharing knowledge, and transforming ideas into innovative solutions.',
    primaryCta: { label: 'Explore Our Community', href: '#about' } satisfies Cta,
    secondaryCta: { label: 'Meet Our Members', href: '#members' } satisfies Cta,
  },

  about: {
    title: 'Curious minds, building together.',
    paragraphs: [
      'Cyber Brains is a technology-driven student community that brings together curious minds and passionate students to explore the world of technology, develop practical skills, and transform creative ideas into meaningful projects.',
      'Through workshops, collaborative projects, technical events, and knowledge sharing, we encourage our members to learn, experiment, innovate, and grow together.',
    ],
    mission: {
      label: 'Our mission',
      text: 'To inspire students to learn, create, collaborate, and transform technological ideas into real-world solutions.',
    },
    vision: {
      label: 'Our vision',
      text: "To shape a generation of creative thinkers and future innovators who push boundaries and build tomorrow's technology.",
    },
  },

  /** Heading + intro for the sections that list content from src/data/*. */
  sections: {
    domains: {
      title: 'The fields we explore.',
      lead: 'Our community spans the areas below. Explore them all, or go deep on one.',
    },
    members: {
      title: 'The people behind Cyber Brains.',
      lead: 'Students who learn, build, and share what they know.',
    },
    projects: {
      title: 'Things we build.',
      lead: 'Projects created by Cyber Brains members, along with the tools behind them.',
    },
  } satisfies Record<string, SectionCopy>,

  /**
   * Where every "Join Us" button goes. Defaults to the club's Instagram profile (the first social link).
   * Set it to another URL, or to '#apply' to scroll to the on-page application form instead.
   */
  joinUrl: socials[0].href as string,
  contactEmail: '',

  events: {
    title: 'Our Events',
    lead: 'Workshops, competitions, and meetups that bring the Cyber Brains community together.',
    emptyTitle: 'Something exciting is on the horizon.',
    emptyText: 'Workshops, competitions, and new experiences are coming. Follow Cyber Brains to stay updated.',
  },
  statistics: {
    title: 'Our impact, in numbers.',
    lead: 'Figures from the club, published only once they are verified.',
    emptyTitle: 'Our numbers are on the way.',
    emptyText: 'We only share figures we can stand behind. Verified club statistics will appear here as Cyber Brains grows.',
  },
  join: {
    title: 'Your next idea starts here.',
    lead: 'Explore technology, share your knowledge, build real projects, and grow alongside a community of curious minds.',
    followLabel: 'Follow the club',
  },
} as const

export const navItems: readonly NavItem[] = [
  { id: 'about', label: 'About' },
  { id: 'domains', label: 'Domains' },
  { id: 'members', label: 'Members' },
  { id: 'projects', label: 'Projects' },
  { id: 'events', label: 'Events' },
]

/** Where the "Join" buttons point: the configured form, else mailto, else the on-page section. */
export function joinHref(): string {
  if (club.joinUrl) return club.joinUrl
  if (club.contactEmail) return `mailto:${club.contactEmail}`
  return '#join'
}
