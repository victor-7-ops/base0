# BUILD-PHASE-5 — deploy and go live

**Revised 2026-12-30.** Supersedes the 2026-12-29 version: Supabase Pro declined,
Task 1 re-solved without it, order revised, and two corrections to Phase 4 below.

**Goal:** real customers, real money, with a way back if it goes wrong.
**Shape:** infrastructure, then a three-stage rollout — counter for a week, then
web ordering to a small audience, then public. Each stage has a gate.

---

## Corrections to BUILD-PHASE-4

Two recommendations in Phase 4 Task 4 were wrong. Both came from the same error:
treating a Supabase security-advisor warning as actionable without tracing call
sites or accounting for how Postgres evaluates RLS policies.

**4a.1 — `revoke execute on is_staff_at_least from anon` was wrong.** It took down
the entire public `/menu` flow with permission-denied. Postgres evaluates *every*
permissive policy on a table in order to OR them together, so an `anon` SELECT on
`products` evaluates the manager-write policies too, and those call
`is_staff_at_least`. No execute grant, no read. Fixed in migration 0048; grant
confirmed restored. `tests/anon-rls.test.js` now covers the whole class, which is
the better fix.

**4a.2 — `revoke execute on expire_unpaid_orders from authenticated` is also
wrong. Do not do it.** `src/app/admin/page.tsx:41` calls
`supabase.rpc('expire_unpaid_orders')` on every admin dashboard load as an
authenticated staff user. Revoking breaks the dashboard the same way the menu
broke. Either leave the grant as it is (current live state: `anon` false,
`authenticated` true — correct), or first move the sweep out of the page and rely
solely on the cron, then revoke. Not the other way round.

**Add to CLAUDE.md:** a Supabase advisor warning about `SECURITY DEFINER`
reachability is not actionable on its own. In this schema those grants are
load-bearing — for RLS policy evaluation and for real call sites. Trace callers
and policy bodies before revoking any grant.

---

## Status

**Done this phase**
- Sentry live across all three Next.js runtimes, PII scrubbing verified.
- RLS outage found and fixed (0048) + `tests/anon-rls.test.js` regression cover.
- `next build` passes end to end for the first time; `tsc --noEmit` 0 errors.
  (It had never fully run — `tsc` was tracking six files' worth of real errors
  that `next build` would have hit on the first Vercel deploy.)
- Kiosk product-tile "added" badge fixed.
- Idempotency: `orders.idempotency_key` present, `public_place_order` honours it.
- Privacy notice page built and linked from checkout.
- First git history for the project: `github.com/victor-7-ops/base0`, public.
- Security advisors clean.

**Verified live, 2026-12-30:** 47 migrations · `anon` can execute
`is_staff_at_least` (fix in place) · `idempotency_key` column present · 0 orders ·
5 staff rows · free tier.

**Decided against**
- **Supabase Pro.** Consequences accepted and documented: no PITR, 1-day log
  retention, `pg_dump` mandatory before every production migration, 7-day idle
  auto-pause risk. Task 6 and Task 8 below are shaped around this.
- **Preview deployments.** See Task 2.

---

## Task 1 — Domain and GCash, started today **[user]**

Both have lead time that cannot be compressed, and both block later tasks. Start
them before anything else, in parallel with the rest.

1. **Register the domain.** `.ph` costs more and wants local presence; `.com` or
   `.cafe` is simpler. DNS propagation and any verification take their own time.
2. **GCash business account.** A personal wallet has monthly incoming limits a
   cafe can hit. Verification can take days, and it gates taking real money. If
   it stays a personal wallet, know the ceiling and what happens mid-month when
   it's reached.
3. **Authorize the Vercel MCP** (`/mcp`) so Claude Code can act on the project.

**Acceptance criteria**
- Domain registered, nameservers reachable.
- GCash account type confirmed, with the limit written down if personal.
- Vercel MCP tools respond.

---

## Task 2 — Vercel project, previews off

Preview deployments are the whole of the old Task 1. Without Pro there is no
branching, and the cheap answer is better anyway: **turn previews off.**

Previews exist so people can review changes without touching production. You are
solo, your local stack mirrors cloud exactly, and you test there. A preview
environment would mean a second database to keep in migration-step for a review
audience of one — and a second free project drifts the first time you're tired at
11pm. Revisit only if a collaborator joins or PR previews become genuinely useful.

1. Create the project, connect the repo.
2. **Disable preview deployments** in project settings. Not "point them
   elsewhere" — off.
