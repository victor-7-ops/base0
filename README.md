# Base 0

Ordering and operations system for Base 0, a coffee shop at 20 Lemon St.,
Basak San Nicolas, Cebu City.

Walk-in customers order on a tablet at the counter; customers at home order
ahead on their phone. Both land in one queue, take a payment record, and
reconcile at close.

## Start here

| Read | For |
|---|---|
| `CLAUDE.md` | The rules. Loaded automatically by Claude Code every session. |
| `HANDOFF.md` | Why the system works the way it does. Read once, fully. |
| `BUILD-PHASE-1.md` | The ordered task list, with acceptance checks. |

Screen designs (33 boards): https://claude.ai/artifact/Q4Eg3uLEzGjYBrWyEDrW9j
Full specification: https://claude.ai/artifact/VMczUKvvxiSt7xHXh8i22d

Those live outside the repo on purpose — they are documents people comment on,
and a copy in git goes stale the first time one changes.

## Running it

```bash
npm install
cp .env.example .env.local      # fill in the Supabase values
npm run dev
```

Database, in order:

```bash
supabase/migrations/0001_schema.sql
supabase/migrations/0002_seed.sql
```

**The first migration will probably fail.** The schema parses as valid Postgres
but has not been run against a live database. The likeliest trouble is the
`auth.users` reference in `staff`, which needs Supabase Auth to exist first.
Fix forward, and note every schema change in a comment at the top of the file.

Verify the seed:

```sql
select c.name, count(*) from products p
  join categories c on c.id = p.category_id group by c.name order by 1;
-- 9, 7, 3, 3, 8, 4 — 34 drinks
```

## Scope

**Phase 1:** counter kiosk, barista queue, payments, day close.

Not yet: online ordering, Telegram, loyalty, inventory, delivery, events. The
schema supports all of them and the screens are designed, but building them now
delays the part that earns money.

## The rules that are not negotiable

Full list in `CLAUDE.md`. The three that cause the most damage when broken:

1. **Money is integer centavos.** Use `src/lib/money.ts`. Never a float.
2. **Copy prices onto order lines.** Never join to `products` for a historical
   price — a price change must not rewrite last week's receipts.
3. **Never bypass RLS with the service key.** If a query needs it, the policy is
   wrong.

Two rules live in the database rather than the app, because application code
gets rewritten and these must not quietly disappear:

- `paid_void_needs_approval` — a paid order cannot be voided without an owner
  recorded against it. Without this, cash walks out through the void button.
- `payments_reference_once` — a GCash reference can be approved exactly once.

## Two things in the seed that look wrong and are not

From the printed menu, December:

- **Ube Latte is ₱110 hot and ₱90 iced.** The hot one is dearer.
- **Iced Matcha Latte is 12oz at ₱130**, while the rest of Iced Non-Coffee is
  16oz.

Do not "fix" either without asking.
