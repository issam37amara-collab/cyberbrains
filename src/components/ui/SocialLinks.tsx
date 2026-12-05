import { socials } from '../../data/club'
import type { SocialId } from '../../data/types'
import { FacebookIcon, InstagramIcon, TikTokIcon } from './BrandIcons'

const ICONS: Record<SocialId, (p: { size?: number }) => React.ReactElement> = {
  instagram: InstagramIcon,
  facebook: FacebookIcon,
  tiktok: TikTokIcon,
}

interface SocialLinksProps {
  /** 'pill' = icon + platform name (Join section). 'icon' = round icon buttons (footer, empty states). */
  variant?: 'pill' | 'icon'
  className?: string
}

/** The club's real profiles from src/data/club.ts. External links always open in a new tab. */
export function SocialLinks({ variant = 'icon', className = '' }: SocialLinksProps) {
  const base =
    'glass inline-flex items-center justify-center rounded-full text-heading transition-[background-color,border-color,transform,box-shadow] duration-200 ease-entrance ' +
    'hover:-translate-y-px hover:border-white/30 hover:bg-white/[0.14] hover:shadow-[0_10px_30px_-12px_rgb(79_221_238/0.5)] active:translate-y-0 motion-reduce:transition-none motion-reduce:hover:transform-none'
  return (
    <ul className={`flex flex-wrap items-center gap-3 ${className}`}>
      {socials.map((s) => {
        const Icon = ICONS[s.id]
        return (
          <li key={s.id}>
            <a
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Cyber Brains on ${s.label} (opens in a new tab)`}
              className={`${base} ${variant === 'pill' ? 'h-12 gap-2.5 px-5 text-[0.95rem] font-medium' : 'size-11'}`}
            >
              <Icon size={variant === 'pill' ? 19 : 20} />
              {variant === 'pill' && <span>{s.label}</span>}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
