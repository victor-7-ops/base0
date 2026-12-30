# AUDIT-20 — 2026-12-30

Scope: full pass before planning a backend/frontend split.

## Findings

### 1. Security advisors — clean, nothing new
Same accepted pattern as every prior audit: anon/authenticated-executable
SECURITY DEFINER functions, each internally role-gated or read-only.
Per CLAUDE.md rule 10, not actionable on an advisor warning alone.

### 2. Performance advisors — all pre-existing, none from this session
- 25 unindexed foreign keys (INFO) — never addressed, low traffic so far.
- 3 RLS policies re-evaluate `auth.uid()` per row instead of
  `(select auth.uid())` — `staff_self_read`, `audit_manager_insert`,
  `availability_staff_write`.
- 2 unused indexes (`staff_role_idx`, `audit_log_created_at_idx`).
- 50 "multiple permissive policies" findings — this is the app's
  deliberate pattern (a public-read policy plus a manager-write policy on
  the same table), not a bug, but it does mean every public SELECT runs
  both policies.
None of these are regressions and none block a frontend/backend split.
Worth a cleanup pass once traffic justifies it.

### 3. Build/test/types — all clean
- `npm test`: 21/21 pass.
- `tsc --noEmit`: 0 errors.
- `next build`: compiles and type-checks clean.

### 4. UI/backend coupling survey (for the split plan)
32 of the app's component/page files call `supabase.from(...)` or
`supabase.rpc(...)` directly inline, mixed into the same file as JSX and
Tailwind classes. Examples: `DayClosePanel.tsx`, `InventoryTable.tsx`,
`LocationsPanel.tsx`, `LoyaltyPanel.tsx`, `ManualOrderForm.tsx`,
`MenuTable.tsx`, `admin/page.tsx`, `admin/payments/page.tsx`,
`RecipeEditor.tsx`, `SettingsForm.tsx`, `admin/stuck/page.tsx`,
`checkout/page.tsx`, `KioskApp.tsx`, `OrderStatus.tsx`, `page.tsx`.

A thin `src/lib` layer already exists (`orders.ts`, `payments.ts`,
`void.ts`, `money.ts`, `cart.ts`) but most screens bypass it and call
Supabase directly. This is the core obstacle to changing UI/UX
independently of logic: a redesign of, say, the Recipes screen currently
means touching the same file that holds its data-fetching and mutation
calls, so a visual-only change still risks the data path.

## Net result
No new bugs, no new security issues. The app is in a clean, fully tested
state to begin planning the backend/frontend separation.
