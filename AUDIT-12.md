# AUDIT-12 — Telegram webhook, payments.ts, void.ts

## Checked, no bug found

- **`src/app/api/telegram/webhook/route.ts`** — secret-token check (AUDIT-4
  C-1) is constant-time and correct, chat-id scoping stops a different chat
  the same bot is in, every action routes through the normal
  `advance_order_status`/`approveReceipt`/`recordPayment` path, stale taps
  degrade to a toast instead of erroring. Clean.
- **`src/lib/payments.ts`** — `recordPayment`/`approveReceipt` are correct:
  reference-reuse checked before insert, `payments_one_approved_per_order`
  (unique index) is the real race guard and a `23505` is treated as
  "already paid," not an error. `amountCents` always traces back to
  `orders.total_cents`, which is now server-computed everywhere (kiosk/manual
  via `staff_create_order`, web via `public_place_order`) — the AUDIT-11
  fix closed this loop for payments too, not just order creation.
- **`src/lib/void.ts`**'s void logic itself (atomic update, race-guarded by
  `.eq('status', order.status)`, payment row correctly negative/zero) is
  correct.

## Finding — every "who did this" field is client-supplied, not server-verified (high, not fixed)

`voidOrder`, `recordPayment`, `approveReceipt`, `rejectReceipt`,
`LoyaltyPanel`'s redeem action, and `DayClosePanel`'s close action all take
a `staffId` argument from the calling React component and write it straight
into `taken_by` / `approved_by` / `void_approved_by` / `voided_by` /
`given_by` / `closed_by`. That id comes from a prop the server component
set at page load — nothing re-checks it against the actual signed-in
session (`auth.uid()`) at write time.

This is the exact same class of bug AUDIT-11 finding 3 just closed for
order prices (client-supplied data trusted on a money-critical write), but
on identity instead of price, and it's the field CLAUDE.md rule 7 exists
to protect: `voidOrder`'s owner-approval trigger only checks that
`void_approved_by` *is an owner* — not that it's *the person actually
signed in*. Since `voidOrder` is an ordinary exported client function
bundled with the anon key already in the browser, anyone with devtools open
can call it directly with a different `staffId` than their own. A barista
who knows (or finds, e.g. in a network response) the owner's staff UUID
could void a paid order and attribute the approval to the owner, who never
saw it — defeating rule 7 without ever tripping the trigger that's
supposed to enforce it. The same gap lets any staff action get attributed
to someone else: a cash payment "approved by" a different name, a day
close "closed by" someone who wasn't there.

**Not fixed** — the real fix is the same shape as `staff_create_order`:
move each of these through a `SECURITY DEFINER` RPC that derives the
staff id itself from `select id from staff where auth_user_id = auth.uid()`
and ignores whatever the client sends, rather than trusting a parameter.
That's five call sites (void, cash/GCash recording, receipt approve/reject,
loyalty redeem, day close), not a one-line patch — flagging per CLAUDE.md
rather than guessing scope. Worth your call on whether to do all five now
or just void (the one with a named rule) first.
