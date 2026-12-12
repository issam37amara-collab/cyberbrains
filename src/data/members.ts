import type { Member } from './types'

/**
 * Club members shown in the Members showcase.
 *
 * ADD A MEMBER: append one entry below. The card, the carousel loop and the spacing are generated
 * automatically. Nothing else needs to change.
 *
 *   {
 *     id: 'first-last',                         // unique, url-safe
 *     name: 'First Last',                       // shown on the card
 *     image: '/members/first-last.webp',        // file in public/members/ (transparent cutout, ~600px wide)
 *     portfolioUrl: 'https://first-last.dev',   // opens in a new tab. A site path also works.
 *     role: 'President',                        // optional
 *     specialization: 'Web Development',        // optional
 *   }
 *
 * Leave the array empty and the section shows its "coming soon" state instead.
 *
 * Source of the entries below: the member files supplied by the project owner (members.zip).
 * Names are taken from each member's own portfolio page. Roles and specializations were not
 * supplied, so they are left out rather than guessed. Each portfolioUrl points at that member's
 * portfolio page, hosted with this site under public/portfolios/<id>/ (the explicit /index.html matters: a bare directory URL falls through to the SPA on some servers, including the Vite dev server). If a member publishes
 * their portfolio elsewhere, just replace the value with the real https URL.
 */
export const members: readonly Member[] = [
  {
    id: 'abderrahmene-mesmoudi',
    name: 'Abderrahmene Mesmoudi',
    image: '/members/abderrahmene-mesmoudi.webp',
    portfolioUrl: '/portfolios/abderrahmene-mesmoudi/index.html',
  },
  {
    id: 'khabradj-mimouna',
    name: 'Khabradj Mimouna',
    image: '/members/khabradj-mimouna.webp',
    portfolioUrl: '/portfolios/khabradj-mimouna/index.html',
  },
  {
    id: 'said-khaoula-soulaf',
    name: 'Saïd Khaoula Soulaf',
    image: '/members/said-khaoula-soulaf.webp',
    portfolioUrl: '/portfolios/said-khaoula-soulaf/index.html',
  },
  {
    id: 'abdelkader-chahmi',
    name: 'Abdelkader Chahmi',
    image: '/members/abdelkader-chahmi.webp',
    portfolioUrl: '/portfolios/abdelkader-chahmi/index.html',
  },
  {
    id: 'ishak-lessehal',
    name: 'Ishak Lessehal',
    image: '/members/ishak-lessehal.webp',
    portfolioUrl: '/portfolios/ishak-lessehal/index.html',
  },
  {
    id: 'melek-bourane',
    name: 'Melek Bourane',
    image: '/members/melek-bourane.webp',
    portfolioUrl: '/portfolios/melek-bourane/index.html',
  },
  {
    id: 'issam-amara',
    name: 'Issam Amara',
    image: '/members/issam-amara.webp',
    portfolioUrl: 'https://issam-dev-livid.vercel.app/',
  },
]

export const membersEmptyState = {
  title: 'Meet the minds behind Cyber Brains.',
  text: 'Member profiles will be introduced soon.',
}
