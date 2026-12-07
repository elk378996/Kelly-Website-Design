# Design approach

## Principles
1. **Fill in, never redesign.** A Starter's speed and quality come from a proven master layout. Agents change content, colors and images, never structure.
2. **Native first.** Use YOOtheme Pro Builder and Style settings, and WPForms settings, before any code. Custom CSS is the last resort, kept minimal, and goes only in the clone's Customizer custom-code box.
3. **Don't change the style unless directed.** Restyling beyond the request is out of scope, even when it looks like an improvement.
4. **Measured QA.** Check every page at 1440, 1024 and 375 px wide, including padding, crops, the mobile menu and readable hero text.

## Page structure
- **Home order (always):** Header (menu) → Hero → Introduction → About/Mission → Services → Reviews → Call To Action → Recent Projects → Footer.
- **Home hero ≠ inner hero.** Home uses a Home hero. Every inner page (Service, About, Contact) shares **one** inner-page hero style.
- **Header and footer** are chosen once and used on every page.
- On a Starter clone, card grids keep exactly the master's tiles. On custom (non-Starter) work, an odd-count card grid gets a call-to-action tile to make it even.

## Brand application
- Set the client's two brand colors in **Style > Global**: Primary and Secondary backgrounds, complementary Danger, Success and Warning, plus Link and Link Hover. Then verify buttons, hovers, form states and contrast at every breakpoint.
- Optionally preview a native YOOtheme Styler preset if its buttons suit the brand, then re-check the seven Global colors.
- Use the client's logo, or a simple original wordmark in color and white. Replace the site icon.

## Photography
- Authorized client photos first, then free-license stock (Unsplash, Pexels), with the source recorded. No paid stock on a Starter unless approved.
- Plan by slot: no image reused across different slots, a horizontal hero of 1920 px or wider, consistent card ratios, and team photos that look like the trade.

## KWD Design Library
A style-neutral library of reusable YOOtheme Pro parts, organized by page and section so any agent can pick parts for a custom build:

| Page | Sections (number of options) |
|---|---|
| Home | Header/menu (6), Hero (8), Introduction (3), About/Mission (4), Services (5), Reviews (3), Call To Action (5), Recent Projects (5), Footer (5) |
| Inner pages | Hero/Banner (6), About (4), Services (5), Contact (5), FAQ (5), Pricing (1) |

The library has 60 entries: 56 parts and 4 header recipes. Each part has a `metadata.json` with its role (for example `hero.role`: home, inner or shared), so agents assemble pages by rule instead of by guesswork. Library parts are for custom sites. **Starter clones never import library layouts.** The library files themselves are not in this repo, because they are built with YOOtheme Pro.
