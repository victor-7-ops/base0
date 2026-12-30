// Phase 4 Task 5: automated tests for the seven money-path groups, run
// against the LOCAL Supabase stack (`supabase start` + `supabase db reset`
// first). Each test cleans up its own rows; nothing here touches cloud.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createClient } = require('@supabase/supabase-js');
const { serviceClient, signInAs, ensureStaff, URL, ANON_KEY } = require('./helpers');

const admin = serviceClient();
let barista, owner, product, location;

test.before(async () => {
  const b = await ensureStaff(admin, { email: 'test-barista@base0.test', password: 'Test12345!', role: 'barista' });
  const o = await ensureStaff(admin, { email: 'test-owner@base0.test', password: 'Test12345!', role: 'owner' });
  barista = { ...b, client: await signInAs('test-barista@base0.test', 'Test12345!') };
  owner = { ...o, client: await signInAs('test-owner@base0.test', 'Test12345!') };

  const { data: p } = await admin.from('products').select('id, price_cents').eq('archived', false).limit(1).single();
  product = p;
  const { data: l } = await admin.from('locations').select('id').eq('kind', 'shop').limit(1).single();
  location = l;
});

// Every order in these tests goes through staff_create_order, the only
// insert path RLS allows (AUDIT-11) -- it re-looks-up price_cents from
// `products` itself; the jsonb item schema has no price field for a client
// to even attempt to supply.
function createOrder(client, { quantity = 1, mobile = null } = {}) {
  return client.rpc('staff_create_order', {
    p_location_id: location.id,
    p_source: 'staff',
    p_customer_mobile: mobile,
    p_items: [{ product_id: product.id, quantity }],
  });
}

async function cleanupOrder(orderId) {
  await admin.from('payments').delete().eq('order_id', orderId);
  await admin.from('loyalty_stamps').delete().eq('order_id', orderId);
  const { data: items } = await admin.from('order_items').select('id').eq('order_id', orderId);
  if (items?.length) await admin.from('order_item_addons').delete().in('order_item_id', items.map((r) => r.id));
  await admin.from('order_items').delete().eq('order_id', orderId);
  await admin.from('orders').delete().eq('id', orderId);
}

// 1. Pricing: price is computed server-side from the real product.
test('pricing: order_items price comes from products, server-side', async () => {
  const { data, error } = await createOrder(barista.client, { quantity: 2 });
  assert.equal(error, null, error?.message);
  const orderId = data[0].order_id;
  assert.equal(data[0].total_cents, product.price_cents * 2);
  const { data: items } = await admin.from('order_items').select('unit_price_cents, line_total_cents').eq('order_id', orderId);
  assert.equal(items[0].unit_price_cents, product.price_cents);
  assert.equal(items[0].line_total_cents, product.price_cents * 2);
  await cleanupOrder(orderId);
});

// 2. Payment uniqueness: a GCash reference can't be used twice, even across
// two different orders.
test('payment uniqueness: duplicate GCash reference rejected', async () => {
  const { data: o1 } = await createOrder(barista.client);
  const { data: o2 } = await createOrder(barista.client);
  const order1 = o1[0].order_id, order2 = o2[0].order_id;

  const ref = `TEST-REF-${Date.now()}`;
  const first = await barista.client.rpc('staff_record_payment', { p_order_id: order1, p_method: 'gcash_receipt', p_reference: ref });
  assert.equal(first.data[0].approved, true);

  const second = await barista.client.rpc('staff_record_payment', { p_order_id: order2, p_method: 'gcash_receipt', p_reference: ref });
  assert.equal(second.data[0].approved, false);
  assert.equal(second.data[0].rejected_reason, 'reference_already_used');

  await cleanupOrder(order1);
  await cleanupOrder(order2);
});

// 3 & 4. Void arithmetic + authority.
test('void: barista can void an unpaid order', async () => {
  const { data: o } = await createOrder(barista.client);
  const orderId = o[0].order_id;
  const { error } = await barista.client.rpc('staff_void_order', { p_order_id: orderId, p_reason: 'customer_left' });
  assert.equal(error, null, error?.message);
  const { data: order } = await admin.from('orders').select('status').eq('id', orderId).single();
  assert.equal(order.status, 'voided');
  await cleanupOrder(orderId);
});

