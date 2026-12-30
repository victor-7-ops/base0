# RUNBOOK — Base 0

Phase 5 Task 9. What to do when something breaks in production. Written now,
before any of it is needed — update it as each dependency (Vercel, Supabase
Pro, Sentry) actually goes live, since parts of this are the *procedure* to
follow once they exist, not proof they already do.

**Status of what this runbook assumes (check before trusting any section):**

| Dependency | Status |
|---|---|
| Vercel project connected | not yet — Task 7 |
| Supabase Pro (PITR, 7-day+ logs) | **declined, by decision — staying free tier.** No PITR, 1-day log retention, and the project auto-pauses after 7 days idle (check it hasn't before a slow week). Manual `pg_dump` before every production migration is the only backup there is — do not skip it. |
| Sentry | not yet, by decision — Task 4 |
| Production Telegram bot | not yet — Task 5 |
| A restore has actually been tested | not yet — do this before go-live |

---

## 1. App rollback (bad deploy, broken build, obvious regression)

Once Vercel is connected:

1. Vercel dashboard → the project → **Deployments**.
2. Find the last deployment that was good (before the one that broke it).
3. Click it → **Promote to Production** (or "Instant Rollback" if offered).
4. Confirm the production URL now serves the old build — reload
   `/admin` and `/` and check they load.
5. No data is touched by this. It only changes which built code serves
   requests. Safe to do immediately, no approval needed beyond "yes this is
   broken."
6. Fix the actual bug on a branch, test it, redeploy normally. Don't rush a
   second production deploy to fix the first one — that's how two bad
   deploys happen in one night.

---

## 2. Database restore (bad migration, bad data, accidental delete)

**This is the hard one and the one that loses data.** Read this before you
need it, not during.

### Why there's no "undo migration"

41+ forward-only migrations, no down-migrations. Writing them retroactively
isn't worth it — the real safety net is a snapshot taken *before* the risky
change, not a rollback script written *after*.

### The rule that makes this survivable

**Migrations run against production only after the day's close, never during
trading hours.** The day close is the natural snapshot boundary: if a
migration breaks something, the worst case is losing a few minutes of
post-close activity, not a day of real orders.

### Before any production migration

1. Confirm the day is closed (`day_closes` has today's row for every active
   location).
2. Take a snapshot — **free tier, no PITR, this step is mandatory, not a
   nice-to-have:** `pg_dump` the database first, or at minimum export
   `orders`, `payments`, `day_closes` via the SQL editor and save the file
   somewhere durable (not this repo). There is no second chance if this is
   skipped.
3. Run the migration.
4. Smoke-test: load `/admin`, place one test order, confirm the queue and
   day-close pages still work.

### If a migration breaks production

1. **Don't try to hand-unwind it against live data.** Restore instead.
2. Supabase dashboard → Database → Backups → restore to the noted point
   (PITR) or a prior daily backup.
3. Accept that anything written after the snapshot is gone. This is why the
   migrate-after-close rule exists — it bounds the loss to "stuff that
   happened after close," which should be close to nothing.
4. After restoring, re-apply the broken migration's *fix*, not the original,
   following the before-migration steps above again.
5. Re-run `npm test` locally against the restored schema shape before
   trusting it.

### Test this once, before go-live

An untested backup is a belief, not a fact. Before real customers:

1. Take a real snapshot of the then-current (test) data.
2. Make an obviously destructive change (drop a table, or just insert junk
   rows).
3. Restore to the snapshot.
4. Confirm the junk is gone and the real data is back.
5. Record the date this was done and who did it, below.

**Restore test log:**

| Date | Performed by | Result |
|---|---|---|
| _(not yet done)_ | | |

---

## 3. Telegram webhook re-registration

If the bot stops responding to taps, or you rotate `TELEGRAM_WEBHOOK_SECRET`:

1. Confirm the bot token and webhook secret are current in the production
   env vars.
2. Re-register the webhook:
   ```
   POST https://api.telegram.org/bot<TOKEN>/setWebhook
   {
     "url": "https://<production-domain>/api/telegram/webhook",
     "secret_token": "<TELEGRAM_WEBHOOK_SECRET>"
   }
   ```
3. Confirm it took:
   ```
   GET https://api.telegram.org/bot<TOKEN>/getWebhookInfo
   ```
   Check `url` matches production and `last_error_message` is empty.
4. Tap a button in the staff group on a real (or test) order, confirm it
   moves.

If the bot account itself can't sign in (password rotated, account locked):
check `staff` table — the bot's row must still have `role = 'barista'` and a
live `auth_user_id`. Never give it a higher role; see CLAUDE.md rule 7.

---

## 4. Who to call

_(Victor: fill this in before go-live — who gets paged for what, and how)_

| Situation | Who | How |
|---|---|---|
| Site is down | | |
| Payment/money looks wrong | | |
| Telegram bot stopped working | | |
| Supabase itself is down (their incident, not ours) | | |

---

## 5. Quick reference — rules that protect this runbook from being needed

From `CLAUDE.md` and `BUILD-PHASE-5.md`, restated here because this is where
you'll be reading under pressure:

1. Migrations: after close, never during trading hours.
2. Money: integer centavos, server-side only, never trust the client.
3. Every status change through `advance_order_status` — zero rows moved is
   normal, not a bug.
4. Never bypass RLS with the service key. If something only works with it,
   the policy is wrong.
5. The bot's staff account is a barista. Always.
