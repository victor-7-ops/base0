# BUILD-PHASE-6 — verification and bug fixes

**No deployment in this phase.** Go-live happens when Victor says so; the Phase 5
infrastructure tasks stay parked until then.

**Method:** read the live schema and function bodies directly, independently of the
audit log and the phase docs. 2026-12-30, project `bcshegvplnemjzcejwxt`, 47
migrations, 0 orders, 5 staff rows.

---

## Part 1 — What the plan claimed, and what is actually true

**Confirmed done, verified in the live database:**

| Claim | State |
|---|---|
| RLS enabled on every public table | ✅ all tables |
| `search_path` pinned on every SECURITY DEFINER function | ✅ none mutable |
| `is_staff_at_least` anon grant restored (0048) | ✅ |
| `orders.idempotency_key` + unique index | ✅ `orders_idempotency_key_key` |
| `advance_order_status` no longer takes `p_staff_id` | ✅ 3-arg signature only — Phase 4 Task 4 item 3 is done, which the status update didn't mention |
| `receipts` bucket private, 5MB limit | ✅ |
| `gcash-qr` bucket public, 5MB limit | ✅ |
| `payments` + `orders` in realtime publication | ✅ |
| `business_date` Manila on orders, payments and close | ✅ |
| `day_closes` unique on `(location_id, business_date)` | ✅ |
| Stock returned on void | ✅ — in `staff_void_order`, not a trigger. I previously assumed this was missing; it isn't. |
| Money columns are integer | ⚠️ one exception, see S3 |

**Still open from earlier phases:** `orders_door` hardcoded `0` in
`staff_close_day` (third instance of that pattern).

**Do not do:** the `expire_unpaid_orders` revoke from Phase 4 Task 4 item 2 —
`src/app/admin/page.tsx:41` calls it on every dashboard load.

---

## Part 2 — New findings

Severity order. None of these would be caught by a linter, an advisor, or the
current test suite.

### M1 — Voiding a loyalty-free order refunds money that was never collected
**Critical. Money.**

`staff_redeem_loyalty` records a free drink as a payment row of
`amount_cents = 0`, method `cash`, state `approved`, and sets `paid_at`.

`staff_void_order` then computes the void row as:

```sql
case when v_is_paid then -v_order.total_cents else 0 end
```

`v_is_paid` is `paid_at is not null`, which is true for a loyalty-free order. So
voiding a redeemed free ₱95 drink writes a void payment of **−₱9500** against an
order where ₱0 was taken.

At day close, `voidedCents = -sum(voided)` → `+9500`, and
`dayTotal = cash + gcash − voidedCents` subtracts ₱95 that never existed. The
drawer comes up ₱95 *over* the system, every time a free drink is voided, and the
variance is unexplainable from the close screen.

**Fix:** the void amount must be the sum of approved payments for that order, not
`total_cents`:

```sql
select coalesce(sum(amount_cents), 0) into v_paid_cents
  from payments where order_id = p_order_id and state = 'approved';
...
values (..., case when v_is_paid then -v_paid_cents else 0 end, ...)
```

This also makes the code correct for any future partial or split payment rather
than only for the loyalty case.

---

### L1 — Loyalty redemptions are recorded and never read
**Critical. Free drinks, unbounded.**

```sql
-- loyalty_standing(p_mobile)
select count(*)::int,
       (select loyalty_orders_needed from store_settings where id),
       count(*)::int > 0
         and count(*)::int % (select loyalty_orders_needed from store_settings where id) = 0
  from loyalty_stamps where mobile = p_mobile
```

`loyalty_redemptions` is written by `staff_redeem_loyalty` and read by nothing.
`free_due` is `stamps % N = 0`, and redeeming does not remove or mark any stamp.

So: customer hits 5 stamps → `free_due` true → redeems → stamps still 5 →
`5 % 5 = 0` → **`free_due` is still true**. They can redeem again immediately, and
again, indefinitely.