test('void: barista cannot void a paid order (owner-only, DB-enforced)', async () => {
  const { data: o } = await createOrder(barista.client);
  const orderId = o[0].order_id;
  const pay = await barista.client.rpc('staff_record_payment', { p_order_id: orderId, p_method: 'cash', p_reference: null });
  assert.equal(pay.error, null, pay.error?.message);

  const { error } = await barista.client.rpc('staff_void_order', { p_order_id: orderId, p_reason: 'other' });
  assert.notEqual(error, null);
  assert.match(error.message, /owner approval/, 'Phase 6 S4: must get a clear message, not a raw constraint error'); // paid_void_needs_approval is still the backstop

  const { data: order } = await admin.from('orders').select('status').eq('id', orderId).single();
  assert.notEqual(order.status, 'voided'); // the void never landed

  await cleanupOrder(orderId);
});

test('void arithmetic: owner voiding a paid order inserts the exact negative payment', async () => {
  const { data: o } = await createOrder(owner.client, { quantity: 3 });
  const orderId = o[0].order_id;
  const pay = await owner.client.rpc('staff_record_payment', { p_order_id: orderId, p_method: 'cash', p_reference: null });
  assert.equal(pay.error, null, pay.error?.message);
  const { data: order } = await admin.from('orders').select('total_cents').eq('id', orderId).single();

  const { error } = await owner.client.rpc('staff_void_order', { p_order_id: orderId, p_reason: 'other' });
  assert.equal(error, null, error?.message);

  const { data: voidPayment } = await admin.from('payments')
    .select('amount_cents').eq('order_id', orderId).eq('state', 'voided').single();
  assert.equal(voidPayment.amount_cents, -order.total_cents);

  await cleanupOrder(orderId);
});

// 4b. Phase 6 M1: voiding a redeemed free order must refund 0, not
// -total_cents -- amount_cents=0 was collected, not the order's full price.
test('void arithmetic: voiding a redeemed free order refunds 0, not total_cents', async () => {
  const mobile = `09${Date.now()}`.slice(0, 11);
  const { data: o } = await createOrder(owner.client, { mobile });
  const orderId = o[0].order_id;

  const { error: redeemErr } = await owner.client.rpc('staff_redeem_loyalty', { p_order_id: orderId, p_mobile: mobile });
  // loyalty_standing requires a real stamp history to be free_due; skip
  // assertion on redeemErr itself and instead force the state directly if
  // this mobile has no stamps yet (keeps the test independent of the
  // accrual test's N value).
  if (redeemErr) {
    await admin.from('loyalty_redemptions').insert({ mobile, order_id: orderId, stamps_used: 1 });
    await admin.from('payments').insert({ order_id: orderId, method: 'cash', state: 'approved', amount_cents: 0 });
    await admin.from('orders').update({ is_loyalty_free: true, status: 'preparing', paid_at: new Date().toISOString() }).eq('id', orderId);
  }

  const { error } = await owner.client.rpc('staff_void_order', { p_order_id: orderId, p_reason: 'other' });
  assert.equal(error, null, error?.message);

  const { data: voidPayment } = await admin.from('payments')
    .select('amount_cents').eq('order_id', orderId).eq('state', 'voided').single();
  assert.equal(voidPayment.amount_cents, 0, 'void of a free order must refund 0, not -total_cents');

  await admin.from('loyalty_redemptions').delete().eq('order_id', orderId);
  await cleanupOrder(orderId);
});

// 5. Day-close arithmetic: day_total_cents = cash + gcash - voided, exactly.
test('day-close arithmetic matches hand-computed totals', async () => {
  const { data: o1 } = await createOrder(barista.client);
  const { data: o2 } = await createOrder(barista.client);
  const order1 = o1[0].order_id, order2 = o2[0].order_id;
  const pay1 = await barista.client.rpc('staff_record_payment', { p_order_id: order1, p_method: 'cash', p_reference: null });
  const pay2 = await barista.client.rpc('staff_record_payment', { p_order_id: order2, p_method: 'cash', p_reference: null });
  assert.equal(pay1.error, null, pay1.error?.message);
  assert.equal(pay2.error, null, pay2.error?.message);
  const { data: order } = await admin.from('orders').select('total_cents').eq('id', order1).single();
  const expectedCash = order.total_cents * 2;

  const businessDate = new Date().toISOString().slice(0, 10);
  await admin.from('day_closes').delete().eq('location_id', location.id).eq('business_date', businessDate);

  const { error } = await barista.client.rpc('staff_close_day', {
    p_location_id: location.id, p_cash_counted_cents: expectedCash, p_gcash_received_cents: 0, p_note: 'test',
  });
  assert.equal(error, null, error?.message);

  const { data: close } = await admin.from('day_closes')
    .select('cash_recorded_cents, gcash_recorded_cents, voided_cents, day_total_cents')
    .eq('location_id', location.id).eq('business_date', businessDate).single();
  assert.equal(close.day_total_cents, close.cash_recorded_cents + close.gcash_recorded_cents - close.voided_cents);
  assert.ok(close.cash_recorded_cents >= expectedCash);

  await admin.from('day_closes').delete().eq('location_id', location.id).eq('business_date', businessDate);
  await cleanupOrder(order1);
  await cleanupOrder(order2);
});

