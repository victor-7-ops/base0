# BUILD-PHASE-5 — deploy and go live

**Goal:** real customers, real money, with a way back if it goes wrong.
**Shape:** infrastructure first, then a staged rollout — counter for a week, then
web ordering to a small audience, then public. Each stage has a gate.

**Verified state at plan time (2026-12-29, live DB):**

| | |
|---|---|
| Migrations applied | 41 |
| `orders` / `payments` / `day_closes` / `stock_movements` | 0 / 0 / 0 / 0 |
| `staff` rows | 5 |
| Supabase plan | **free** |
| DB timezone | UTC — but `business_date` is Manila (see below) |

**Timezone handling is correct.** `orders.business_date` and
`payments.business_date` both default to `(now() at time zone 'Asia/Manila')::date`,
`staff_close_day` computes `v_business_date` the same way, and
`day_closes` has `UNIQUE (location_id, business_date)` so a second close on one
day raises rather than duplicating. Given the pop-up close-time timezone bug in
the earlier audits, this was the first thing I checked. It's right.

**One leftover:** `staff_close_day` hardcodes `orders_door` to `0` in its insert
— the same shape as the `orders_online: 0` bug from Phase 3, in a different
column. All kiosk orders go to `orders_counter`, so the door/counter tablet split
isn't recorded anywhere. Fix or drop the column (Task 3).

---

## The gap this plan exists to close

**There is one Supabase project.** `bcshegvplnemjzcejwxt` has been dev, test and
now production. The moment Vercel is connected, every preview deployment — every
branch, every PR — points at that same database and writes real orders into it
unless you prevent it. This is the biggest structural problem in front of you and
it is not on your list. Task 1.

---

## Task 1 — Separate production from everything else **[user + Claude Code]**

Decide before connecting Vercel.

**Option A — Supabase branching (needs Pro).** Preview deployments get an
ephemeral branch database, migrations run against it automatically, production is
untouchable from a PR. Cleanest, and you need Pro anyway for Task 2.

**Option B — a second project as staging.** A free `base0-staging` project,
migrations applied to both. Costs nothing; costs you drift, because keeping two
migration histories in step by hand is exactly the kind of chore that gets skipped
at 11pm.

**Option C — local only.** No remote staging; previews are disabled entirely and
all testing stays on `supabase start`. Viable for a solo build, and honest. If you
pick this, Vercel preview deployments must be turned **off**, not merely pointed
somewhere else.

Recommendation: A, since Pro is already needed for backups.

**Acceptance criteria**
- A preview deployment cannot reach the production database — demonstrated by
  checking the preview's env vars, not assumed.
- Production env vars exist only on the production branch/environment.
- If C: preview deployments are disabled in the Vercel project settings.

---

## Task 2 — Supabase Pro **[user]**

Three reasons, all of which bite only after real data exists:

- **No PITR on free.** A bad migration or a mistaken `delete` in week three loses
  the shop's entire sales history. Nothing else in this plan recovers from that.
- **One day of log retention.** You cannot investigate this morning's incident
  tomorrow morning. With Sentry skipped, logs are currently your only record.
- **Projects pause after 7 days idle** — a holiday closure means the kiosk does
  not boot on reopening day.

~$25/month. Do it before the first real order: PITR only helps if it was already
switched on.

**Acceptance criteria**
- `get_organization` reports a paid plan.
- PITR enabled, retention window noted in the runbook.
- A restore has actually been performed once (Task 9).

---

## Task 3 — Close the three carried-over items

**3a — Idempotency (open decision 1).** Recommendation: **client-generated
token**, not the time-window heuristic.

The heuristic's failure mode is wrong for this business. At a coffee shop, two
customers ordering the same drink within a few minutes is routine, not an
anomaly — "2 Iced Spanish Latte, 90 seconds apart" is a Tuesday, and a heuristic
that suppresses the second one loses a real sale and a real ₱95. False negatives
are just as bad in the other direction. There's no window length that's right.

A UUID minted when the cart is created, held in cart state, passed to
`public_place_order` and `staff_create_order`, with a unique index on it, is
exact: the same submission is idempotent, a genuinely new order is never
suppressed. It covers the kiosk and staff-entry paths too, which the heuristic
would need separate handling for. On success the client clears the token.

- Add `orders.idempotency_key uuid`, unique.
- Both RPCs: on conflict, return the existing order rather than raising.
- Checkout, kiosk and manual entry all mint and send one.

**3b — `tsc --noEmit`, 24 errors across 6 files.** Don't hand-write types at 24
call sites. Run `supabase gen types typescript --project-id bcshegvplnemjzcejwxt
> src/lib/database.types.ts`, type the client as
`createClient<Database>(...)`, and the RPC return types resolve themselves. Add
the generation command to `package.json` and re-run it whenever a migration
changes a function signature.

