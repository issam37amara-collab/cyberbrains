import { UserRound } from 'lucide-react'
import { club } from '../../data/club'
import { members, membersEmptyState } from '../../data/members'
import { MembersShowcase } from '../members/MembersShowcase'
import { EmptyState } from '../ui/EmptyState'
import { Reveal } from '../ui/Reveal'
import { Glow, Section } from '../ui/Section'
import { SectionHeading } from '../ui/SectionHeading'

/** Decorative only: three outlined avatar slots, no names or faces. */
function AvatarSlots() {
  const ring = ['border-magenta/50', 'border-violet/60', 'border-azure/50']
  return (
    <div className="flex -space-x-2">
      {ring.map((c) => (
        <span key={c} className={`grid size-14 place-items-center rounded-full border bg-ink text-white/40 ring-4 ring-[#0b0c16] ${c}`}>
          <UserRound size={24} strokeWidth={1.5} />
        </span>
      ))}
    </div>
  )
}

export function Members() {
  const copy = club.sections.members
  const hasMembers = members.length > 0
  return (
    <Section
      id="members"
      labelledBy="members-title"
      decor={
        <>
          <Glow className="-left-[22rem] top-[10%] size-[42rem]" color="rgb(66 129 236 / 0.13)" />
          {hasMembers && <Glow className="-right-[26rem] top-[38%] size-[46rem]" color="rgb(163 6 221 / 0.12)" />}
        </>
      }
      // the showcase runs edge to edge, outside the width-limited container
      bleed={
        hasMembers && (
          <Reveal delay={100} className="mt-8 sm:mt-12">
            <MembersShowcase members={members} />
          </Reveal>
        )
      }
    >
      <Reveal>
        <SectionHeading id="members-title" title={copy.title} lead={copy.lead} />
      </Reveal>

      {!hasMembers && (
        <Reveal delay={100} className="mt-12 sm:mt-16">
          <EmptyState visual={<AvatarSlots />} title={membersEmptyState.title} text={membersEmptyState.text} />
        </Reveal>
      )}
    </Section>
  )
}