// 6. Loyalty accrual: the Nth paid order for a mobile number is free_due,
// matching store_settings.loyalty_orders_needed exactly.
test('loyalty accrual: free_due fires on exactly the Nth order', async () => {
  const { data: settings } = await admin.from('store_settings').select('loyalty_orders_needed').single();
  const needed = settings.loyalty_orders_needed;
  const mobile = `09${Date.now()}`.slice(0, 11);
  const orderIds = [];

  for (let i = 0; i < needed; i++) {
    const { data: o } = await createOrder(barista.client, { mobile });
    const orderId = o[0].order_id;
    orderIds.push(orderId);
    const pay = await barista.client.rpc('staff_record_payment', { p_order_id: orderId, p_method: 'cash', p_reference: null });
    assert.equal(pay.error, null, pay.error?.message);

    const { data: standing } = await barista.client.rpc('loyalty_standing', { p_mobile: mobile }).single();
    if (i < needed - 1) assert.equal(standing.free_due, false, `free_due true too early at order ${i + 1}`);
    else assert.equal(standing.free_due, true, `free_due should be true at order ${needed}`);
  }

  await admin.from('loyalty_stamps').delete().eq('mobile', mobile);
  for (const id of orderIds) await cleanupOrder(id);
});

// 6b. Phase 6 L1/L2/L4: loyalty_standing is floor(stamps/N) > redemptions,
// not stamps % N -- and voiding a redeemed order returns the entitlement.
test('loyalty redemption: floor/redemptions math, double-redeem blocked, void returns entitlement', async () => {
  const { data: settings } = await admin.from('store_settings').select('loyalty_orders_needed').single();
  const N = settings.loyalty_orders_needed;
  const mobile = `09${Date.now()}`.slice(0, 11);

  async function addStamps(count) {
    const ids = [];
    for (let i = 0; i < count; i++) {
      const { data: o } = await createOrder(barista.client, { mobile });
      ids.push(o[0].order_id);
      const pay = await barista.client.rpc('staff_record_payment', { p_order_id: o[0].order_id, p_method: 'cash', p_reference: null });
      assert.equal(pay.error, null, pay.error?.message);
    }
    return ids;
  }

  // N stamps, 0 redemptions -> due.
  const firstBatch = await addStamps(N);
  let standing = (await barista.client.rpc('loyalty_standing', { p_mobile: mobile }).single()).data;
  assert.equal(standing.free_due, true, `${N} stamps, 0 redemptions should be due`);

  // Redeem -> not due (this is the bug: old code stayed due forever).
  const { data: freeOrder } = await createOrder(owner.client, { mobile });
  const freeOrderId = freeOrder[0].order_id;
  const { error: redeemErr } = await owner.client.rpc('staff_redeem_loyalty', { p_order_id: freeOrderId, p_mobile: mobile });
  assert.equal(redeemErr, null, redeemErr?.message);
  standing = (await barista.client.rpc('loyalty_standing', { p_mobile: mobile }).single()).data;
  assert.equal(standing.free_due, false, 'should not be due immediately after redeeming');

  // Second redemption attempt right after -> raises.
  const { data: secondFree } = await createOrder(owner.client, { mobile });
  const { error: secondRedeemErr } = await owner.client.rpc('staff_redeem_loyalty', { p_order_id: secondFree[0].order_id, p_mobile: mobile });
  assert.notEqual(secondRedeemErr, null, 'a second redemption with no new stamps must raise');
  await cleanupOrder(secondFree[0].order_id);

  // Add stamps up to 2N total -> 1 redemption so far, floor(2N/N)=2 > 1 -> due.
  const secondBatch = await addStamps(N);
  standing = (await barista.client.rpc('loyalty_standing', { p_mobile: mobile }).single()).data;
  assert.equal(standing.free_due, true, `2*${N} stamps, 1 redemption should be due (floor(2N/N)=2 > 1)`);

  // Void the redeemed free order -> entitlement returns (redemption row gone).
  const { error: voidErr } = await owner.client.rpc('staff_void_order', { p_order_id: freeOrderId, p_reason: 'other' });
  assert.equal(voidErr, null, voidErr?.message);
  const { data: redemptionsAfterVoid } = await admin.from('loyalty_redemptions').select('id').eq('order_id', freeOrderId);
  assert.equal(redemptionsAfterVoid.length, 0, 'voiding a redeemed order must delete its redemption row');

  await admin.from('loyalty_stamps').delete().eq('mobile', mobile);
  await admin.from('loyalty_redemptions').delete().eq('mobile', mobile);
  for (const id of [...firstBatch, ...secondBatch]) await cleanupOrder(id);
  await cleanupOrder(freeOrderId);
});

