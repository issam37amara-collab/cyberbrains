import { club } from '../../data/club'
import { Reveal } from '../ui/Reveal'
import { Glow, Section } from '../ui/Section'

export function About() {
  const { about } = club
  return (
    <Section
      id="about"
      labelledBy="about-title"
      decor={
        <>
          <Glow className="-left-[22rem] top-[8%] size-[44rem]" color="rgb(244 15 157 / 0.13)" />
          <Glow className="-right-[24rem] bottom-[6%] size-[46rem]" color="rgb(66 129 236 / 0.15)" />
        </>
      }
    >
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-x-16">
        <Reveal className="lg:col-span-5">
          <h2 id="about-title" className="text-balance text-[clamp(2.25rem,5.4vw,4rem)] font-medium leading-[1.05] tracking-[-0.025em] text-heading">
            {about.title}
          </h2>
        </Reveal>

        <Reveal delay={120} className="space-y-6 lg:col-span-7 lg:pt-2">
          <p className="text-[1.3rem] leading-[1.5] tracking-[-0.005em] text-heading sm:text-[1.6rem]">{about.paragraphs[0]}</p>
          <p className="max-w-[40rem] text-[1.05rem] leading-relaxed text-body sm:text-[1.125rem]">{about.paragraphs[1]}</p>
        </Reveal>
      </div>

      {/* Mission and vision: one glass surface, two halves. Pink and blue mirror the two halves of the logo. */}
      <Reveal delay={150} className="mt-16 sm:mt-24">
        <div className="glass grid overflow-hidden rounded-card md:grid-cols-[1fr_auto_1fr]">
          <Statement label={about.mission.label} text={about.mission.text} dot="bg-magenta shadow-[0_0_14px_rgb(244_15_157/0.8)]" />
          <div aria-hidden="true" className="h-px bg-gradient-to-r from-magenta/50 via-white/15 to-azure/50 md:h-auto md:w-px md:bg-gradient-to-b" />
          <Statement label={about.vision.label} text={about.vision.text} dot="bg-azure shadow-[0_0_14px_rgb(66_129_236/0.85)]" />
        </div>
      </Reveal>
    </Section>
  )
}

function Statement({ label, text, dot }: { label: string; text: string; dot: string }) {
  return (
    <div className="p-7 sm:p-10 lg:p-14">
      <h3 className="flex items-center gap-2.5 text-[1rem] font-medium text-body">
        <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
        {label}
      </h3>
      <p className="mt-5 text-balance text-[1.35rem] leading-[1.4] tracking-[-0.01em] text-heading sm:text-[1.65rem]">{text}</p>
    </div>
  )
}
