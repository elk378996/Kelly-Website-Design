# Builder checklist (every AI Starter preview)

**Rule zero: fill in, never change layouts.** On a clone you only replace content (text, photos, links) inside the existing sections. You never rebuild, upload, add or remove layouts or sections. If the content doesn't fit, cut the content, not the layout. No layout JSON uploads.

Keep the brief, decisions, handoffs and blockers on **one ticket** for the request.

## Speed rules
1. One developer owns the whole build: four pages, branding, header, footer and QA in one Builder session.
2. Write **one copy brief up front** for the whole site, not page by page.
3. Fill every field on a page in one pass, then **save once per page**.
4. Plan every photo slot first, pick them in one pass, and import each image once.
5. Header, footer, logo and favicon once, at the end, in the Customizer.
6. Edit text in each element's own content fields, never as layout JSON or custom code.

## Steps

1. **Record the request.** Request ID, business name, services, service area, existing site, phone and form recipient, logo and colors, primary call to action, and SEO add-on yes/no. Flag missing facts. Don't write around gaps as if they were true.
2. **Confirm the source.** The clone must come from the master template "AI Starter site", never an old demo or another client's site.
3. **Quick-check the clone.** Pages, menu, images and form came over. Links work on the standalone URL. Service is one plain menu link (no dropdown). Don't click the visual-only "Approve & Go Live" strip.
4. **Write the brief.** Research the real business from the client's info, existing site and Google listing. Natural copy sized to the existing sections. Page titles and slugs, copy by Builder section, CTA labels and destinations, image direction. Mark unverified facts.
   - Without the SEO add-on: clear copy for business, services and location. Rank Math stays at defaults.
   - With the SEO add-on: page-by-page keyword map, SEO titles and descriptions, internal links, implemented and checked in Rank Math.
5. **Brand it.** Set the client's two brand colors in **YOOtheme Style > Global**: Primary, Secondary, Danger, Success and Warning backgrounds, plus Link and Link Hover. Check contrast. Use the supplied logo, or make a simple original wordmark in color and white. Replace the site icon.
6. **Fill the pages.** Work in existing sections and save and check one page at a time. Home keeps hero, featured services, reviews and CTA. Use only real approved reviews and hide the review block if there are none. If the Builder times out, stop and check what actually saved before retrying.
7. **Images.** Authorized client photos first, then Unsplash or Pexels for real photos. Use YOOtheme's icon picker for icons. Download images into the site (no remote URLs). Plan by slot, use no repeats across slots, and pick the hero first (horizontal, 1920 px or wider, clear space behind the text). Consistent crop ratios across cards. Accurate alt text.
8. **Remove demo data.** Search for the master's sample business name, placeholder phone and email, demo reviews, the demo city, lorem ipsum and source URLs, in the Builder, header, footer, media, form settings, menus and metadata.
9. **Address privacy.** Publish a street address only if the client ticked "Show my business address on the website". Otherwise show the city or service area only, with no map pin and no address in the schema.
10. **QA.** Verify the seven Global colors (a build still in the master's teal fails). Open every page at desktop, tablet and phone. Test links and images on the real preview URL. Submit a labeled test through the contact form and check the confirmation message. Test email delivery separately, to an internal inbox first. The preview stays unlisted, noindex and marked as a private preview.
11. **Hand off.** Post `Preview Ready · Request #<ID>` with the QA-passed link in the request thread. Client ops takes it from there.
12. **Launch gate.** Launch only after approval, the first Square payment and domain readiness are all recorded and checked. Keep the preview intact until launch QA passes on the live domain.

## Standing layout rules
- Home section order: menu, hero, intro, mission, services, reviews, CTA, recent projects, footer.
- One inner-page hero style for every inner page. The Home hero is the only different one.
- Keep the master's card grids exactly. Fill the existing tiles and don't add or remove any.
- Native YOOtheme and WPForms settings first. If a finishing touch is truly needed, use the smallest CSS possible, only in Customizer → Advanced → Custom Code on the **clone**.
- Internal links without a leading slash (`contact/`, `about/`) so they survive the domain switch.
- "Services" is a layout role, not a required label. Use the natural word for the business (Teams, Menu, Treatments, and so on).
