import { Reveal } from './Reveal'
import { InstagramIcon } from './BrandIcons'

/** Exact destination supplied by the club. Do not replace it with the profile URL. */
const INSTAGRAM_DM_URL = 'https://ig.me/j/u6w4VSjy1LOqSKiZ/'
/** Served as-is from public/ (no processing): 579x559, white background baked into the image. */
const QR_SRC = '/images/instagram-qr.jfif'

export function InstagramQrCard() {
  return (
    <Reveal className="relative mx-auto mt-12 w-full max-w-[34rem] lg:mt-16">
      <section aria-labelledby="instagram-qr-title" className="glass relative overflow-hidden rounded-[1.75rem] p-6 text-center sm:p-9">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_55%_at_50%_0%,rgb(244_15_157/0.16),transparent_70%),radial-gradient(60%_50%_at_50%_100%,rgb(163_6_221/0.16),transparent_70%)]" />
        <div className="relative flex flex-col items-center">
          <h3 id="instagram-qr-title" className="text-balance text-[clamp(1.5rem,3.4vw,2rem)] font-medium leading-tight tracking-[-0.02em] text-heading">
            Follow Cyber Brains on Instagram
          </h3>
          <p className="mt-3 max-w-[26rem] text-[1rem] leading-relaxed text-body">
            Scan the QR code to visit our Instagram and stay connected with our community.
          </p>

          <div className="mt-7 w-full max-w-[18rem] rounded-2xl bg-white p-3 shadow-[0_18px_50px_-18px_rgb(244_15_157/0.55)] ring-1 ring-white/40 sm:max-w-[20rem]">
            <img
              src={QR_SRC}
              width={579}
              height={559}
              alt="QR code that opens the Cyber Brains Instagram profile when scanned"
              loading="lazy"
              decoding="async"
              className="block h-auto w-full object-contain"
            />
          </div>

          <a
            href={INSTAGRAM_DM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-8 inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#a306dd] to-[#d10b8c] px-7 text-[1rem] font-semibold text-white shadow-[0_12px_32px_-12px_rgb(244_15_157/0.7)] ring-1 ring-white/25 transition-[transform,box-shadow,filter] duration-200 hover:-translate-y-px hover:brightness-110 active:translate-y-0 motion-reduce:transition-none motion-reduce:hover:transform-none"
          >
            <InstagramIcon size={20} />
            <span>Message Us on Instagram</span>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </section>
    </Reveal>
  )
}