3. Production env vars on production only.
4. Region `sin1` (Singapore) — nearest to `ap-southeast-1` where the database
   lives. The default US region adds roughly 200ms to every query, on every page
   load.
5. Custom domain, HTTPS, apex/`www` redirect.
6. Confirm the Supabase cron still fires against production.

**Acceptance criteria**
- No preview deployment can be created.
- The domain serves the public menu over HTTPS.
- Staff can sign in and load the queue on the production URL.
- Vercel function region is `sin1`.
- `cron.job` shows `expire-unpaid-orders` fired within the last 10 minutes.

---

## Task 3 — Secrets: scope and rotate

**The repository is public now.** Check git history, not just the working tree —
the first history was created this phase and anything committed into it is public
permanently.

1. `git log -p | grep` for each secret name and value pattern. If anything
   appears, rotate it and treat the old value as burned; rewriting history on a
   public repo does not un-publish it.
2. Inventory: Supabase URL, anon key, service role key (confirm nothing in the app
   uses it — rule 3), bot token, bot account password, webhook secret, Sentry DSN.
3. Rotate anything that has been in a local `.env`, a chat window, or a log.
   Rotating is cheap; assuming is not.
4. Confirm `.env*` is gitignored.
5. The bot's Supabase account password should be unique and long — it is a real
   credential for a real staff account.

**Acceptance criteria**
- `git log -p` contains no secret, verified by search rather than recollection.
- Rotated keys work; old keys revoked.
- `.env*` ignored.

---

## Task 4 — Production Telegram bot **[user + Claude Code]**

Independent of Tasks 2–3; can run in parallel. `setWebhook` is global per token,
so one bot cannot serve both local dev and production. Two bots, always.

1. **[user]** Create the production bot. The existing bot stays the test bot,
   pointed at your tunnel.
2. **[user]** Create the production staff group, add the bot, get its `chat_id`.
   The test bot stays in a separate test group.