The only thing that breaks the loop is the free order itself earning a stamp
(6 stamps → `6 % 5 = 1` → false). But that requires `orders.customer_mobile` to be
set, and `staff_redeem_loyalty` takes the mobile as a *parameter* — it never
writes it to the order row. So on any redemption where the customer gave their
number at the counter rather than at order time, the exploit is open-ended.

**Fix:** compute entitlement from both tables:

```sql
earned     = floor(count(stamps) / N)
redeemed   = count(loyalty_redemptions for this mobile)
free_due   = earned > redeemed
```

---

### L2 — Modulo is the wrong operator, independently of L1

Even with redemptions counted, `stamps % N = 0` is wrong. At N=5 and 12 stamps,
`12 % 5 = 2` → not due, although two free drinks have been earned and none taken.
A customer who gets ahead of the counter silently loses entitlements. The
`floor(stamps / N) - redeemed` form in L1 fixes both.

---

### L3 — A free drink earns a stamp toward the next free drink
**Needs a decision, not necessarily a fix.**

`orders_loyalty_stamp_on_paid` fires on any `→ paid`, including the ₱0 payment
`staff_redeem_loyalty` writes. Where the order row carries a mobile, the redeemed
free drink itself advances the counter.

Generous reading: fine, it's a loyalty programme. Strict reading: stamps should
represent purchases, and a free drink is not one. Either is defensible — decide
and make the code say so explicitly, because right now it happens by accident of
trigger ordering rather than by intent.

---

### L4 — Voiding a redemption leaves the redemption recorded

`staff_void_order` removes the loyalty *stamp* (via the trigger) but not the
`loyalty_redemptions` row. Harmless today because nothing reads that table — but
once L1 is fixed it becomes a real bug: a voided free drink permanently consumes
an entitlement the customer never received. Fix L1 and L4 in the same commit.

---

### S1 — Add-ons deduct no stock

`recipe_lines` is `(id, product_id, stock_item_id, quantity)`. It keys on products
only. `deduct_stock_for_order` joins `order_items → recipe_lines` and never touches
`order_item_addons`.

So an extra espresso shot, extra syrup, or any other add-on consumes real
ingredients and deducts nothing. Inventory drifts in one direction, permanently,
and the drift is invisible — the numbers look plausible, they are just wrong.

**Fix:** either add `addon_id` to `recipe_lines` (nullable, mutually exclusive with
`product_id`) and extend both the deduct and the void-return queries, or decide
add-ons are deliberately untracked and write that into CLAUDE.md so the next
person doesn't read the inventory figures as complete.

---

### S2 — Stock can go negative silently

`deduct_stock_for_order` does `on_hand = on_hand - used` with no guard. Nothing
raises, nothing flags, nothing stops a sale. The first signal is a barista finding
no milk while the system says there is some.

Phase 4's acceptance criteria asked for "a stated rule, not a crash" here. There
is currently no rule. Options: block the sale, allow it and flag the item sold-out,
or allow it and raise a low-stock warning. Any is fine; none is not.

---

### S3 — `stock_items.cost_cents_per_unit` is `numeric`

The only non-integer money column in the schema, against rule 1. Probably
deliberate — cost per gram of milk is genuinely fractional — but it is currently
an undocumented exception, and `deduct_stock_for_order` rounds per recipe line,
so COGS accumulates rounding drift across lines.

Decide: document it as a deliberate exception with the rounding behaviour stated,
or store cost in a smaller unit (centavos per 1000 units) and keep it integer.

---

### S4 — A barista voiding a paid order gets a raw constraint error

`staff_void_order` requires only `is_staff_at_least('barista')` to proceed, then
sets `void_approved_by` to null when the caller is not an owner. The
`paid_void_needs_approval` check and the `orders_void_approver_is_owner` trigger
then reject it — so the security boundary holds, which is the important part.

But the barista sees a Postgres constraint violation rather than "this needs owner
approval." Raise a clear exception early in the function instead, and keep the
constraint as the backstop.

