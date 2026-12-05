import { Code, ExternalLink } from 'lucide-react'
import type { Project } from '../../data/types'
import { GithubIcon } from '../ui/BrandIcons'
import { Button } from '../ui/Button'

export function ProjectCard({ project }: { project: Project }) {
  const { title, description, image, technologies, github, demo } = project
  return (
    <article className="group flex w-full flex-col overflow-hidden rounded-card border border-white/10 bg-white/[0.035] transition-[border-color,background-color] duration-300 ease-entrance hover:border-white/25 hover:bg-white/[0.06]">
      <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-violet/25 via-ink to-azure/25">
        {image ? (
          <img
            src={image.src}
            alt={image.alt}
            loading="lazy"
            decoding="async"
            className="size-full object-cover transition-transform duration-700 ease-entrance group-hover:scale-[1.035]"
          />
        ) : (
          <div aria-hidden="true" className="grid size-full place-items-center text-white/25">
            <Code size={44} strokeWidth={1.25} />
          </div>
        )}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/60 to-transparent" />
      </div>

      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <h3 className="text-[1.4rem] font-medium leading-snug tracking-[-0.015em] text-heading">{title}</h3>
        <p className="mt-3 text-[1rem] leading-relaxed text-body">{description}</p>

        {technologies.length > 0 && (
          <ul aria-label="Technologies used" className="mt-5 flex flex-wrap gap-2">
            {technologies.map((t) => (
              <li key={t} className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[0.8rem] text-body">{t}</li>
            ))}
          </ul>
        )}

        {(demo || github) && (
          <div className="mt-auto flex flex-wrap gap-3 pt-6">
            {demo && (
              <Button href={demo} size="sm" external className="gap-2">
                Live demo <ExternalLink size={16} aria-hidden="true" />
              </Button>
            )}
            {github && (
              <Button href={github} size="sm" variant="glass" external className="gap-2">
                <GithubIcon size={17} /> Source code
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  )
}
