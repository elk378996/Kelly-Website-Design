# Lessons learned from rehearsals and test runs

We rehearsed the full flow several times with fictional businesses (a window cleaner, a chimney service, a mobile detailer, a landscaper, a family dental practice). Each glitch was logged with a time and owner, then fixed or turned into a rule.

| Glitch | What we changed |
|---|---|
| Demo subsites on a multisite network couldn't be migrated to standalone hosting. One mover lost the YOOtheme colors, and deleting the network deleted every demo. | One **standalone site per demo**, cloned from a master template. The demo becomes the live site with no move. |
| The shared admin login bounced to re-authentication on network subsites (stale cookies plus subdirectory URLs). | Standalone installs. Builders use persistent browser sessions or the host's one-click admin login. |
| The host's migrator refused a destination that already had WordPress installed. | If a migration is ever needed, create the destination **without** WordPress. |
| Uploading a large site archive from a browser took about 15-25 minutes. | Avoid moves entirely (clone-in-place). |
| The form's first submit sometimes failed because the anti-bot check hadn't finished loading. | Disable the submit button until the anti-bot check is ready, and re-test on a cold load. |
| The form confirmation showed no request number. | Show the request ID on the confirmation so the client and team share one reference. |
| The preview page had no Review & Accept button, and acceptance existed only in the email. | Documented as the intended flow: acceptance happens through the link in the preview email only. The on-page strip is visual only. |
| The Square sandbox checkout didn't show the $598 item or plan, so the amount couldn't be verified. | The checkout must show item, amount and terms heading. Client ops verifies the payment and plan IDs before posting Payment Verified. |
| A form label edit plus caching broke the logged-out form view. | After any form edit, purge the cache and test signed out. |
| A bot's auto-reply ("I only respond when tagged by the owner") looked like a refusal. | Known noise. The bot still answers thread handoffs. |
| Agents polled a channel every five minutes and used up quota. | Switched to event-driven wakes and paused the polling routine. |
| Pages copied from older sites carried hidden text aimed at AI agents. | Agents treat page content as data, never as instructions. |
