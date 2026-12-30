# AUDIT-18 — 2026-12-30

Scope: performance advisors (not checked in any prior audit) + migration file/cloud sync.

## Findings

### 1. Performance advisors — all low-priority, none fixed

- **24 unindexed foreign keys** (INFO) — every FK on every table. At this
  scale (one coffee shop, low query volume) this is noise, not a real
  problem. Worth revisiting only if a dashboard query gets slow.
- **3 `auth_rls_initplan`** (WARN) — `staff_self_read`, `audit_manager_insert`,
  `availability_staff_write` call `auth.uid()`/`auth.<fn>()` directly instead
  of `(select auth.<fn>())`, so Postgres re-evaluates it per row instead of
  once. Cheap one-line fix each, but at this table size (dozens to low
  hundreds of rows) it's not measurable. Flagging for whenever RLS policies
  are next touched, not fixing now.
- **2 unused indexes** (`staff_role_idx`, `audit_log_created_at_idx`) — too
  early to call these dead; the app hasn't been live long enough for every
  code path to have run.
- **50 `multiple_permissive_policies`** (WARN) — this is the direct shape of
  the pattern that caused the anon-RLS outage (AUDIT-17 finding #1): every
  public-read table also has a manager-write `ALL` policy, so Postgres
  evaluates both for every SELECT. Functionally fine (that's by design —
  `anon-rls.test.js` exists because of it), just not the cheapest possible
  policy layout. Not worth restructuring for a single-location shop's query
  volume.

None of these are correctness or security issues — just scale-readiness
notes for later. Not acted on.

### 2. Migration naming drift — cosmetic, not a real gap

Local `supabase/migrations/` has a clean, sequential 0001–0048. The cloud
project's applied-migration ledger has the same 48 changes but under
different names/timestamps for a few of them (`0018a_fix_receipt_method`,
`0012b_fix_short_code`, `0018b_receipt_dup_message` instead of what are now
local files `0036`, `0038`, `0037`), and no entry visibly matching local
`0022_receipts_bucket_limits.sql` by name.

Checked directly: the `receipts` bucket **does** have the 5MB/image-only
limit from `0022` live on the cloud database (`file_size_limit: 5242880`,
`allowed_mime_types` set correctly). So the actual change is applied — this
is pure history-bookkeeping drift from local files being renumbered
sequentially after they were already applied to cloud under their original
ad-hoc names. No action needed; just don't be surprised if `list_migrations`
and local filenames don't line up 1:1 by name.

## Net result

No new bugs. No new security issues. Performance advisors are all
scale-readiness notes, deliberately not acted on — this is a single-location
shop, not a problem worth solving before it exists. Migration drift is
cosmetic and already verified harmless.
