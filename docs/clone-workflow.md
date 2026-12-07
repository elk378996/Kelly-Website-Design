# Clone workflow: one standalone site per demo

## How a demo is made
1. Create a new WordPress install on the host with a **temporary staging URL** (no real domain yet).
2. Connect it to ManageWP.
3. Clone the read-only master template **"AI Starter site"** onto it.
4. Check: agency admin login exists, noindex on (Settings → Reading → Discourage search engines), ManageWP one-click works, YOOtheme pages, global styles and media intact.
5. Don't back up a fresh demo clone. Backups start once there is client work worth keeping.
6. Hand the URL (never a password) to the builder.

After payment, the approved domain is pointed at **this same site**. There is no export, move or migration step.

## The master is gospel
- The master template is never edited or built in, and no users or content are added to it for a client.
- It only changes for WordPress, plugin or YOOtheme updates, when the owner authorizes a named person, and never during a client build.
- Every demo stays noindex until launch.

## Why not multisite (what we tried first)
We first ran demos as subsites of a WordPress multisite network on its own install. It failed in three ways:
- The host's migrator plugin cannot move a multisite **subsite** to a standalone install. It sends the network URL, and the connection fails.
- A third-party mover did move the content, but **YOOtheme colors came out wrong**.
- The shared admin login kept bouncing to re-authentication on subsites (cache plus different URLs).

When the network install was deleted, every subsite demo went with it. Lesson: one standalone site per demo, so a client's site is already in its final home on day one.

## Finished test builds
Completed test builds are kept as labeled showcases ("Site Name | KWD Demo"), unlisted and noindex. Before showing one to a prospect, remove any real details, test credentials, approval or payment controls, and live form actions.

## Demo pool (idea under consideration)
Keep about five ready-to-build demo sites pre-cloned from the master, and add a new one each time a slot is used. The open question is clean client-facing URLs, since each site later receives its own domain.
