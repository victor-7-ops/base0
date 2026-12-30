# BUILD-PHASE-3 — audit remediation

**Source:** AUDIT-4.md (independent audit pass, 2026-12-28)
**Scope:** fix the ten findings from AUDIT-4. No new features.
**State at plan time:** `orders`, `payments`, `loyalty_stamps`, `day_closes` all
empty. No backfill or data migration is needed anywhere in this phase. That
changes the moment the shop takes a real order, so this phase should land first.

## Decisions taken (do not re-litigate)

- **D-1 — reconciliation:** customer GCash receipts write as
  `method = 'gcash_receipt'` and merge into the existing GCash line at day
  close. `method = 'online'` is reserved for a future payment gateway and is
  written by nothing after this phase.
- **D-2 — split payments:** not supported. One approved payment per order,
  enforced by a unique index.
- **D-3 — void and loyalty:** voiding a paid order removes the loyalty stamp.

## Rules that still hold from Phase 1 and 2

1. Money is integer centavos. Never floats.
2. Prices are copied onto `order_items` at order time, never joined from `products`.
3. Status moves go through `advance_order_status`. `void.ts` is the one
   documented exception.
4. RLS is enforced in Postgres. The service key is never used to bypass it.
5. Hot and iced are separate products. No size selector.
6. Every state change that moves money leaves a `payments` row.

---

## Task 1 — Authenticate the Telegram webhook

**Finding:** C-1. Highest priority in the phase. Do not deploy anything else
before this.

**Files:** `src/app/api/telegram/webhook/route.ts`, `.env.local`, Vercel env vars

1. Generate a random secret. Store as `TELEGRAM_WEBHOOK_SECRET` in `.env.local`
   and in Vercel (all environments).
2. Re-register the webhook with Telegram passing `secret_token` set to that value:
   `POST https://api.telegram.org/bot<TOKEN>/setWebhook` with `url` and `secret_token`.
3. In the route handler, **before parsing the body**, compare the
   `x-telegram-bot-api-secret-token` header against the env var using a
   constant-time comparison (`crypto.timingSafeEqual` on equal-length buffers).
   Return `401` with no body on mismatch.
4. After parsing, check `callback_query.message.chat.id` against the
   `telegram_chat_id` of the order's location. Return `200` with no action on
   mismatch — Telegram retries non-2xx, and this is not a transient failure.
5. Do not log the secret or the header value.

**Acceptance criteria**
- `curl -X POST <deploy>/api/telegram/webhook -d '{}'` with no header returns 401.
- The same request with a wrong header returns 401.
- A real button tap from the staff group still works end to end.
- A valid-secret request carrying a `chat.id` that is not the configured chat
  changes nothing in the database.

---

## Task 2 — Remove the approve-without-payment fallback

**Finding:** C-1, second half. This branch is what turns the missing auth into
free drinks, and it is not a workflow staff need — cash is recorded at the
counter, receipts arrive via `public_submit_receipt`.

**File:** `src/app/api/telegram/webhook/route.ts`

1. In the `approve` branch, when no `pending` payment row exists for the order,
   do not insert a payment and do not advance the order. Edit the Telegram
   message to say the receipt is no longer pending (it was handled on the
   dashboard, or never submitted) and return.
2. Keep the existing behaviour when a pending row does exist.

**Acceptance criteria**
- `approve:<id>` on an order with no pending payment inserts no `payments` row
  and leaves `orders.status` unchanged.
- `approve:<id>` on an order with a pending payment still approves it and moves
  the order to `paid`.
- No code path anywhere now writes `method = 'online'`.

---

## Task 3 — Make online payments reconcile

**Finding:** C-2. Do before the first day close.

**Files:** the `public_submit_receipt` migration, `src/app/admin/close/page.tsx`,
`src/app/admin/close/DayClosePanel.tsx`

1. Pull the current definition with
   `select pg_get_functiondef('public_submit_receipt'::regproc);` and edit it in
   place — do not rewrite it from scratch. Change the inserted `method` from
   `'online'` to `'gcash_receipt'`. Change nothing else in the body.
2. `close/page.tsx` needs no change to its sums once step 1 lands, because
   `gcashRecorded` already covers `gcash_receipt`. Verify this rather than
   assuming it.
3. `DayClosePanel.tsx` hardcodes `orders_online: 0` in its insert. Replace with a
   real count of orders placed through the web path for the day. If there is no
   column distinguishing web from kiosk orders, add one (`orders.channel`,
   defaulting to `'kiosk'`, set to `'web'` by `public_place_order`) rather than
   inferring it from payment method.

**Acceptance criteria**
- A web order paid by GCash receipt appears in `gcashRecorded` and in
  `dayTotalCents`.
- The GCash variance line reconciles to zero when the counted GCash balance
  matches the receipts.
