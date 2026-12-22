# Platter

A fictional food-delivery membership product built to prove one mechanism: **a renewal charge should never fire unless the customer was notified first.** Not "notify and charge" — the notice has to be on record *before* the charge is even attempted. Everything else here — plans, signup, membership management, notifications — is packaging around that one gate.

Built on [Hyperswitch](https://docs.hyperswitch.io/) sandbox, with Braintree as the underlying connector.

## When can a renewal proceed?

Suppose a sandbox renewal is scheduled for July 8 at noon UTC. With the default 168-hour window, the [notice check](lib/billing/notice-gate.ts) looks for a `notice_sent` event on that subscription.

| Only recorded notice (UTC) | Decision |
| --- | --- |
| July 1 at 11:59 | Block. The notice is one minute too early. |
| July 1 at 12:00 | Allow. The window includes its starting instant. |
| July 8 at 12:01 | Block. The notice came after the scheduled charge. |
| No event | Block. The subscription has no recorded notice. |

Passing this check only permits an attempt. The [renewal handler](lib/billing/renew.ts) handles the payment outcome separately.

## What's real vs. simulated

Every payment call in this app hits the real Hyperswitch sandbox — mandate setup, the free-trial card-verification charge, and every renewal charge. Nothing about the payment flow, the gate decision, or the database is faked.

The only simulated thing is **time**, and it's isolated to two places, both under `/dev`:
- "Advance to next billing event" calls the real scheduler function immediately instead of waiting for `next_billing_at` to actually arrive. The gate logic itself doesn't know the difference — it only ever compared event timestamps to `next_billing_at`, never to wall-clock time.
- The simulated notice backdates a `notice_sent` event to sit inside the required window before that future billing date, instead of a real notification pipeline sending one in real time. It's marked `"simulated": true` in the event payload itself, not just hidden in the UI.

## Architecture

```
lib/hyperswitch.ts          Verified Hyperswitch request shapes (CIT, MIT) — one source of truth
lib/db/                     Postgres (Neon/Vercel Postgres): plans, subscriptions, append-only events
lib/billing/
  notice-gate.ts            Pure function: was a notice sent in the required window? (no side effects)
  renew.ts                  runRenewal — the ONE place a renewal charge fires. Gate check, then charge.
  signup.ts                 Real CIT + trial verification charge → persists a trialing subscription
  cancel.ts                 Cancels a subscription, logs the event
lib/notifications.ts        Maps raw events to consumer-facing notification copy
app/
  page.tsx                  Plan selection (Basic / Platter+ / Family)
  signup/                   Card form (sandbox test card) + trial terms
  membership/                Status, next charge date, amount, card last4, cancel
  notifications/             Friendly inbox derived from the event log
  activity/                   Consent + activity log — the dispute-evidence view, raw payloads included
  dev/                        QA tools: fast-forward the notice gate on the CURRENT membership
  api/
    cit, mit                 Raw payment calls (used by /dev's "Raw payment calls" section)
    subscriptions             Create subscription (real CIT + trial), fetch, cancel
    subscriptions/[id]/notice  Log a (simulated) notice_sent event
    subscriptions/[id]/advance Fire the scheduler for one subscription now
    cron/renewals              The scheduler: finds due subscriptions, calls runRenewal on each
```

The event log (`events` table) is append-only by convention and is the actual product, not a debug tool — it's the consent artifact and notice record a merchant would produce in a billing dispute. Event types: `consent_given`, `notice_sent`, `charge_attempted`, `charge_succeeded`, `charge_failed`, `charge_deferred`, `cancelled`.

## Setup

1. Provision a Postgres store (Vercel Postgres, powered by Neon — attach it to the project from the Vercel dashboard's Storage tab)
2. Copy `.env.example` to `.env.local` and fill in:
   - `DATABASE_URL` — from the Postgres store above (or run `vercel env pull .env.local` once the project is linked and the store is attached)
   - `HYPERSWITCH_SECRET_KEY` — your sandbox secret key
   - `HYPERSWITCH_PROFILE_ID` — a business profile with Braintree attached (the CIT/MIT calls pin `connector: ["braintree"]`)
   - `HYPERSWITCH_CUSTOMER_ID` — any customer ID; Hyperswitch creates it implicitly on first use
3. `npm run dev`
4. Open http://localhost:3000

The schema applies itself on first query (`lib/db/client.ts`'s `ensureSchema`) — no separate migration step.

## Deployment (Vercel)

1. Push to GitHub, then import the repo at vercel.com/new
2. In the project's Storage tab, attach a Postgres store — this injects `DATABASE_URL` automatically, no manual copying
3. In Settings → Environment Variables, add the Hyperswitch vars (`HYPERSWITCH_SECRET_KEY`, `HYPERSWITCH_PROFILE_ID`, `HYPERSWITCH_CUSTOMER_ID`) plus any of the `NOTICE_*`/`TRIAL_*`/`TEST_CARD_*` overrides you want different from the defaults baked into the code
4. Deploy — every push to the connected branch redeploys automatically after the first deploy

Why Postgres and not the SQLite file this started with: Vercel's serverless functions have an ephemeral, mostly-read-only filesystem — nothing written to local disk survives between requests or function instances, which breaks a multi-step flow (create subscription → defer → notice → charge) that spans several requests. `lib/db/queries.ts` talks to Postgres over HTTP via `@neondatabase/serverless` (no persistent connection to manage, safe to call from any serverless invocation).

## Testing the end-to-end flow

1. **`/`** — pick a plan (e.g. Platter+), click "Start free trial"
2. **`/signup`** — click "Start my free trial" — fires a real CIT, creates the subscription, redirects to `/membership`
3. **`/membership`** — confirm status "Free Trial", trial end date, card last4
4. **`/dev`** — same subscription, not a separate one:
   - Leave the toggle "Suppressed", click "Advance to next billing event" → expect a **deferred** outcome, no `charge_attempted` in the log
   - Switch to "Will send", advance again → expect a real **charged** outcome, status flips to `active`
5. **`/membership`** — confirm "Active" and the next charge date advanced ~1 month
6. **`/notifications`** — friendly copy for each event
7. **`/activity`** — raw event log with expandable payloads (check `notice_sent`'s payload for `"simulated": true`)
8. **`/membership`** — cancel, confirm status flips to "Cancelled"

## Notable implementation details

- **CIT body**: `confirm: true`, `setup_future_usage: off_session`, `customer_acceptance` at both the top level and inside `mandate_data` (both are required — omitting either still succeeds but creates no mandate, which was the whole reason for building the gate in the first place), `mandate_data.mandate_type.multi_use` (not `single_use`, since renewals repeat), `connector: ["braintree"]` (this profile also has Stripe attached, which rejects raw card numbers in test mode).
- **MIT body**: exactly `amount, currency, confirm, customer_id, profile_id, off_session, mandate_id` — nothing else. Adding `payment_method`, `payment_method_type`, or `connector` breaks routing with `IR_39` on Braintree.
- **Free trial**: Braintree rejects `amount: 0` outright (`error 81531`), so signup charges a small disclosed $0.50 card-verification fee (`TRIAL_VERIFICATION_AMOUNT`) while the mandate's authorization ceiling is set to the real plan price — confirmed these can differ in a single CIT call.
- **The notice gate's window (`NOTICE_WINDOW_HOURS`) is a property of the obligation being enforced, not a global constant.** Different card networks and jurisdictions set different required notice periods for a trial-to-paid conversion: Visa's post-trial conversion reminder is 7 days, Mastercard's is 7-30 days, California's Automatic Renewal Law window is 3-21 days. The default here is 168h (7 days) — Visa's rule, and the floor of the others — since this app's core flow is trial-to-paid conversion specifically. A real multi-obligation system would carry this as a property per plan/mandate/jurisdiction rather than one app-wide setting; here it's one configurable env var because there's only one obligation type in play. A missing notice **defers** the charge (pushes `next_billing_at` out by `NOTICE_DEFERRAL_HOURS` and logs why) rather than blocking it — a compliance miss should cost a delayed charge, not turn into lost revenue.
- The db client (`lib/db/client.ts`) is lazily constructed on first query, not at module import — reading `DATABASE_URL` and constructing the client eagerly as an import-time side effect broke Next's build-time page-data collection (which imports every route module without invoking it) whenever the env var wasn't set yet. Same lesson learned twice: once with the original sqlite connection racing parallel build workers, again here with Postgres before the store existed.