3. Production env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_EMAIL`,
   `TELEGRAM_BOT_PASSWORD`, `TELEGRAM_WEBHOOK_SECRET` (a new secret, not the dev
   one), `TELEGRAM_CHAT_ID`.
4. `setWebhook` on the production bot with the production URL **and**
   `secret_token`. The header check from Phase 3 is worthless if the webhook is
   registered without a secret.
5. The bot's staff account stays `barista` — it must not be able to approve a void
   on a paid order.

**Acceptance criteria**
- `getWebhookInfo` shows the production URL and a secret set.
- A POST without the header returns 401.
- A tap in the production group moves a production order; the test group cannot
  touch production data.
- `select role from staff where ...` confirms barista.

---

## Task 5 — Restore drill

**Moved earlier than originally planned, because Pro was declined.** PITR is gone;
`pg_dump` is now the only recovery path, and an untested dump is a belief rather
than a backup. Do this **before the first production migration**, not before
launch.

1. Take a `pg_dump` of production.
2. Restore it into a scratch local database.
3. Verify: row counts per table, a spot-check of products and prices, staff roles,
   and that `day_closes` constraints survived.
4. Time the whole thing and write the number into `RUNBOOK.md` — "how long are we
   down" is the question that will be asked.
5. Script the dump so it is one command, and put that command in `RUNBOOK.md`.

**Two different failures, two procedures — both must be written down:**

- **App rollback:** Vercel instant rollback to the previous deployment. Fast, no
  data implications. Document the exact clicks so it can be done at 7am by someone
  who did not write the code.
- **Database rollback:** 47 forward-only migrations, no down migrations, and
  writing them retroactively is not worth it. The procedure is: dump before every
  production migration, and if one breaks production, restore the dump. That loses
  everything since the dump — which is why **migrations run only after the day
  close, never during trading hours** (rule 8).

**Acceptance criteria**
- A dump has been restored and verified at least once.
- Restore duration recorded.
- `RUNBOOK.md` covers app rollback, database restore, Telegram webhook
  re-registration, and the dump command.

---

## Task 6 — Uptime monitoring

UptimeRobot free tier, 5-minute checks on the public menu URL and `/admin/login`,
alerting to Telegram or SMS. Sentry sees errors; it does not see absence.

**Side benefit worth the placement:** a check every five minutes against the public
menu queries Supabase on every poll, which means the free-tier **7-day idle
auto-pause cannot trigger**. The monitor doubles as a keep-alive, which covers the
holiday-closure case you would otherwise have to remember.

**Acceptance criteria**
- Both URLs monitored; alert tested by deliberately triggering it.
- Confirmed that the menu check actually reaches the database (not served
  entirely from cache), or the keep-alive claim does not hold.

---

## Task 7 — Real staff accounts and password protection **[user]**

The pair gates stage 1.

1. The 5 current `staff` rows include test accounts. Create real accounts for real
   people with their own passwords; remove the test ones.
2. Confirm each person's role, particularly who is `owner` — that is who can
   approve a void on a paid order.
3. Enable leaked-password protection in the Auth dashboard. Outstanding across six
   audit rounds; with real passwords it finally matters.

**Acceptance criteria**
- No test accounts remain in `staff`.
- Each real person signs in and lands on the right screen for their role.
- `get_advisors(security)` no longer reports
  `auth_leaked_password_protection`.

---

## Task 8 — Written decisions **[user]**

Not software. Each will cause more trouble than a bug if skipped.

1. **Wrong-number payments.** Customers send the right amount to the wrong GCash
   number constantly. Decide the process before the first argument at the counter.
2. **BIR disclosure.** This system is not the books of account; the day close is
   an internal reconciliation, not an official receipt. Put in writing that the
   shop still issues ORs, so nobody assumes `day_closes` satisfies BIR. This is
   the kind of assumption that surfaces during an audit two years later.
3. **Receipt retention.** Receipts accumulate in storage; free tier is 1GB.
   Decide a period (90 days is reasonable and ties into the dispute process) and
   either automate deletion or diarise it.
4. **Receipt dispute process.** Customer says they paid, staff rejected it. Who
   decides, what evidence is kept, how long.

**Acceptance criteria**
- Each exists as something written that a new hire could follow.

---

## Task 9 — Stage 1: counter only, one week

Real money at the counter. Public URL not shared with anyone.

Kiosk, queue, cash and counter GCash, void, day close, inventory. Highest
information per unit of risk — staff learn the flow with a safety net, and if it
falls over you take cash the way you did last month.

**Before the first shift:** Tasks 7 and 8 complete, staff trained on every flow
they will touch, paper fallback written, manual-entry path tested.

**Gate to stage 2**
- Seven consecutive days of real orders.
- **Two consecutive day closes balancing to the centavo.** This is where the Phase
  4 open item resolves: it could not be forced with fake data because
  `business_date` comes from the server clock, and a week of trading produces it
  naturally.
- Every void has a reason and an approver matching who actually approved it.
- Inventory counts match physical stock at week's end, or the variance is
  explained.
- No unexplained Sentry errors.

---

## Task 10 — Stage 2: web ordering, small audience

Only after stage 1's gate passes.

1. Share the URL with regulars; a sign at the counter. Not posted publicly.
2. `capacity_bands` set deliberately low — low enough that a surprise surge cannot
   outrun the bar.
3. Verify with real customers, not test data: loyalty stamps accruing on web
   orders, receipts pushing live to the queue over realtime, Telegram buttons
   working from a phone on mobile data, `orders_online` in the close, and
   idempotency holding when a connection drops mid-checkout.

**Gate to stage 3**
- 20+ real web orders completed.
- Loyalty stamps exactly match paid web orders with a mobile number.
- No duplicate orders, no duplicate payments, no unexplained stuck orders.
- Day closes still balance with web orders in the mix.

---

## Task 11 — Stage 3: public

Raise capacity, post publicly, hand over `RUNBOOK.md`.

Then reopen delivery and events — with a month of real operating data to specify
them from, which is why they were deferred.

---

## Still outstanding from earlier phases

- **`orders_door` is hardcoded to `0`** in `staff_close_day`'s insert — the same
  shape as the `orders_online: 0` bug from Phase 3, in a different column. All
  kiosk orders land in `orders_counter`, so the door/counter tablet split is not
  recorded anywhere. Either populate it (the kiosk needs to know which tablet it
  is) or drop the column and stop implying the split exists.

---

## Rules

1. Money is integer centavos.
2. Prices server-side only.
3. RLS never bypassed with the service key.
4. Status changes through `advance_order_status` (`void.ts` documented exception).
5. Every money movement leaves a `payments` row.
6. Staff identity from `auth.uid()`, never from the client.
7. A feature is not done when its database objects exist — only when a human can
   operate it, or it is explicitly switched off.
8. Migrations run against production only after the day close, never during
   trading hours — and never without a `pg_dump` first.
9. **New:** never revoke a grant because an advisor flagged it. Trace every caller
   and every policy body that could reach the function first.
