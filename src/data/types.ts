import type { LucideIcon } from 'lucide-react'

/** Shared shapes for the editable content in src/data/*. */
export interface NavItem {
  /** matches the id of the section element */
  id: string
  label: string
}

export interface Cta {
  label: string
  href: string
}

/** Heading + intro line shown at the top of a section. */
export interface SectionCopy {
  title: string
  lead: string
}

/** Restrained accent palette (all taken from the logo). */
export type Accent = 'magenta' | 'azure' | 'cyan'

export interface Domain {
  id: string
  name: string
  description: string
  icon: LucideIcon
  accent: Accent
}

export interface Member {
  id: string
  /** Full name, exactly as the member wants it shown. */
  name: string
  /** Profile photo, preferably a transparent cutout (WebP/PNG). File in public/members/. */
  image: string
  /** Where the card links to. Opens in a new tab. A site path ("/portfolios/x/index.html") or a full https URL. */
  portfolioUrl: string
  /** Optional role inside the club. Shown on the card only when provided. */
  role?: string
  /** Optional area of focus. Shown on the card only when provided. */
  specialization?: string
}

export interface ProjectImage {
  /** e.g. "/projects/my-project.webp" (file in public/projects/) */
  src: string
  /** Describes what the screenshot shows. */
  alt: string
}

export interface Project {
  id: string
  title: string
  description: string
  image?: ProjectImage
  technologies: readonly string[]
  github?: string
  demo?: string
}

export type SocialId = 'instagram' | 'facebook' | 'tiktok'

export interface SocialLink {
  id: SocialId
  label: string
  /** The club's real profile URL. Opens in a new tab. */
  href: string
}

export type EventStatus = 'upcoming' | 'past'

export interface ClubEvent {
  id: string
  title: string
  description: string
  /** ISO date, e.g. "2026-12-05" (or a full ISO timestamp). */
  date: string
  location: string
  /** Optional poster/photo, e.g. "/events/robotics-day.webp" (file in public/events/). */
  image?: { src: string; alt: string }
  /** Optional sign-up link; shown on upcoming events only. */
  registrationUrl?: string
  status: EventStatus
}

export interface Statistic {
  id: string
  label: string
  /** The verified number. Keep null until the club confirms it: null entries are never displayed. */
  value: number | null
  /** Optional suffix such as "+" (use only when the club says "more than N"). */
  suffix?: string
}
