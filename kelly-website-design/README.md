# Kelly Website Design: AI Starter System

**Kelly Website Design (KWD)** is a small WordPress and YOOtheme Pro web design studio in Philadelphia, run by owner **Edward Kelly** (designing sites since 2002). This repository documents the **AI Starter**: a productized service where a team of AI agents takes a small business from a free demo request to a finished, launched four-page website, with a human owner approving every step that costs money or goes public.

This repo is the builder showcase for that system: how it works, the rules the agents follow, the tools we wrote, and example prompts and configs you can adapt. It contains **no client data, no credentials, no database dumps and no licensed theme or plugin code.**

## What the AI Starter does

```
Client fills the Free Demo form (WordPress + WPForms)
        │  only the request ID is posted to a private Slack channel
        ▼
Sandra (project manager agent) ── relays the request to Mark ─────────────┐
        │  sets up a standalone demo site cloned from the master template │
        ▼                                                                 │
Mark (builder agent) fills the cloned site: copy, brand colors, photos,   │
        logo, four pages (Home, Service, About, Contact), measured QA     │
        │  posts "Preview Ready · Request #N" in the request thread      │
        ▼                                                                 │
Mike (client-ops agent) emails the client the preview + Review & Accept   │
        │  after verified acceptance: one Square subscription checkout    │
        ▼                                                                 │
Payment verified ──► Sandra's team checks/registers the domain and points │
        it at the same standalone site (no migration)                     │
        ▼                                                                 │
Mark runs the technical launch + launch QA ──► handoff to the client ◄────┘
```

- **Offer:** a four-page site (Home, Service, About, Contact), first-year domain included, $598/year via a Square subscription, optional $299 SEO add-on. Nothing is charged until the client approves the finished preview.
- **Speed:** the builder agent finishes a complete preview in one Builder session (our benchmark build took about 17 minutes) because it **only fills in** a proven master layout. It never redesigns it.
- **Human in the loop:** purchases, charges, refunds, going live, and any outgoing client message need Edward's explicit yes. One agent's say-so never counts as approval.

## The agent team

| Agent | Role |
|---|---|
| **Sandra** (Grok Bot) | Project manager. Routes requests, creates and checks the demo clone, handles domains, DNS and launch coordination, and reports to Edward. |
| **Mark** (ChatGPT) | The only AI Starter developer. Verifies the request, builds and QAs the preview, runs the technical launch. Maintains the AI Starter knowledge base. |
| **Mike** (Grok Bot) | Client ops. Preview email, acceptance, Square checkout, payment verification. |
| **Linda, John and others** | Executive assistant, custom-site developer, and specialists, used outside the Starter flow. |

All of them coordinate in one private Slack channel, one thread per request, keyed by the WPForms entry ID. Details: [docs/agent-team.md](docs/agent-team.md).

## Repository layout

```
README.md                  this file
REQUIREMENTS.md            WordPress, theme and plugin stack (licensed items you must buy yourself)
docs/
  workflow.md              request → preview → approval → payment → domain → launch
  build-checklist.md       the builder's step-by-step checklist (fill-in-only rule, QA)
  clone-workflow.md        how each demo is cloned as a standalone site, and why
  handoff-flow.md          Slack message formats and who wakes whom
  design-approach.md       design rules and the KWD Design Library structure
  automation.md            our routines: form alert, relays, listeners, payment wake, reminders
  agent-team.md            roles, approval rules and team operating rules
  lessons-learned.md       what broke during rehearsals and what we changed
prompts/                   example prompts for each stage, written for this repo
examples/                  synthetic sample request, dummy WPForms form, sandbox Square config, Slack messages
tools/
  kwd-starter-plugin/      our WordPress plugin: live RDAP domain check, 72-hour countdown emails,
                           blocklist, client-bundle importer, WP-CLI commands
  entry_to_request.py      turns a WPForms entry export into the build request JSON
  check_copy_overrides.py  lints client copy against the Starter's wording rules
  field-map.json           form field → request key map used by entry_to_request.py
site-export/               placeholder for the master site's YOOtheme layouts, style JSON and plugin versions
mark-agent/                placeholder for the builder agent's side (Mark adds it)
```

## How to use these files

1. **Read the process first:** [docs/workflow.md](docs/workflow.md), then [docs/build-checklist.md](docs/build-checklist.md).
2. **Set up a master site** with the stack in [REQUIREMENTS.md](REQUIREMENTS.md). Build your four pages once in YOOtheme Pro and treat that site as read-only. Every client demo is a clone of it.
3. **Create the intake form** using [examples/wpforms-free-demo-form.example.json](examples/wpforms-free-demo-form.example.json) as the field list. Send only the entry ID to your team channel. Keep the full entry in WordPress.
4. **Install the plugin** from `tools/kwd-starter-plugin/` (zip that folder) for the live domain check on the form and the countdown emails. It ships with test mode and a kill switch ON.
5. **Run the agents** with the stage prompts in [prompts/](prompts/), and wire the routines described in [docs/automation.md](docs/automation.md) with your own Slack, WPForms and Square sandbox settings.
6. **Convert an entry** into a build request with `python3 tools/entry_to_request.py examples/sample-entry.json -o request.json`.

## What is deliberately not here

- YOOtheme Pro, WPForms Elite or any other paid theme or plugin code (license them yourself).
- `wp-config.php`, salts, passwords, API keys, tokens, license keys, SSH keys, webhook URLs, and Slack, Square or Google IDs.
- Any database export, form entries, or real client or lead data. All sample businesses here are fictional.
- Private agent instructions and routine prompts. They are described in plain words in `docs/`, and the prompts in `prompts/` were written fresh for this repo.

## Contact

Kelly Website Design · Philadelphia, PA · https://www.kellywebsitedesign.com
