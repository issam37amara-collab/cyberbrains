interface SectionHeadingProps {
  id: string
  title: string
  lead?: string
  className?: string
}

export function SectionHeading({ id, title, lead, className = '' }: SectionHeadingProps) {
  return (
    <div className={`max-w-[46rem] ${className}`}>
      <h2 id={id} className="text-balance text-[clamp(2rem,4.8vw,3.5rem)] font-medium leading-[1.08] tracking-[-0.02em] text-heading">
        {title}
      </h2>
      {lead && <p className="mt-5 max-w-[34rem] text-[1.05rem] leading-relaxed text-body sm:text-[1.15rem]">{lead}</p>}
    </div>
  )
}
