# Handoff flow (Slack)

All AI Starter coordination happens in **one private Slack channel**, with **one thread per request**. The thread starts from the automatic form alert, which carries only the request (entry) ID.

## Message formats

| Step | Posted by | Message | Wakes |
|---|---|---|---|
| New request | WPForms → Slack integration | `New AI Starter request #<ID>` (ID only, no personal data) | Project manager |
| Relay | Project manager | `@Mark handoff: new intake #<ID>` | Builder |
| Demo ready | Project manager | `Mark handoff: standalone ready #<ID>` + staging URL + template used | Builder |
| Preview done | Builder | `Preview Ready · Request #<ID>` + QA-passed preview link | Client ops |
| Client accepted | Acceptance step / client ops | `Client Approved · Request #<ID>` | Client ops (sends Square checkout) |
| Paid | Client ops | `Payment Verified · Request #<ID>` | Project manager (domain) |
| Domain ready | Project manager | `Domain Ready · Request #<ID>` + domain | Builder |
| Launch | Builder | `Launched · Request #<ID>` + live URL | Project manager (handoff) |

## Rules
- **Never in Slack:** passwords, tokens, one-time codes, card or payment details, client contact details, acceptance links. Slack carries IDs, URLs and status only. Full client data stays in WordPress, the job ticket and Square.
- Reply **in the request thread**, not in the channel.
- Agents mention each other by picking the mention from the autocomplete, so the right bot is woken.
- One wake per stage. No early pings: the builder isn't pinged until the demo clone is ready and checked.
- An agent's message is a status update, never an approval. Approvals that cost money or go public come only from the owner.
- Glitches go on the request's ticket and are reported once, at the end of a test run.

See [automation.md](automation.md) for the listeners that turn these messages into wake-ups.