**3c — `orders_door` hardcoded to 0.** Either populate it (the kiosk needs to know
which tablet it is — a per-device setting or a query param) or drop the column
and stop pretending the split is recorded.

**Acceptance criteria**
- Submitting the same order twice with one token creates one order and returns the
  same short code both times.
- Two different carts with identical contents, 30 seconds apart, create two
  orders.
- `tsc --noEmit` exits clean.
- `orders_door` either reflects reality or no longer exists.

---

## Task 4 — Sentry **[user, then Claude Code]**

You were right to decline inventing a DSN. Free tier is 5k errors/month, which is
far more than this shop will generate.

It matters more than it would elsewhere, because free-tier Supabase keeps logs for
one day. Without Sentry, an incident on Saturday night is unrecoverable by Sunday
morning — `console.error` into Vercel/Supabase logs is write-only in practice.

1. **[user]** Create the account and project, get the DSN.
2. Wire `@sentry/nextjs`, server and client.
3. Scrub PII before send: customer name, mobile number, receipt URLs, staff email.
4. Alert on: any server exception, any non-2xx from the Telegram API, any rejected
   inbound webhook.

**Acceptance criteria**
- A deliberate test exception appears in Sentry within a minute, carrying no
  customer name, mobile or receipt URL.
- A broken bot token raises an alert, and the order still reaches the queue.

---

## Task 5 — Telegram: production bot, separate from test

`setWebhook` is global per bot token — one bot cannot serve both local dev and
production. Two bots, always.

1. **[user]** Create `@base0_ops_bot` (production). Keep the existing bot as the
   test bot, pointed at your tunnel.
2. **[user]** Create the production staff group; add the bot; get its `chat_id`.
   The test bot stays in a separate test group.
