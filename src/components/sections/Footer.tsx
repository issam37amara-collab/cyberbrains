import { club, navItems } from '../../data/club'
import logo from '../../assets/logo/cyber-brains-3d-nav.webp' // static render of the real GLB (no extra WebGL context)
import { SocialLinks } from '../ui/SocialLinks'

const quickLinks = [...navItems, { id: 'join', label: 'Join' }]

export function Footer() {
  const year = new Date().getFullYear()
  return (
    <footer className="relative border-t border-white/10 bg-ink">
      <div className="mx-auto grid w-full max-w-[80rem] gap-12 px-5 py-14 sm:px-10 md:grid-cols-[1.4fr_1fr_1fr] md:py-16">
        <div>
          <a href="#top" className="inline-flex items-center gap-3 text-[1.25rem] font-medium tracking-[-0.01em] text-heading" aria-label={`${club.name}: back to top`}>
            <img src={logo} width={128} height={128} alt="" className="size-11" loading="lazy" decoding="async" />
            {club.name}
          </a>
          <p className="mt-4 max-w-[22rem] text-[1.05rem] leading-relaxed text-body">{club.slogan}</p>
        </div>

        <nav aria-label="Footer">
          <h2 className="text-[0.95rem] font-medium text-heading">Quick links</h2>
          <ul className="mt-4 space-y-2.5">
            {quickLinks.map((l) => (
              <li key={l.id}>
                <a href={`#${l.id}`} className="inline-block py-0.5 text-[1rem] text-body transition-colors hover:text-heading">{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="text-[0.95rem] font-medium text-heading">Follow us</h2>
          <SocialLinks variant="icon" className="mt-4" />
        </div>
      </div>

      <div className="border-t border-white/10">
        <p className="mx-auto w-full max-w-[80rem] px-5 py-6 text-[0.92rem] text-body sm:px-10">
          © {year} {club.name}. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
