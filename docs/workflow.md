# AI Starter workflow: request to launch

One request ID follows the job from start to finish. The WPForms entry ID of the Free Demo request is used on the job record, the preview, the approval, the subscription, the domain order and the launch.

## The offer (what every stage protects)

- Exactly four pages: **Home, Service, About, Contact**. There is one package and no "Expanded" tier.
- **$598 per year** through a Square subscription, charged only after the client approves the finished preview. Optional **$299 SEO add-on** (keyword and competitor research, Rank Math optimization).
- First-year domain included. Google Analytics and Search Console set up at launch with the client's authorization.
- A free preview, then a **72-hour review window** that starts when the "Your site is ready" email is sent.
- No hands-on support included. Support is billed hourly when requested.

## Stages

### 1. Request comes in → project manager prepares a standalone demo
- The client submits the Free Demo form. WordPress stores the full entry. Only the entry ID is posted to the private team channel, so no personal data ever sits in Slack.
- The project manager (Sandra) creates a **new standalone WordPress site** on a temporary staging URL, connects it to ManageWP, and clones the read-only master template **"AI Starter site"** onto it.
- Before pinging the builder she checks four things: the agency admin login exists, search engines are discouraged (noindex), ManageWP one-click login works, and the cloned YOOtheme pages, global styles and media are intact.
- Then she posts `Mark handoff: standalone ready #<ID>` in the request thread with the staging URL and the template used. **No password ever goes in Slack.**

### 2. Builder builds the preview
- The builder (Mark) verifies the request and builds **only on that clone**, following [build-checklist.md](build-checklist.md): one copy brief, brand colors, logo, photos, then fill in all four pages. He never changes the layout.
- Measured QA runs at 1440, 1024 and 375 px, plus a form submission test.
- In parallel, client ops (Mike) collects the client's first and backup domain choices. The project manager checks availability and price (a lookup does not reserve a domain).

### 3. Preview Ready → client ops emails the client
- The builder posts `Preview Ready · Request #<ID>` with the QA-passed preview link in the same thread. This wakes client ops.
- Client ops sends one short email from the business address with **View Your Site** and **Review & Accept** links. No payment link yet. The send time starts the 72-hour window.

### 4. Client accepts → one Square subscription checkout
- The acceptance step is tied to the original request and the exact preview version, and shows site, package, domain and total. Just opening the link, or having agreed to the demo terms, is **not** approval.
- After verified acceptance (`Client Approved · Request #<ID>`), client ops sends one Square subscription checkout link. Square collects billing details and the card. It charges $598 now and renews yearly until cancelled.
- In our test runs, the demo has no Approve button. Acceptance happens only through the Square link in the preview email, and client ops builds each link by hand from the form entry.

### 5. Payment verified → domain
- Client ops records verified payment on the job (an enrollment alone is not payment).
- The project manager rechecks and registers the approved domain (purchases need the owner's yes), or coordinates DNS if the client already owns it, and points it at the **same standalone site**. There is no copy or migration. If the domain or its price changed, client ops gets the client's OK before anything else is bought.

### 6. Ready to Launch → builder launches
- With approval, payment and domain all recorded and independently checked, the builder runs the technical launch: domain and SSL, noindex off, analytics and Search Console, form recipient set to the client, and launch QA on the live domain.
- The project manager's team hands the finished site to the client.

## Who never does what

- The builder never handles sales, client email, billing or purchases.
- Client ops never edits the site.
- Nobody edits the master template during a client build.
- Charges, refunds, Square settings changes, domain purchases and going live always need Edward's explicit approval.