// 6c. Phase 6 L3: a redeemed free drink earns no stamp.
test('loyalty: a redeemed free drink earns no stamp', async () => {
  const { data: settings } = await admin.from('store_settings').select('loyalty_orders_needed').single();
  const N = settings.loyalty_orders_needed;
  const mobile = `09${Date.now()}`.slice(0, 11);
  const ids = [];

  for (let i = 0; i < N; i++) {
    const { data: o } = await createOrder(barista.client, { mobile });
    ids.push(o[0].order_id);
    const pay = await barista.client.rpc('staff_record_payment', { p_order_id: o[0].order_id, p_method: 'cash', p_reference: null });
    assert.equal(pay.error, null, pay.error?.message);
  }

  const { data: freeOrder } = await createOrder(owner.client, { mobile });
  ids.push(freeOrder[0].order_id);
  const { error: redeemErr } = await owner.client.rpc('staff_redeem_loyalty', { p_order_id: freeOrder[0].order_id, p_mobile: mobile });
  assert.equal(redeemErr, null, redeemErr?.message);

  const { data: stamps } = await admin.from('loyalty_stamps').select('id').eq('mobile', mobile);
  assert.equal(stamps.length, N, 'the free order itself must not add a stamp');

  await admin.from('loyalty_stamps').delete().eq('mobile', mobile);
  await admin.from('loyalty_redemptions').delete().eq('mobile', mobile);
  for (const id of ids) await cleanupOrder(id);
});

// S1: a tracked add-on (Extra Espresso Shot) deducts its ingredient, an
// untracked one (Oatmilk Upgrade -- no matching stock_items row yet)
// deducts nothing and does not error, and voiding returns the tracked one.
test('stock: tracked add-on deducts and returns; untracked add-on is a silent no-op', async () => {
  const { data: shotAddon } = await admin.from('addons').select('id').eq('name', 'Extra Espresso Shot').single();
  const { data: oatAddon } = await admin.from('addons').select('id').eq('name', 'Oatmilk Upgrade').single();
  const { data: beans } = await admin.from('stock_items').select('id, on_hand').eq('name', 'Arabica beans · house blend').single();

  const { data: o } = await owner.client.rpc('staff_create_order', {
    p_location_id: location.id, p_source: 'staff', p_customer_mobile: null,
    p_items: [{ product_id: product.id, quantity: 1, addons: [{ addon_id: shotAddon.id }, { addon_id: oatAddon.id }] }],
  });
  const orderId = o[0].order_id;

  const pay = await owner.client.rpc('staff_record_payment', { p_order_id: orderId, p_method: 'cash', p_reference: null });
  assert.equal(pay.error, null, pay.error?.message);

  const { data: afterPay } = await admin.from('stock_items').select('on_hand').eq('id', beans.id).single();
  assert.equal(afterPay.on_hand, beans.on_hand - 18, 'extra shot must deduct 18g of beans');

  const { error: voidErr } = await owner.client.rpc('staff_void_order', { p_order_id: orderId, p_reason: 'other' });
  assert.equal(voidErr, null, voidErr?.message);

  const { data: afterVoid } = await admin.from('stock_items').select('on_hand').eq('id', beans.id).single();
  assert.equal(afterVoid.on_hand, beans.on_hand, 'voiding must return the 18g of beans');

  await cleanupOrder(orderId);
});