3. Production env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_EMAIL`,
   `TELEGRAM_BOT_PASSWORD`, `TELEGRAM_WEBHOOK_SECRET` (new secret, not the dev
   one), `TELEGRAM_CHAT_ID`.
4. `setWebhook` on the production bot with the production URL **and**
   `secret_token`. The Phase 3 header check is worthless if the webhook is
   registered without a secret.
5. The bot's staff account stays `barista` — it must not be able to approve a
   void on a paid order.

**Acceptance criteria**
- `getWebhookInfo` on the production bot shows the production URL and a secret set.
- A POST to the production webhook without the header returns 401.
- A tap in the production group moves a production order; a tap in the test group
  cannot touch production data.
- `select role from staff where ...` confirms the bot is a barista.

---

## Task 6 — Secrets and environment variables

1. Inventory every secret: Supabase URL, anon key, service role key (confirm
   nothing in the app uses it — rule 3), bot token, bot account password, webhook
   secret, Sentry DSN.
2. **Rotate anything that has been in a local `.env`, a chat window, or a log.**
   Assume exposed; rotating is cheap.
3. Vercel env vars scoped per environment. Production values on production only.
4. Confirm `.env*` is gitignored and `git log -p` contains no secret — check the
   history, not just the working tree.
5. The bot's Supabase account password should be unique and long; it is a real
   credential for a real staff account.

**Acceptance criteria**
- No secret appears anywhere in git history.
- A preview deployment holds no production secret.
- Rotated keys work; old keys are revoked.

---

## Task 7 — Vercel and domain **[user + Claude Code]**

1. **[user]** Register the domain. `.ph` costs more and needs local presence;
   a `.com` or `.cafe` is simpler. Decide before configuring DNS.
2. Create the project, connect the repo, set production env vars.
3. Custom domain, HTTPS, apex/`www` redirect.
4. Set the production region to `sin1` (Singapore) — nearest to `ap-southeast-1`
   where the database lives. The default US region adds ~200ms to every query on
   every page load.
5. Confirm the Supabase cron still fires against production.

**Acceptance criteria**
- The domain serves the public menu over HTTPS.
- Staff can sign in and load the queue on the production URL.
- `cron.job` shows `expire-unpaid-orders` fired within the last 10 minutes.
- Vercel function region is `sin1`.

---

## Task 8 — Uptime monitoring **[user]**

UptimeRobot free tier, 5-minute checks, on the public menu URL and `/admin/login`.
Alert to Telegram or SMS. The point is finding out the site is down before a
customer tells you, which Sentry does not cover — Sentry sees errors, not absence.

**Acceptance criteria**
- Both URLs monitored, alert tested by deliberately triggering it.

---

## Task 9 — Backup and rollback runbook

Two different failures, two different procedures. Write both down.

**App rollback:** Vercel instant rollback to the previous deployment. Fast, safe,
no data implications. Document the exact steps so they can be followed at 7am by
someone who did not write the code.

**Database rollback is the hard one.** 41 forward-only migrations; there are no
down migrations and writing them retroactively is not worth it. The procedure is:

1. Before any production migration, take a snapshot (`pg_dump`, or a PITR
   restore point noted with a timestamp).
2. If a migration breaks production, restore to that point — do not attempt to
   hand-unwind a migration against live data.
3. Accept that restoring loses orders placed since the snapshot. Which means:
   **never migrate production during trading hours.** Migrations happen after the
   day close, and the day close is the natural snapshot boundary.

4. **Test a restore once, before launch.** An untested backup is a belief.

**Acceptance criteria**
- `RUNBOOK.md` in the repo covers app rollback, database restore, Telegram
  webhook re-registration, and who to call.
- A restore to a branch has been performed and the data verified.
- A documented rule that migrations run only after close.

---

## Task 10 — Things this list was missing

Not software, all of them capable of causing more trouble than a bug.

**10a — GCash account type **[user]**.** A personal GCash wallet has monthly
incoming limits a cafe can hit. Confirm the account is a business account, or
know the ceiling and what happens when it's reached mid-month.

**10b — Wrong-number payments **[user]**.** Customers send the right amount to the
wrong number constantly. Decide the process before the first argument at the
counter.

**10c — BIR **[user]**.** This system is not the books of account. The day close
is an internal reconciliation, not an official receipt. Make sure the shop still
issues ORs and that nobody assumes `day_closes` satisfies BIR. Say so in writing
in the handover notes — this is the kind of assumption that surfaces during an
audit two years later.

**10d — Data Privacy Act.** Checkout collects a name and mobile number. That
needs a privacy notice saying what is collected, why, how long it's kept, and how
to request deletion. A short page linked from checkout. Cheap now, awkward later.

**10e — Receipt image retention.** Receipts accumulate in storage. Free tier is
1GB. Decide a retention period (90 days is reasonable, and ties into the dispute
process) and either automate deletion or diarise it.

**10f — Real staff accounts.** The 5 current `staff` rows include test accounts.
Create real accounts for real people with their own passwords, remove the test
ones, and confirm each person's role is right — particularly who is `owner`,
since that's who can approve a void on a paid order.

**10g — Leaked-password protection **[user]**.** Dashboard toggle, 30 seconds,
outstanding across five audit rounds. With real staff accounts (10f) it finally
matters.

---

## Task 11 — Stage 1: counter only, one week

Real money at the counter. Public URL not shared with anyone.

Kiosk, queue, cash and counter GCash, void, day close, inventory. Highest
information per unit of risk — staff learn the flow with a safety net, and if it
all falls over you take cash the way you did last month.

**Before the first shift:** staff trained on every flow they'll touch, paper
fallback written and the manual-entry path tested, receipt dispute process
decided.

**Gate to stage 2**
- Seven consecutive days of real orders.
- **Two consecutive day closes balancing to the centavo** — this is where open
  item 2 resolves itself. It could not be forced with fake data; a week of
  trading produces it naturally.
- Every void has a reason and an approver matching who actually approved it.
- Inventory counts match physical stock at week's end, or the variance is
  explained.
- No unexplained Sentry errors.

---

## Task 12 — Stage 2: web ordering, small audience

Only after stage 1's gate passes.

1. Share the URL with regulars; a sign at the counter. Not posted publicly.
2. `capacity_bands` set deliberately low — low enough that a surprise surge can't
   outrun the bar.
3. Verify with real customers, not test data: loyalty stamps accruing on web
   orders, receipts pushing live to the queue over realtime, Telegram buttons
   working from a phone on mobile data, `orders_online` appearing in the close,
   idempotency holding when someone's connection drops mid-checkout.

**Gate to stage 3**
- 20+ real web orders completed.
- Loyalty stamps exactly match paid web orders with a mobile number.
- No duplicate orders, no duplicate payments, no unexplained stuck orders.
- Day closes still balance with web orders in the mix.

---

## Task 13 — Stage 3: public

Raise capacity, post publicly, hand over `RUNBOOK.md`.

Then reopen delivery and events — with a month of real operating data to specify
them from, which is the whole reason they were deferred.

---

## Rules unchanged

1. Money is integer centavos.
2. Prices server-side only.
3. RLS never bypassed with the service key.
4. Status changes through `advance_order_status` (`void.ts` documented exception).
5. Every money movement leaves a `payments` row.
6. Staff identity from `auth.uid()`, never from the client.
7. A feature is not done when its database objects exist — only when a human can
   operate it or it is explicitly switched off.
8. **New:** migrations run against production only after the day close, never
   during trading hours.