---

## Part 3 — The test suite has a hole exactly where the bug is

`npm test` is 9/9 green and includes a loyalty test. The loyalty test covers
**accrual** — stamp on payment, none at creation, none on expiry, removed on void,
one per order. L1 and L2 are **redemption** bugs, and nothing tests redemption.

That is the lesson worth carrying: a passing suite tells you the paths it covers
are sound, not that the feature is sound. Every fix below gets a test, and the
gap-finding question for the suite is "which function has no test that calls it,"
not "do the tests pass."

Functions with no test coverage at all, as far as I can tell from the schema:
`staff_redeem_loyalty`, `loyalty_standing`, `staff_void_order` (the stock-return
branch), `deduct_stock_for_order` (add-on and negative cases), `staff_close_day`
(the loyalty-free and voided-free interaction).

---

## Tasks

### Task 1 — Fix M1, the void refund amount
Sum approved payments instead of using `total_cents`.

**Acceptance criteria**
- Redeem a free drink, void it: the void payment row is `0`, not `-total_cents`.
- Pay a normal order in cash, void it: the void row is `-total_cents` as before.
- Day close over a day containing one redeemed-and-voided free drink and one
  normal cash sale balances to the centavo against hand arithmetic.
- Test added covering both cases.

### Task 2 — Fix L1, L2 and L4 together
Rewrite `loyalty_standing` to `floor(stamps / N) > redemptions`; delete the
`loyalty_redemptions` row when a redeemed order is voided.

**Acceptance criteria**
- 5 stamps, N=5, 0 redemptions → due. Redeem → not due.
- 12 stamps, N=5, 1 redemption → due (this fails today).
- 10 stamps, 2 redemptions → not due.
- Redeem, then void the free order → entitlement returns, stamp count unchanged
  by the void beyond the trigger's own removal.
- Attempting a second redemption immediately after one raises.
- Tests covering all five.

### Task 3 — Decide L3
Stamp on a free drink: keep or suppress. Implement the decision explicitly in the
trigger rather than leaving it to ordering. Record it in CLAUDE.md.

### Task 4 — Decide and fix S1, add-on stock
Either extend `recipe_lines` to add-ons and update both the deduct and void-return
queries, or document add-ons as untracked.

**Acceptance criteria (if tracked)**
- An order with an extra shot deducts the add-on's ingredients.
- Voiding that order returns them.
- An untracked add-on deducts nothing and does not error.

### Task 5 — S2, the negative-stock rule
Pick a rule, implement it, test it at the boundary (exactly enough stock, one
short).

### Task 6 — S3 and S4
Document or convert `cost_cents_per_unit`; raise a clear error for a barista
voiding a paid order.

### Task 7 — `orders_door`
Populate it or drop the column. Third time this pattern has appeared; close it.

### Task 8 — Coverage pass
For every SECURITY DEFINER function in `public`, confirm a test calls it. Write
tests for the uncovered ones listed in Part 3. The deliverable is a list of
functions with their covering test, not a green run.

### Task 9 — Verify
Re-run the full matrix after the above: every screen × role, every order state,
the seven failure paths from Phase 4 Task 8. Specifically re-walk the loyalty
flow end to end, since Tasks 2 and 3 change its semantics.

---

## Rules

1. Money is integer centavos — one documented exception pending Task 6.
2. Prices server-side only.
3. RLS never bypassed with the service key.
4. Status changes through `advance_order_status` (`void.ts` documented exception).
5. Every money movement leaves a `payments` row — and the row's amount is what was
   actually collected, not what was owed (Task 1).
6. Staff identity from `auth.uid()`, never from the client.
7. A feature is not done when its database objects exist.
8. Migrations only after the day close, never during trading hours, never without
   a `pg_dump`.
9. Never revoke a grant because an advisor flagged it — trace callers and policy
   bodies first.
10. **New:** a table that is written and never read is a bug. `loyalty_redemptions`
    was one for as long as it existed.