// S2, decided: sale always goes through even if it takes stock negative;
// the inventory screen flags it (statusOf() treats on_hand<=0 as "Out").
// This test just confirms the DB side never blocks the sale.
test('stock: a sale is never blocked by insufficient stock, even one unit short', async () => {
  const { data: shotAddon } = await admin.from('addons').select('id').eq('name', 'Extra Espresso Shot').single();
  const { data: beans } = await admin.from('stock_items').select('id, on_hand').eq('name', 'Arabica beans · house blend').single();

  // Leave exactly one unit short of what the shot needs (18g).
  await admin.from('stock_items').update({ on_hand: 17 }).eq('id', beans.id);

  const { data: o } = await owner.client.rpc('staff_create_order', {
    p_location_id: location.id, p_source: 'staff', p_customer_mobile: null,
    p_items: [{ product_id: product.id, quantity: 1, addons: [{ addon_id: shotAddon.id }] }],
  });
  const orderId = o[0].order_id;
  const pay = await owner.client.rpc('staff_record_payment', { p_order_id: orderId, p_method: 'cash', p_reference: null });
  assert.equal(pay.error, null, 'the sale itself must never fail on insufficient stock');

  const { data: afterPay } = await admin.from('stock_items').select('on_hand').eq('id', beans.id).single();
  assert.equal(afterPay.on_hand, -1, 'on_hand is allowed to go negative');

  await cleanupOrder(orderId);
  await admin.from('stock_items').update({ on_hand: beans.on_hand }).eq('id', beans.id);
});

// Coverage pass: GCash receipt flow (public_submit_receipt,
// staff_approve_receipt, staff_reject_receipt) -- the three untested
// functions directly on the GCash payment path.
test('receipt flow: submit then approve moves the order to preparing', async () => {
  const { data: o } = await createOrder(barista.client);
  const orderId = o[0].order_id;
  const pub = createClient(URL, ANON_KEY, { auth: { persistSession: false } });

  const ref = `TEST-RCPT-${Date.now()}`;
  const submit = await pub.rpc('public_submit_receipt', { p_order_id: orderId, p_reference: ref, p_receipt_url: 'receipts/test.jpg' });
  assert.equal(submit.error, null, submit.error?.message);

  // A second submission while one is pending must be refused.
  const dupSubmit = await pub.rpc('public_submit_receipt', { p_order_id: orderId, p_reference: `${ref}-2`, p_receipt_url: 'receipts/test2.jpg' });
  assert.notEqual(dupSubmit.error, null, 'a second receipt while one is pending must be refused');

  const { data: payment } = await admin.from('payments').select('id').eq('order_id', orderId).eq('state', 'pending').single();

  const approve = await barista.client.rpc('staff_approve_receipt', { p_payment_id: payment.id }).single();
  assert.equal(approve.error, null, approve.error?.message);
  assert.equal(approve.data.order_moved, true);
  assert.equal(approve.data.already_paid, false);

  const { data: order } = await admin.from('orders').select('status').eq('id', orderId).single();
  assert.equal(order.status, 'preparing');

  await cleanupOrder(orderId);
});

test('receipt flow: rejecting a receipt leaves the order unpaid and the payment rejected', async () => {
  const { data: o } = await createOrder(barista.client);
  const orderId = o[0].order_id;
  const pub = createClient(URL, ANON_KEY, { auth: { persistSession: false } });

  const submit = await pub.rpc('public_submit_receipt', { p_order_id: orderId, p_reference: `TEST-RCPT-REJ-${Date.now()}`, p_receipt_url: 'receipts/test.jpg' });
  assert.equal(submit.error, null, submit.error?.message);
  const { data: payment } = await admin.from('payments').select('id').eq('order_id', orderId).eq('state', 'pending').single();

  const { error } = await barista.client.rpc('staff_reject_receipt', { p_payment_id: payment.id, p_reason: 'amount_mismatch', p_note: 'test' });
  assert.equal(error, null, error?.message);

  const { data: rejected } = await admin.from('payments').select('state, rejected_reason').eq('id', payment.id).single();
  assert.equal(rejected.state, 'rejected');
  assert.equal(rejected.rejected_reason, 'amount_mismatch');

  const { data: order } = await admin.from('orders').select('status').eq('id', orderId).single();
  assert.equal(order.status, 'accepted', 'a rejected receipt must not move the order');

  await cleanupOrder(orderId);
});

