# AUDIT-9 — core SQL functions

Read every schema function that hadn't been read in full this session:
`advance_order_status`, `generate_short_code`, `location_is_open`,
`trg_deduct_stock_on_paid`. Also `admin/layout.tsx` (clean — pure nav
chrome, no auth logic of its own, consistent with every page gating itself).

## Finding — `advance_order_status` has no transition whitelist (high, not fixed)

`advance_order_status(p_order_id, p_from, p_to, p_staff_id)` only checks
that the order's *current* status equals `p_from` — it never checks that
`p_from → p_to` is a legal step in the order lifecycle. There is no CHECK
constraint or trigger on `orders.status` that validates the sequence either
(the three triggers on that table are stock deduction, loyalty stamping,
and the void-approver role check — none of them gate *which* transitions
are allowed, only react to specific ones).

This function is exposed as a plain RPC to every `authenticated` staff
member (barista included — confirmed in the security advisors list). The
UI only ever calls it with the handful of transitions each screen offers,
but nothing stops a direct `/rest/v1/rpc/advance_order_status` call — from
a browser's dev console, curl with a stolen/legitimate staff session, or a
future bug in any screen — with `p_from: 'placed', p_to: 'collected'`.

Walk that through: the order jumps straight to `collected`.
`trg_deduct_stock_on_paid` only fires on a transition *to* `'paid'`, so
stock is never deducted. `loyalty_stamp_on_paid` never fires either, so no
stamp. And nothing in this path ever touches the `payments` table — the
order is marked collected with **zero payment rows**, directly breaking
rule 6 ("every order gets a payment row... this is what makes the day
reconcile"). Day close would show a `collected` order that contributes
nothing to either cash or GCash totals — a silent, undetected shortfall
that isn't a variance (nothing was "expected" of it), it's just gone from
the books. The only trace is an `audit_log` row recording the status
change, if anyone thinks to look.

**Not fixed yet** — this is a schema change to the central money-safety
function every screen in the app relies on, so flagging per CLAUDE.md
rather than guessing the right whitelist. The fix is a `CASE` table of
legal `(from, to)` pairs (`placed→accepted`, `placed→declined`,
`accepted→paid`, `accepted→expired`, `paid→preparing`, `preparing→ready`,
`ready→collected`, and the void transitions from wherever a void is
allowed) raising an exception on anything else — mirroring how
`public_place_order`'s bounds checks already raise on an invalid state
rather than silently accepting it.

## Checked, no bug found

- **`generate_short_code()`** — `select count(*)+1` then builds a code from
  it is a textbook read-then-write race, but `orders.short_code` has a
  `UNIQUE` constraint, so a true concurrent collision fails loudly (a raw
  `23505` surfaces to the customer as an order-placement error) rather than
  silently duplicating a receipt number. Acceptable at this shop's actual
  order volume; noting only because it's a recognizable pattern, not
  because it's caused or will likely cause a real incident.
- **`location_is_open()`** — matches the Phase 2 fix (checks `active` and
  `live_until`), no regression.
- **`trg_deduct_stock_on_paid`** — fires correctly on `→paid`, guarded by
  `old.status is distinct from 'paid'` so a no-op update (same status
  twice) can't double-deduct. Its only real exposure is the finding above:
  it assumes `paid` is always reached on the way to `collected`, which
  `advance_order_status` doesn't currently guarantee.
- **`src/app/admin/layout.tsx`** — pure nav chrome, no bug.
