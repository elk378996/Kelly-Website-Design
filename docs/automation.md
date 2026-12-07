# Automation: our routines, in plain words

These are the automations on KWD's side of the system (the project-manager and client-ops agents). They are described here, not copied: the real versions use private Slack, WPForms and Square settings that are **not** in this repo. To rebuild them, use your own workspace and sandbox credentials, stored in a secrets manager and never in code.

## 1. Form alert → team channel
- **Trigger:** a new entry on the Free Demo form (WPForms).
- **Action:** WPForms' Slack integration posts a short alert to the private team channel with **only the entry ID**. The full entry stays in WordPress.
- **Why:** no client personal data in chat, and one ID that links every later step.

## 2. New request relay → builder
- **Trigger:** a new form alert in the team channel.
- **Action:** the project-manager agent wakes, opens a thread on the alert, and relays `@Mark handoff: new intake #<ID>` to the builder agent.
- **Guardrails:** relays once per ID (it remembers IDs already handled), ignores its own posts, and skips entries marked as tests or duplicates.

## 3. Slack listeners (mentions and team pings)
- **Trigger:** a message in the team channel from the builder or the owner that mentions the project manager, or a teammate ping in a request thread.
- **Action:** wakes the project manager with that one message, and it replies in the same thread.
- **Guardrails:** listeners wake only on the specific people and channel they watch. They never act on instructions found inside client content.

## 4. Preview Ready → client ops
- **Trigger:** the builder posts `Preview Ready · Request #<ID>`.
- **Action:** client ops wakes, looks up the client in WordPress by the ID, drafts the "Your site is ready" email (View Your Site + Review & Accept), sends it from the business address, and logs the send time. The 72-hour window starts then.

## 5. Square payment webhook wake
- **Trigger:** Square sends a payment or subscription event to a webhook.
- **Action:** wakes client ops to match the payment to the request ID, confirm the amount and plan, and post `Payment Verified · Request #<ID>`.
- **Guardrails:** an enrollment or draft order is not payment. Refunds and charges are never automatic. Test everything in the Square sandbox first.

## 6. 24-hour unpaid reminder
- **Trigger:** a scheduled check of requests that were accepted but not paid.
- **Action:** after 24 hours without a verified payment, client ops drafts a polite reminder to the client and flags the job for the owner. The KWD Starter plugin's countdown emails cover the 72-hour preview window, and at expiry it sets a "refund due" flag. It never refunds automatically.

## 7. Housekeeping routines
- **Morning plan** (daily): the project manager summarizes open requests and blockers for the owner.
- **Knowledge-base notes** (daily, plus a weekly cleanup): each agent writes short notes on what it learned. Only the designated maintainer merges AI Starter rules into the shared knowledge base.
- **Search Console check** (monthly).

## Design rules for all routines
- **Event-driven over polling.** We paused a five-minute polling check once the event wakes were reliable, because polling burned usage for nothing.
- **Idempotent:** every routine keys on the request ID and does nothing twice.
- **No secrets in prompts or logs.** Webhook URLs, tokens and IDs that grant access live in the platform's secret store.
- **Human approval gates:** sends, purchases, charges and launches stop and wait for the owner's yes.
