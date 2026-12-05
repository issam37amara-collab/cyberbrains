import { FolderGit2 } from 'lucide-react'
import { ProjectCard } from '../cards/ProjectCard'
import { club } from '../../data/club'
import { projects, projectsEmptyState } from '../../data/projects'
import { EmptyState } from '../ui/EmptyState'
import { Reveal } from '../ui/Reveal'
import { Glow, Section } from '../ui/Section'
import { SectionHeading } from '../ui/SectionHeading'

/** Decorative only: an empty, dashed project slot. */
function ProjectSlot() {
  return (
    <span className="grid size-16 place-items-center rounded-2xl border border-dashed border-white/25 bg-white/[0.03] text-cyan">
      <FolderGit2 size={26} strokeWidth={1.5} />
    </span>
  )
}

export function Projects() {
  const copy = club.sections.projects
  return (
    <Section
      id="projects"
      labelledBy="projects-title"
      decor={<Glow className="-right-[22rem] top-[6%] size-[44rem]" color="rgb(244 15 157 / 0.11)" />}
    >
      <Reveal>
        <SectionHeading id="projects-title" title={copy.title} lead={copy.lead} />
      </Reveal>

      <Reveal delay={100} className="mt-12 sm:mt-16">
        {projects.length > 0 ? (
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <li key={p.id} className="flex">
                <ProjectCard project={p} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState visual={<ProjectSlot />} title={projectsEmptyState.title} text={projectsEmptyState.text} />
        )}
      </Reveal>
    </Section>
  )
}
