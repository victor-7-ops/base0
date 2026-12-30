# Base 0 — project instructions

An ordering and operations system for Base 0, a coffee shop at 20 Lemon St.,
Basak San Nicolas, Cebu City. Read this before writing anything.

## Reference files

| File | What it is |
|---|---|
| `HANDOFF.md` | Why the system works the way it does. Read it once, fully, before the first task. |
| `schema.sql` | The complete Postgres schema. Run before `seed.sql`. |
| `seed.sql` | All 34 drinks, 6 categories, 4 add-ons, stock items, 6 recipes. |
| `BUILD-PHASE-1.md` | The ordered task list for this phase, with acceptance criteria. |

Screen designs: https://claude.ai/artifact/Q4Eg3uLEzGjYBrWyEDrW9j — 33 boards.
Build from those, not from imagination. If a screen you need isn't there, say so
rather than inventing one.

## Stack

Next.js (App Router) + TypeScript, Tailwind, Supabase (Postgres, Auth, Storage,
Realtime), Vercel. Telegram via webhook, but **not in Phase 1**.

## Scope right now

**Phase 1 only: counter kiosk, barista queue, payments, day close.**

Not now: online customer ordering, Telegram, delivery, loyalty, inventory,
events. The schema supports all of them and the designs exist, but building them
now delays the thing that earns money. If a task seems to need one of them,
it probably doesn't — check `BUILD-PHASE-1.md` and ask.

## Rules that are not negotiable

1. **Money is integer centavos.** Never floats, anywhere, not even in display
   helpers. Documented exception: `stock_items.cost_cents_per_unit` is
   `numeric`, because cost per gram/ml of an ingredient is genuinely
   fractional. `deduct_stock_for_order`/`order_stock_usage` round to the
   nearest centavo per recipe line before writing a `stock_movements.value_cents`
   row, so COGS can accumulate small rounding drift across lines — accepted
   as informational cost tracking, not money actually moving (no `payments`
   row is ever non-integer). Decided Phase 6 (S3).
2. **Copy prices onto `order_items` at order time.** Never join to `products`
   for a historical price. A price change must not rewrite last week's receipts.
3. **Hot and iced are separate products.** Size is fixed per category — 12oz
   hot, 16oz iced, 22oz frappe. There is no size selector in any UI.
4. **Never bypass RLS with the service key.** If a query only works with the
   service key, the policy is wrong — fix the policy. Flag it if you can't.
5. **Every status change goes through `advance_order_status`.** Check the
   returned row count. Zero means someone else already moved it; that is a
   normal outcome, not an error to retry.
6. **Every order gets a payment row** — cash, GCash, rejected, void (negative),
   free (zero). This is what makes the day reconcile.
7. **Voiding an unpaid order is a barista action; voiding a paid one needs the
   owner.** Enforced by a CHECK constraint. Do not work around it.
8. **Mobile number is optional everywhere.** It is for loyalty, not identity.
   Never a required field, never a login.
9. **A loyalty-free (redeemed) drink earns no stamp.** Stamps represent
   purchases; a free drink is not one. Decided Phase 6 (L3). Enforced in
   `loyalty_stamp_on_paid`.
10. **A Supabase advisor warning about SECURITY DEFINER reachability is not
    actionable on its own.** Trace every caller and every RLS policy body
    that could reach the function before revoking a grant — Postgres
    evaluates every permissive policy on a table to OR them, so a missing
    EXECUTE on a function one policy calls can break every other policy's
    SELECT too. Decided Phase 5/6 after the anon-RLS outage.
11. **Two token pairs fall short of 4.5:1 contrast: dark `muted` on `green`
    (4.45) and light `good` on `page` (4.31).** Both are restricted to large
    text (≥24px, or ≥19px bold) — never body copy. Decided Phase 8 (Milestone 1)
    rather than darkening the tokens, to keep the palette exactly as designed.

## Conventions

- Server components by default; client components only where interaction needs
  them.
- Supabase types generated, not hand-written.
- No `any`. No silent `catch {}`.
- Dates and business days in `Asia/Manila`. The schema already does this —
  match it rather than converting in the app.
- Tailwind only; no component library. The designs use plain CSS values that
  map directly to Tailwind's scale.

## Design tokens

Staff screens are light on purpose — the admin is used in daylight and a GCash
receipt reads better on a pale background.

```
Staff   page #EFEDE7  card #FFFFFF  nav #16403F  gold #C8A04A
        ink #1A1A18   muted #6B6B63 good #2E7D4F danger #B23B2C  gcash #1F6FA8
Kiosk   page #14100D  card #1F1814  green #1B3A3C gold #C8A04A
        ink #F4EDE1   muted #A89A88 line #2E2822  on-gold #14110D
```

Cormorant Garamond for display, Inter for UI.

## When to stop and ask

Stop and bring it back to the planning session rather than guessing:

- Anything in the **Open decisions** list in `BUILD-PHASE-1.md` that is still
  unanswered and now blocks you.
- A rule in this file appears wrong for a real case you've hit.
- The schema needs a change. Say what and why; don't edit `schema.sql` quietly.
- A design board contradicts `HANDOFF.md`.

Guessing on any of these costs more to unpick than the wait costs.

## What "done" means for a task

Not "the code exists". A task is done when the screen matches its board, the
behaviour matches the rule, and you have run the acceptance check written
against it in `BUILD-PHASE-1.md`.