// Coverage pass: inventory flow (staff_receive_stock, staff_count_stock,
// staff_log_waste) -- the three untested functions that write on_hand.
test('inventory: receive adds stock, count corrects to the counted value, waste subtracts', async () => {
  const { data: beans } = await admin.from('stock_items').select('id, on_hand').eq('name', 'Arabica beans · house blend').single();
  const start = beans.on_hand;

  const receive = await barista.client.rpc('staff_receive_stock', {
    p_stock_item_id: beans.id, p_quantity: 500, p_total_paid_cents: 10000, p_supplier: 'Test Supplier', p_reference: 'TEST-PO-1',
  });
  assert.equal(receive.error, null, receive.error?.message);
  let { data: afterReceive } = await admin.from('stock_items').select('on_hand').eq('id', beans.id).single();
  assert.equal(afterReceive.on_hand, start + 500);

  const count = await barista.client.rpc('staff_count_stock', { p_stock_item_id: beans.id, p_counted_qty: start + 100 });
  assert.equal(count.error, null, count.error?.message);
  let { data: afterCount } = await admin.from('stock_items').select('on_hand').eq('id', beans.id).single();
  assert.equal(afterCount.on_hand, start + 100, 'count must correct on_hand to exactly the counted value');

  const waste = await barista.client.rpc('staff_log_waste', { p_stock_item_id: beans.id, p_quantity: 30, p_reason: 'spilled' });
  assert.equal(waste.error, null, waste.error?.message);
  let { data: afterWaste } = await admin.from('stock_items').select('on_hand').eq('id', beans.id).single();
  assert.equal(afterWaste.on_hand, start + 70);

  // Restore so this test is independent of run order.
  await admin.from('stock_items').update({ on_hand: start }).eq('id', beans.id);
});

// Coverage pass: web order status + Telegram plumbing (public_get_order,
// public_available_slots, public_consume_notify_token,
// public_set_telegram_message_id, public_mark_telegram_notify_failed).
test('web order plumbing: get_order, available_slots, notify token, telegram message id', async () => {
  const dow = new Date().getDay();
  await admin.from('opening_hours').upsert(
    { location_id: location.id, day_of_week: dow, online_open: '00:00', online_close: '23:59' },
    { onConflict: 'location_id,day_of_week' },
  );
  const slot = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const pub = createClient(URL, ANON_KEY, { auth: { persistSession: false } });

  const slots = await pub.rpc('public_available_slots', { p_location_id: location.id });
  assert.equal(slots.error, null, slots.error?.message);
  assert.ok(Array.isArray(slots.data) && slots.data.length > 0, 'must return at least one open slot');
  assert.ok(slots.data[0].capacity > 0);

  const placed = await pub.rpc('public_place_order', {
    p_location_id: location.id, p_customer_name: 'Test Plumbing', p_customer_mobile: null,
    p_pickup_slot: slot, p_items: [{ product_id: product.id, quantity: 1 }],
  });
  assert.equal(placed.error, null, placed.error?.message);
  const orderId = placed.data[0].order_id;

  const got = await pub.rpc('public_get_order', { p_order_id: orderId }).single();
  assert.equal(got.error, null, got.error?.message);
  assert.equal(got.data.customer_name, 'Test Plumbing');
  assert.equal(got.data.items.length, 1);

  const { data: token } = await admin.from('orders').select('notify_token').eq('id', orderId).single();
  const consumed = await pub.rpc('public_consume_notify_token', { p_order_id: orderId, p_token: token.notify_token });
  assert.equal(consumed.error, null, consumed.error?.message);
  const reused = await pub.rpc('public_consume_notify_token', { p_order_id: orderId, p_token: token.notify_token });
  assert.equal(reused.error, null);
  assert.equal(reused.data, null, 'a notify token must be usable only once');

  const setMsg = await admin.rpc('public_set_telegram_message_id', { p_order_id: orderId, p_message_id: 12345 });
  assert.equal(setMsg.error, null, setMsg.error?.message);
  const markFailed = await admin.rpc('public_mark_telegram_notify_failed', { p_order_id: orderId });
  assert.equal(markFailed.error, null, markFailed.error?.message);
  const { data: afterTelegram } = await admin.from('orders').select('telegram_message_id, telegram_notify_failed_at').eq('id', orderId).single();
  assert.equal(afterTelegram.telegram_message_id, 12345);
  assert.notEqual(afterTelegram.telegram_notify_failed_at, null);

  await cleanupOrder(orderId);
});

