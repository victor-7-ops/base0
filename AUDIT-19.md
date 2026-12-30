# AUDIT-19 — 2026-12-30

Scope: full pass after Phase 6 (M1, L1/L2/L3/L4, S1/S2/S3/S4, Task 8 coverage list).

## Findings

### 1. Security advisors — clean, nothing new

8 anon-executable + 23 authenticated-executable SECURITY DEFINER functions,
1 leaked-password-protection toggle. Two new entries this pass
(`order_stock_usage`, `staff_create_order` — new/touched functions from
Phase 6) fit the same already-accepted pattern as every other function on
this list: anon-executable but with no money-moving side effect on its own
(`order_stock_usage` is a read-only `language sql` helper) or gated by an
internal staff-role check. Per CLAUDE.md rule 9/10, not actionable on an
advisor warning alone. No action taken.

### 2. Build, types, tests — all clean

- `npm test`: 14/14 pass.
- `tsc --noEmit`: 0 errors.
- `next build`: compiles and type-checks clean.

### 3. Phase 6 migrations (0049–0053) — reviewed, no issues found

Reviewed `staff_void_order`'s three successive rewrites (0049 refund
amount, 0050 redemption delete, 0053 clear error), `loyalty_standing`'s
rewrite (0050), `loyalty_stamp_on_paid`'s suppress-on-free (0051), and the
new `order_stock_usage`/`deduct_stock_for_order`/`recipe_lines` addon
extension (0052). All match their acceptance criteria, all covered by the
tests added alongside them, all applied to cloud and verified via the
local test suite after each `db reset`.

### 4. RecipeEditor.tsx add-ons tab — reviewed, no issues found

The tab-switch, addon-target save/delete logic (matching by `addon_id` +
nullable `addon_option_id`), and local state updates were checked against
`tsc` and a visual read-through. No type errors, no state desync between
`product`/`addon` selection paths.

### 5. COVERAGE.md — 16 of 29 SECURITY DEFINER functions have no automated
test (unchanged from when written this session). None are money paths;
the receipt approve/reject pair and `public_submit_receipt` are the ones
worth closing before stage 2 (web ordering) goes live, since they sit on
the GCash payment path. Not acted on this pass — already flagged with a
clear next-step note in COVERAGE.md itself.

## Net result

No new bugs, no new security issues, no regressions from Phase 6's five
database migrations and one UI extension. Everything committed and pushed.