- `day_closes.orders_online` is non-zero on a day with web orders.
- `select count(*) from payments where method = 'online'` stays 0.

---

## Task 4 — Apply the schema guards

**Findings:** H-1, H-2, H-3, H-4, L-1.

**File:** `supabase/migrations/0018_audit_4_fixes.sql` (draft provided — review it,
do not apply blind)

1. Review the draft migration against the live schema. Confirm
   `public_set_telegram_message_id`'s argument types match the `revoke` signature
   before running it.
2. Apply it.
3. Remove the client-side loyalty insert at `src/app/kiosk/KioskApp.tsx:190` —
   the trigger now handles both order paths. Leave the surrounding comment,
   updated to point at the trigger.
4. Add `on conflict`/`23505` handling in `src/lib/payments.ts`: `recordPayment`
   and `approveReceipt` should treat a unique violation on
   `payments_one_approved_per_order` as "already paid" and return a result the
   UI can show, not throw.
5. Change the webhook's pending-payment lookup from a bare
   `.eq('state','pending').maybeSingle()` to
   `.order('created_at', { ascending: false }).limit(1).maybeSingle()` so it
   degrades gracefully even with the index in place.

**Acceptance criteria**
- Two concurrent `recordPayment` calls for one order produce exactly one
  `approved` row; the loser gets a handled result, not a 500.
- Two `public_submit_receipt` calls for one order: the second raises a clear
  error, and the Telegram approve button still works.
- A web order with a mobile number earns exactly one stamp, on payment.
- A kiosk order with a mobile number earns exactly one stamp, on payment — not
  at creation.
- An order that expires unpaid earns no stamp.
- Voiding a paid order removes its stamp.
- `anon` can no longer execute `public_set_telegram_message_id`.

---

## Task 5 — Enforce capacity and bounds in `public_place_order`

**Finding:** M-1.

1. Pull the current definition with `pg_get_functiondef` and edit in place. The
   existing price-lookup logic is correct and must survive unchanged — that is
   the main risk in this task.
2. Add: reject `p_pickup_slot` outside the location's open window for that day,
   and reject slots in the past.
3. Add: count orders already placed in the pickup band and raise when the insert
   would exceed that band's `capacity_bands.capacity`.
4. Add: cap `quantity` at 20 per line and reject orders with more than 30 lines.
5. Raise distinguishable errors for each case so checkout can show the right
   message.

**Acceptance criteria**
- A direct RPC call into a full band is rejected.
- A direct RPC call with a pickup slot in the past is rejected.
- A direct RPC call with `quantity: 9999` is rejected.
- A normal order through the checkout UI still succeeds, with prices unchanged
  from before this task — compare one order's `order_items` rows against a
  pre-change order.

---

## Task 6 — Authenticate the notify-order route

**Finding:** M-2.

**File:** `src/app/api/telegram/notify-order/route.ts`

Pick one:
- **(a)** Have `public_place_order` return a single-use notify token, stored on
  the order, which the route verifies and clears. Keeps the browser call.
- **(b)** Move the notify out of the browser entirely — have
  `public_place_order` fire it via `pg_net`, and delete the route.

(b) is cleaner and removes the endpoint rather than guarding it, but couples
order placement to Telegram availability. Choose, and say which in the commit.

**Acceptance criteria**
- An arbitrary POST with a valid order id does not produce a Telegram message.
- A real checkout still notifies the staff group exactly once.

---

## Task 7 — Cache the bot session

**Finding:** L-2.

**File:** `src/lib/telegram.ts`

`telegramStaffClient()` signs in on every webhook call. Cache the session at
module scope for the process lifetime and reuse it, re-authenticating only on an
expired-token error. Do not switch to the service-role key (rule 4).

**Acceptance criteria**
- Ten button taps in quick succession produce one sign-in, not ten.
- A tap after the session expires still works.

---

## Task 8 — Verify

Last task. Do not mark the phase done without it.

1. Re-run the exploit from C-1 against the deployed site. It must fail.
2. Place a web order end to end: checkout → receipt submit → Telegram approve →
   prepare → collect. Confirm one payment row, one stamp, correct day-close
   figures.
3. Place a kiosk order end to end. Same checks.
4. Void a paid order. Confirm the stamp is gone and the close still balances.
5. Run a day close and confirm `dayTotalCents` matches hand-arithmetic over the
   `payments` rows.
6. Re-run `get_advisors` for security and performance; confirm no new findings.

**Acceptance criteria**
- All six pass, with the actual figures written into the commit message or a
  short VERIFY-PHASE-3.md.

---

## Not in this phase

AUDIT-4 covered the six areas listed as built. These were not read and are not
addressed here: `OrderStatus.tsx`, the delivery surface, the events surface, and
the pop-up location screens. If those shipped in Phase 2, they need their own
pass — flag it rather than assuming this phase covered them.
