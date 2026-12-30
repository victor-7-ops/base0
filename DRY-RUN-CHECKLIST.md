# Dry run checklist — Task 10 (Phase 1), re-run for Task 11 (Phase 2)

Phase 1's run below was against local Docker only. This file replaces it with
a run against the **cloud** project (`bcshegvplnemjzcejwxt`), through real
signed-in staff sessions (`barista@base0.test`, `manager@base0.test`,
`owner@base0.test`) — not the SQL editor's service role, since Task 0 made
`advance_order_status` require a real `auth.uid()`. All test orders/payments
cleaned up after.

## Phase 1 cases, re-verified on cloud

- [x] 1. Cash order — insert `accepted` order, `payments` insert (cash,
      approved) as barista, `advance_order_status` accepted→paid→paid→preparing.
      Both steps returned row count 1. Final status `preparing`.
- [x] 2. GCash order, first receipt rejected (dup ref), second approved —
      `reference_already_used('GC-DRYRUN-CLOUD-001')` returned `true` against
      an existing approved payment; a fresh reference advanced the order to
      `preparing`.
- [x] 3. Duplicate GCash reference refused at the database — direct insert of
      a payment reusing `GC-DRYRUN-CLOUD-001` failed with
      `duplicate key value violates unique constraint "payments_reference_once"`.
- [x] 4. Void of an unpaid order — barista voided a `staff`-sourced unpaid
      order, no error.
- [x] 5. Void of a paid order — barista's attempt failed with
      `"voiding a paid order needs an owner as void_approved_by"`; owner's
      void succeeded.
- [x] 6. Manual order through the real `/admin/manual` UI — `BO-1228-004`,
      Spanish Latte, cash. `source='staff'`, `entered_by` set to the signed-in
      staff id, confirmed in the ledger message and the DB.
- [ ] 7. Day close with a variance — **not re-run against cloud.** Closing a
      real business day resets order-number counters and locks totals; not
      something to do to the live project as a test. Function unchanged since
      Phase 1's local run. Run this one by hand, on purpose, before relying
      on day close for a real day.
- [x] 8. Plain happy-path order — covered by #1 and #6.
- [x] 9. Accepted-then-declined, from a real `placed` order — Phase 2 made
      this reachable for real: placed a real web order via
      `public_place_order` (`BO-1228-005`), declined it as manager,
      `advance_order_status` returned 1.
- [x] 10. Loyalty counting — `loyalty_standing('09171234567')` callable and
      correct on cloud (`(0,10,f)` for a number with no stamps yet). The
      10th-stamp flip itself was proven in an earlier Phase 1 run.

## Phase 2 cases

- [x] a. Web order placed → accepted → paid → collected — full chain proven
      live in Task 7's testing (Telegram buttons), same `advance_order_status`
      path re-exercised here in cases 1–9.
- [x] b. Web order declined before payment — case 9 above.
- [x] c. Web order left to expire — proven in Task 10: a stale `accepted`
      order expired via the `pg_cron` job with nobody signed in, payment row
      inserted (₱0, voided).
- [x] d. GCash receipt rejected once, then accepted — real
      `public_submit_receipt` call, barista rejection
      (`receipt_unreadable`), second submission, barista approval, order
      advanced accepted→paid→preparing.
- [x] e. Telegram tap on a stale message — proven two ways: Task 7's webhook
      test (re-tapping Accept after acceptance was a no-op, card removed by
      Realtime before a second click could land), and here, re-declining an
      already-declined order returned row count 0, no error.
- [ ] f. Delivery order under the minimum — **not run.** Task 8 (delivery)
      was skipped this phase; zones, fees and minimum order are still open
      decisions. Nothing to test.
- [x] g. Popup location past `live_until` — proven in Task 9:
      `location_is_open` returned `false` for an `active` popup whose
      `live_until` had passed, `true` before it passed.

## Flagged, not guessed

- Day close (case 7) needs an intentional hand-run before the first real
  business day — not re-tested here on purpose.
- Delivery (case f) has no code to test; blocked on the open decisions in
  `BUILD-PHASE-2.md` (zones, fees, minimum, own rider vs. a service).
- `deduct_stock_for_order` is live with placeholder costs and only 6 of 34
  recipes (flagged in the Phase 2 audit, not re-flagged as new).

## Still outstanding before a public launch

- Domain — `BUILD-PHASE-2.md`'s open decisions list this as blocking; nothing
  is deployed yet, so there is no public URL for the Telegram webhook, the
  QR-code-shared menu link, or customers generally. Everything in this file
  was run against `localhost` talking to the cloud database.
- Telegram's webhook must be pointed at a public HTTPS URL
  (`setWebhook`) once deployed — it currently only works because this session
  posts synthetic updates straight to the local route.
- Real GCash account name/number + QR, real staff names — still placeholders,
  `/admin/settings`.