// Coverage pass: expire_unpaid_orders' money side (the voided-zero payment
// row it writes alongside the status flip).
test('expire: an order left unpaid past the pay window gets a 0 void payment', async () => {
  const { data: o } = await createOrder(barista.client);
  const orderId = o[0].order_id;
  const { data: settings } = await admin.from('store_settings').select('pay_window_minutes').single();
  const minutesAgo = (settings.pay_window_minutes || 30) + 5;
  await admin.from('orders').update({ accepted_at: new Date(Date.now() - minutesAgo * 60000).toISOString() }).eq('id', orderId);

  const { error } = await barista.client.rpc('expire_unpaid_orders');
  assert.equal(error, null, error?.message);

  const { data: order } = await admin.from('orders').select('status').eq('id', orderId).single();
  assert.equal(order.status, 'expired');
  const { data: payment } = await admin.from('payments').select('state, amount_cents').eq('order_id', orderId).single();
  assert.equal(payment.state, 'voided');
  assert.equal(payment.amount_cents, 0);

  await cleanupOrder(orderId);
});

// Coverage pass: reset_daily_availability / trg_reset_availability_on_close
// -- a sold-out drink must come back automatically at day close.
test('day close: a sold-out drink is marked available again', async () => {
  await admin.from('location_products').update({ available: false, sold_out_at: new Date().toISOString() })
    .eq('location_id', location.id).eq('product_id', product.id);

  const today = new Date().toISOString().slice(0, 10);
  await admin.from('day_closes').delete().eq('location_id', location.id).eq('business_date', today);

  const { error } = await owner.client.rpc('staff_close_day', {
    p_location_id: location.id, p_cash_counted_cents: 0, p_gcash_received_cents: 0, p_note: 'coverage test',
  });
  assert.equal(error, null, error?.message);

  const { data: after } = await admin.from('location_products').select('available, sold_out_at')
    .eq('location_id', location.id).eq('product_id', product.id).single();
  assert.equal(after.available, true);
  assert.equal(after.sold_out_at, null);
});

// Coverage pass: the two stakeholder read-only reports. A smoke test --
// the numbers they aggregate are already proven correct by the day-close
// arithmetic test; this only confirms the reports run and return shaped data.
test('stakeholder reports: sales summary and day closes return shaped data', async () => {
  const summary = await barista.client.rpc('stakeholder_sales_summary').single();
  assert.equal(summary.error, null, summary.error?.message);
  assert.ok(typeof summary.data.today_revenue_cents === 'number');

  const closes = await barista.client.rpc('stakeholder_day_closes');
  assert.equal(closes.error, null, closes.error?.message);
  assert.ok(Array.isArray(closes.data));
});

// 7. Capacity: a pickup slot can't take more drinks than drinks_per_slot.
test('capacity: a full pickup slot refuses a new order for it', async () => {
  const dow = new Date().getDay();
  await admin.from('opening_hours').upsert(
    { location_id: location.id, day_of_week: dow, online_open: '00:00', online_close: '23:59' },
    { onConflict: 'location_id,day_of_week' },
  );
  const { data: band } = await admin.from('capacity_bands').insert({
    location_id: location.id, from_time: '00:00', to_time: '23:59', drinks_per_slot: 1,
  }).select('id').single();

  const slot = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const pub = createClient(URL, ANON_KEY, { auth: { persistSession: false } });

  const first = await pub.rpc('public_place_order', {
    p_location_id: location.id, p_customer_name: 'Test Customer', p_customer_mobile: null,
    p_pickup_slot: slot, p_items: [{ product_id: product.id, quantity: 1 }],
  });
  assert.equal(first.error, null, first.error?.message);
  const order1 = first.data[0].order_id;

  const second = await pub.rpc('public_place_order', {
    p_location_id: location.id, p_customer_name: 'Test Customer 2', p_customer_mobile: null,
    p_pickup_slot: slot, p_items: [{ product_id: product.id, quantity: 1 }],
  });
  assert.notEqual(second.error, null);
  assert.match(second.error.message, /fully booked/);

  await cleanupOrder(order1);
  await admin.from('capacity_bands').delete().eq('id', band.id);
  await admin.from('opening_hours').delete().eq('location_id', location.id).eq('day_of_week', dow);
});
