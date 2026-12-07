# Requirements

The AI Starter master site and every clone run this stack. **Items marked Licensed are commercial products. They are not included in this repo, and you must buy your own license.**

## Hosting and platform

| Item | Version used | Notes |
|---|---|---|
| WordPress | 7.1.x | Single-site installs, not multisite (see [docs/clone-workflow.md](docs/clone-workflow.md)). |
| PHP | 8.2+ | Most KWD sites run 8.2 managed. |
| Host | SiteGround | One standalone install per demo, with a temporary staging URL until launch. |
| ManageWP | n/a | Holds the read-only master template and clones it onto each new demo site. |

## Theme

| Item | Version | License |
|---|---|---|
| **YOOtheme Pro** | 5.0.56 (pinned) | **Licensed**, from yootheme.com. The Builder, Styler and layouts depend on it. |

## Plugins

| Plugin | Version seen | License | Purpose |
|---|---|---|---|
| **WPForms Elite** | 2.0.5.x | **Licensed**, from wpforms.com | Free Demo request form, contact forms, file upload |
| Rank Math SEO | free | Free (wordpress.org) | SEO basics; full optimization only with the paid SEO add-on |
| ManageWP Worker | 4.9.x | Free | Connects the site to ManageWP for cloning, one-click login and backups |
| SiteGround Speed Optimizer | 7.8.x | Free (host) | Caching at host defaults |
| SiteGround Security Optimizer | 1.7.x | Free (host) | Host security defaults |
| KWD Starter | 0.2.6 | GPL-2.0-or-later (this repo) | RDAP domain check, countdown emails, blocklist, bundle import |

Never installed on a Starter: theme or demo importers, Envato demo content, WPForms payment add-ons (payment runs through a Square hosted checkout instead), and the host's bundled AI-agent plugin (removed on every new install).

## Services

- **Square**: one annual subscription checkout per approved client. Build and test it in the Square **sandbox** first.
- **Slack**: one private channel, one thread per request.
- **Email**: a transactional sender for the "Your site is ready" email (we planned on Proton SMTP submission from a business address).

## Tools in this repo

- Python 3.9+ (standard library only) for `tools/*.py`.
- PHP 7.4+ / WordPress 5.8+ for `tools/kwd-starter-plugin`.
