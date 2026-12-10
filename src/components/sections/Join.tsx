import { ArrowDown } from 'lucide-react'
import { club } from '../../data/club'
import { MembershipApplicationForm } from '../forms/MembershipApplicationForm'
import { Reveal } from '../ui/Reveal'
import { InstagramQrCard } from '../ui/InstagramQrCard'
import { Glow, Section } from '../ui/Section'
import { SocialLinks } from '../ui/SocialLinks'

export function Join() {
  const copy = club.join
  return (
    <Section
      id="join"
      labelledBy="join-title"
      decor={
        <>
          <Glow className="-left-[20rem] top-[4%] size-[46rem]" color="rgb(244 15 157 / 0.14)" />
          <Glow className="-right-[22rem] bottom-[2%] size-[48rem]" color="rgb(66 129 236 / 0.16)" />
        </>
      }
    >
      <Reveal>
        <div className="glass relative overflow-hidden rounded-[2rem] p-6 sm:p-10 lg:p-14">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_0%_0%,rgb(163_6_221/0.18),transparent_70%),radial-gradient(60%_60%_at_100%_100%,rgb(79_221_238/0.10),transparent_70%)]" />
          <div className="relative grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <h2 id="join-title" className="text-balance text-[clamp(2.25rem,5.2vw,3.75rem)] font-medium leading-[1.05] tracking-[-0.025em] text-heading">
                {copy.title}
              </h2>
              <p className="mt-5 max-w-[30rem] text-[1.05rem] leading-relaxed text-body sm:text-[1.15rem]">{copy.lead}</p>

              <p className="mb-3 mt-9 text-[0.95rem] text-body">{copy.followLabel}</p>
              <SocialLinks variant="pill" />

              <a href="#apply" className="mt-9 inline-flex items-center gap-2 text-[0.98rem] text-heading underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-cyan">
                Prefer to apply directly? Fill in the form <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>

            <div id="apply" className="scroll-mt-28">
              <MembershipApplicationForm />
            </div>
          </div>

          <InstagramQrCard />
        </div>
      </Reveal>
    </Section>
  )
}
