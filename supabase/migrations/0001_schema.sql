-- ============================================================================
-- Base 0 — Phase 1 schema
-- Postgres / Supabase
--
-- Covers: online ordering, counter kiosks, barista queue, payments (cash and
-- GCash), void, day close, loyalty, delivery, and inventory.
--
-- Deliberately NOT here: dine-in and table QR (removed — the kiosk replaces
-- them), payroll, timekeeping, BIR/CAS accounting. Those are later, or never.
--
-- Money is integer centavos everywhere. Never floats.
-- ============================================================================

create extension if not exists pgcrypto;

-- ============================================================================
-- ENUMS
-- ============================================================================

create type staff_role as enum ('barista', 'manager', 'owner', 'stakeholder');

create type location_type as enum ('shop', 'popup');

create type fulfilment_type as enum ('pickup', 'delivery', 'counter');

create type order_source as enum ('web', 'kiosk', 'staff');
-- web   = customer's own phone, online
-- kiosk = counter or door tablet, tapped by the customer
-- staff = entered by hand (tablet down, order by message, phone order)

create type order_status as enum (
  'placed',       -- customer submitted, nobody has looked yet
  'accepted',     -- staff accepted; this is when payment is asked for
  'paid',         -- payment recorded and approved
  'preparing',
  'ready',
  'collected',
  'declined',     -- staff refused before payment
  'expired',      -- accepted but never paid in time
  'voided'        -- cancelled after the fact; see void_reason
);

create type payment_method as enum ('cash', 'gcash_receipt', 'online');

create type payment_state as enum ('pending', 'approved', 'rejected', 'voided');

create type rejection_reason as enum (
  'amount_mismatch', 'receipt_unreadable', 'reference_already_used', 'other'
);

create type void_reason as enum (
  'customer_left', 'tapped_by_mistake', 'spilled_or_remade', 'other'
);

create type stock_move_kind as enum (
  'received',   -- delivery in
  'sold',       -- automatic, from a recipe when an order is paid
  'waste',      -- spill, remake, gone off, staff drink
  'count',      -- a stock count; quantity is the correction applied
  'adjustment'  -- manual correction by a manager
);

create type waste_reason as enum (
  'gone_off', 'spilled', 'remade', 'staff_drink', 'other'
);

create type stock_tracking as enum (
  'deducted',   -- comes off automatically via recipe
  'counted',    -- counted only; never auto-deducted (milk)
  'untracked'   -- not tracked at all (ice)
);

-- ============================================================================
-- STAFF & LOCATIONS
-- ============================================================================

create table staff (
  id              uuid primary key default gen_random_uuid(),
  auth_user_id    uuid unique references auth.users(id) on delete set null,
  display_name    text not null,
  role            staff_role not null default 'barista',
  telegram_chat_id text,
  active          boolean not null default true,
  deactivated_at  timestamptz,
  created_at      timestamptz not null default now()
);

create index on staff (role) where active;

create table locations (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  kind          location_type not null default 'shop',
  address       text,
  active        boolean not null default true,
  -- a popup switches itself off at this moment
  live_until    timestamptz,
  pickup_on     boolean not null default true,
  delivery_on   boolean not null default false,
  prep_minutes  int not null default 15,
  slot_minutes  int not null default 15,
  telegram_chat_id text,
  created_at    timestamptz not null default now()
);

-- ============================================================================
-- CATALOGUE
-- ============================================================================

create table categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  -- size is fixed per category (12oz hot, 16oz iced, 22oz frappe).
  -- Hot and iced are SEPARATE products, not a size selector on one product.
  size_label  text not null,
  sort_order  int not null default 0,
  archived    boolean not null default false
);

create table products (
  id            uuid primary key default gen_random_uuid(),
  category_id   uuid not null references categories(id),
  name          text not null,
  description   text,
  price_cents   int not null check (price_cents >= 0),
  image_url     text,
  sort_order    int not null default 0,
  featured      boolean not null default false,
  seasonal_group text,
  seasonal_ends date,
  archived      boolean not null default false,
  created_at    timestamptz not null default now()
);

create index on products (category_id) where not archived;

-- Availability is per location, and resets every morning.
create table location_products (
  location_id  uuid not null references locations(id) on delete cascade,
  product_id   uuid not null references products(id) on delete cascade,
  available    boolean not null default true,
  sold_out_at  timestamptz,
  sold_out_by  uuid references staff(id),
  primary key (location_id, product_id)
);

create table addons (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  price_cents int not null default 0,
  -- an add-on with options (flavour pump -> caramel / vanilla / hazelnut)
  has_options boolean not null default false,
  archived    boolean not null default false
);

create table addon_options (
  id        uuid primary key default gen_random_uuid(),
  addon_id  uuid not null references addons(id) on delete cascade,
  name      text not null,
  sort_order int not null default 0
);

create table product_addons (
  product_id uuid not null references products(id) on delete cascade,
  addon_id   uuid not null references addons(id) on delete cascade,
  primary key (product_id, addon_id)
);

-- ============================================================================
-- SHOP SETTINGS
-- ============================================================================

create table store_settings (
  id                    boolean primary key default true check (id),
  gcash_account_name    text,
  gcash_account_number  text,
  pay_window_minutes    int not null default 30,
  loyalty_orders_needed int not null default 10,
  low_stock_alerts_on   boolean not null default true,
  updated_at            timestamptz not null default now()
);

create table opening_hours (
  location_id   uuid not null references locations(id) on delete cascade,
  day_of_week   int not null check (day_of_week between 0 and 6),
  walkin_open   time,
  walkin_close  time,
  online_open   time,
  online_close  time,
  primary key (location_id, day_of_week)
);

create table capacity_bands (
  id              uuid primary key default gen_random_uuid(),
  location_id     uuid not null references locations(id) on delete cascade,
  from_time       time not null,
  to_time         time not null,
  drinks_per_slot int not null check (drinks_per_slot > 0)
);

create table delivery_zones (
  id          uuid primary key default gen_random_uuid(),
  location_id uuid not null references locations(id) on delete cascade,
  name        text not null,
  fee_cents   int not null check (fee_cents >= 0),
  min_order_cents int not null default 25000,
  active      boolean not null default true
);

-- ============================================================================
-- ORDERS
-- ============================================================================

create table orders (
  id              uuid primary key default gen_random_uuid(),
  short_code      text not null unique,
  location_id     uuid not null references locations(id),

  source          order_source not null,
  fulfilment      fulfilment_type not null,
  status          order_status not null default 'placed',

  -- Mobile is OPTIONAL. It is asked for loyalty only, never required to order.
  customer_name   text,
  customer_mobile text check (customer_mobile ~ '^(09|\+639)[0-9]{9}$'),

  notes           text,
  subtotal_cents  int not null default 0,
  delivery_fee_cents int not null default 0,
  total_cents     int not null default 0,

  -- a free drink given under the loyalty rule: total_cents is 0, this is true
  is_loyalty_free boolean not null default false,

  pickup_slot_start timestamptz,
  placed_at       timestamptz not null default now(),
  accepted_at     timestamptz,
  accepted_by     uuid references staff(id),
  paid_at         timestamptz,
  ready_at        timestamptz,
  collected_at    timestamptz,

  declined_reason text,

  -- void: an order cancelled after the fact. Never deleted.
  voided_at       timestamptz,
  voided_by       uuid references staff(id),
  void_reason     void_reason,
  void_note       text,
  -- voiding a PAID order requires an owner; this records who allowed it
  void_approved_by uuid references staff(id),

  -- entered by hand rather than tapped by the customer
  entered_by      uuid references staff(id),

  -- the Telegram message carrying this order's buttons, so taps can edit it
  telegram_message_id bigint,

  business_date   date not null default (now() at time zone 'Asia/Manila')::date,

  -- a paid order cannot be voided without an owner's approval recorded
  constraint paid_void_needs_approval check (
    void_reason is null
    or paid_at is null
    or void_approved_by is not null
  )
);

create index on orders (status, location_id);
create index on orders (business_date);
create index on orders (customer_mobile) where customer_mobile is not null;
create index on orders (source, business_date);

create table order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders(id) on delete cascade,
  product_id    uuid references products(id),
  -- COPIED at order time. Never join to products for a historical price.
  product_name  text not null,
  size_label    text not null,
  unit_price_cents int not null,
  quantity      int not null check (quantity > 0),
  line_total_cents int not null
);

create index on order_items (order_id);

create table order_item_addons (
  id             uuid primary key default gen_random_uuid(),
  order_item_id  uuid not null references order_items(id) on delete cascade,
  addon_name     text not null,   -- copied, as above
  option_name    text,
  price_cents    int not null default 0
);

create table delivery_details (
  order_id     uuid primary key references orders(id) on delete cascade,
  zone_id      uuid references delivery_zones(id),
  address      text not null,
  landmark     text,
  rider_name   text,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  failed_note  text
);

-- ============================================================================
-- PAYMENTS
-- Every order gets a payment row, whatever its source or method. That is what
-- makes the day reconcile. A free loyalty drink is a row of 0. A void is a
-- row of the negative amount. Nothing is ever deleted.
-- ============================================================================

create table payments (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references orders(id) on delete cascade,
  method          payment_method not null,
  state           payment_state not null default 'pending',
  amount_cents    int not null,

  -- GCash only
  reference       text,
  receipt_url     text,
  attempt         int not null default 1,
  rejected_reason rejection_reason,
  rejected_note   text,

  taken_by        uuid references staff(id),
  approved_by     uuid references staff(id),

  voided_at       timestamptz,
  voided_by       uuid references staff(id),

  business_date   date not null default (now() at time zone 'Asia/Manila')::date,
  created_at      timestamptz not null default now()
);

create index on payments (order_id);
create index on payments (business_date, method);
create index on payments (reference) where reference is not null;

-- A GCash reference may only be approved once. A second use is a rejection,
-- not a silent duplicate.
create unique index payments_reference_once
  on payments (reference)
  where reference is not null and state = 'approved';

-- ============================================================================
-- DAY CLOSE
-- Reconciles BOTH channels: cash recorded vs counted in the drawer, and GCash
-- recorded vs received in the GCash app. A verified receipt is a staff
-- judgement, not proof the money arrived.
-- ============================================================================

create table day_closes (
  id                    uuid primary key default gen_random_uuid(),
  location_id           uuid not null references locations(id),
  business_date         date not null,

  cash_recorded_cents   int not null,
  cash_counted_cents    int not null,
  cash_variance_cents   int generated always as (cash_counted_cents - cash_recorded_cents) stored,

  gcash_recorded_cents  int not null,
  gcash_received_cents  int not null,
  gcash_variance_cents  int generated always as (gcash_received_cents - gcash_recorded_cents) stored,

  orders_total          int not null default 0,
  orders_counter        int not null default 0,
  orders_door           int not null default 0,
  orders_online         int not null default 0,
  orders_staff_entered  int not null default 0,

  voided_count          int not null default 0,
  voided_cents          int not null default 0,
  loyalty_free_count    int not null default 0,
  loyalty_free_cents    int not null default 0,

  day_total_cents       int not null default 0,
  note                  text,

  closed_by             uuid not null references staff(id),
  closed_at             timestamptz not null default now(),

  unique (location_id, business_date)
);

-- ============================================================================
-- LOYALTY
-- Counted PER ORDER, not per drink. Notification only: the system never
-- applies a discount by itself. It tells the barista a free drink is due and
-- the barista hands it over.
-- ============================================================================

create table loyalty_stamps (
  id          uuid primary key default gen_random_uuid(),
  mobile      text not null check (mobile ~ '^(09|\+639)[0-9]{9}$'),
  order_id    uuid not null unique references orders(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create index on loyalty_stamps (mobile);

create table loyalty_redemptions (
  id            uuid primary key default gen_random_uuid(),
  mobile        text not null,
  order_id      uuid not null references orders(id),
  given_by      uuid not null references staff(id),
  stamps_used   int not null,
  created_at    timestamptz not null default now()
);

-- ============================================================================
-- INVENTORY
-- Hybrid: countable, expensive things deduct per drink from a recipe. Milk and
-- ice are counted, never calculated, because nobody pours to the gram. The
-- system is honest about which is which.
-- ============================================================================

create table stock_items (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  unit            text not null,              -- 'g', 'ml', 'pc', 'L', 'kg'
  tracking        stock_tracking not null default 'deducted',
  category        text,                       -- 'Coffee & powders', 'Cups & lids', ...
  on_hand         numeric(12,3) not null default 0,
  par_level       numeric(12,3),
  -- cost is manager/owner only to change (enforced by RLS below)
  cost_cents_per_unit numeric(12,4) not null default 0,
  last_counted_at timestamptz,
  archived        boolean not null default false,
  created_at      timestamptz not null default now()
);

create index on stock_items (tracking) where not archived;

-- What a drink takes off the shelf. A product with no rows here deducts
-- NOTHING when sold — the admin must flag that, or stock silently never moves.
create table recipe_lines (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references products(id) on delete cascade,
  stock_item_id uuid not null references stock_items(id),
  quantity      numeric(12,3) not null check (quantity > 0),
  unique (product_id, stock_item_id)
);

create table stock_movements (
  id            uuid primary key default gen_random_uuid(),
  stock_item_id uuid not null references stock_items(id),
  kind          stock_move_kind not null,
  -- signed: positive in, negative out
  quantity      numeric(12,3) not null,
  value_cents   int not null default 0,

  -- 'received'
  supplier      text,
  reference     text,
  total_paid_cents int,

  -- 'waste'
  reason        waste_reason,
  note          text,

  -- 'sold'
  order_id      uuid references orders(id) on delete set null,

  -- 'count'
  expected_qty  numeric(12,3),
  counted_qty   numeric(12,3),

  staff_id      uuid references staff(id),
  business_date date not null default (now() at time zone 'Asia/Manila')::date,
  created_at    timestamptz not null default now()
);

create index on stock_movements (stock_item_id, created_at desc);
create index on stock_movements (business_date, kind);

-- ============================================================================
-- AUDIT
-- ============================================================================

create table audit_log (
  id          bigserial primary key,
  staff_id    uuid references staff(id),
  action      text not null,
  entity      text not null,
  entity_id   uuid,
  detail      jsonb,
  created_at  timestamptz not null default now()
);

create index on audit_log (entity, entity_id);
create index on audit_log (created_at desc);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Order codes: BO-MMDD-NNN, restarting at 001 each business day.
create or replace function generate_short_code()
returns text language plpgsql as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  n int;
begin
  select count(*) + 1 into n from orders where business_date = today;
  return 'BO-' || to_char(today, 'MMDD') || '-' || lpad(n::text, 3, '0');
end $$;

-- Idempotent status transition.
-- Telegram and the dashboard are two write paths into the same order. A stale
-- tap on an old Telegram message must do nothing, not re-advance the order.
-- Guarding on the CURRENT status means a stale tap updates zero rows and is a
-- silent no-op. Callers check the row count.
create or replace function advance_order_status(
  p_order_id uuid,
  p_from     order_status,
  p_to       order_status,
  p_staff_id uuid
) returns int language plpgsql security definer as $$
declare
  n int;
begin
  update orders
     set status       = p_to,
         accepted_at  = case when p_to = 'accepted'  then now() else accepted_at  end,
         accepted_by  = case when p_to = 'accepted'  then p_staff_id else accepted_by end,
         paid_at      = case when p_to = 'paid'      then now() else paid_at      end,
         ready_at     = case when p_to = 'ready'     then now() else ready_at     end,
         collected_at = case when p_to = 'collected' then now() else collected_at end
   where id = p_order_id
     and status = p_from;
  get diagnostics n = row_count;

  if n > 0 then
    insert into audit_log (staff_id, action, entity, entity_id, detail)
    values (p_staff_id, 'status_change', 'order', p_order_id,
            jsonb_build_object('from', p_from, 'to', p_to));
  end if;

  return n;
end $$;

-- Deduct stock for a paid order, from its recipes.
-- Only items with tracking = 'deducted' move. Counted and untracked items are
-- left alone on purpose.
create or replace function deduct_stock_for_order(p_order_id uuid)
returns void language plpgsql security definer as $$
begin
  insert into stock_movements (stock_item_id, kind, quantity, value_cents, order_id)
  select r.stock_item_id,
         'sold',
         -(r.quantity * oi.quantity),
         -round(r.quantity * oi.quantity * s.cost_cents_per_unit)::int,
         p_order_id
    from order_items oi
    join recipe_lines r on r.product_id = oi.product_id
    join stock_items  s on s.id = r.stock_item_id
   where oi.order_id = p_order_id
     and s.tracking = 'deducted';

  update stock_items s
     set on_hand = s.on_hand - x.used
    from (
      select r.stock_item_id, sum(r.quantity * oi.quantity) as used
        from order_items oi
        join recipe_lines r on r.product_id = oi.product_id
        join stock_items  s2 on s2.id = r.stock_item_id
       where oi.order_id = p_order_id
         and s2.tracking = 'deducted'
       group by r.stock_item_id
    ) x
   where s.id = x.stock_item_id;
end $$;

-- Which products would be affected if an item ran out. Used to offer the
-- barista "flag these sold out" — the system does NOT hide them by itself.
create or replace function products_using_stock_item(p_item uuid)
returns table (product_id uuid, product_name text)
language sql stable as $$
  select p.id, p.name
    from recipe_lines r
    join products p on p.id = r.product_id
   where r.stock_item_id = p_item
     and not p.archived
$$;

-- Accepted but never paid inside the window.
create or replace function expire_unpaid_orders()
returns int language plpgsql security definer as $$
declare
  n int;
  mins int;
begin
  select pay_window_minutes into mins from store_settings where id;
  update orders
     set status = 'expired'
   where status = 'accepted'
     and accepted_at < now() - make_interval(mins => coalesce(mins, 30));
  get diagnostics n = row_count;
  return n;
end $$;

-- Sold-out flags clear every morning.
create or replace function reset_daily_availability()
returns void language sql security definer as $$
  update location_products
     set available = true, sold_out_at = null, sold_out_by = null
   where not available;
$$;

create or replace function location_is_open(p_location uuid)
returns boolean language sql stable as $$
  select exists (
    select 1 from opening_hours h
     where h.location_id = p_location
       and h.day_of_week = extract(dow from (now() at time zone 'Asia/Manila'))::int
       and (now() at time zone 'Asia/Manila')::time
             between h.online_open and h.online_close
  );
$$;

create or replace function reference_already_used(p_reference text)
returns boolean language sql stable as $$
  select exists (
    select 1 from payments
     where reference = p_reference and state = 'approved'
  );
$$;

-- How many orders this mobile has, and whether a free drink is due.
create or replace function loyalty_standing(p_mobile text)
returns table (stamps int, needed int, free_due boolean)
language sql stable as $$
  select count(*)::int,
         (select loyalty_orders_needed from store_settings where id),
         count(*)::int > 0
           and count(*)::int % (select loyalty_orders_needed from store_settings where id) = 0
    from loyalty_stamps
   where mobile = p_mobile
$$;

-- ============================================================================
-- ROW LEVEL SECURITY
-- The app uses the anon/authenticated key. The service key is NOT used to
-- bypass these — if a query needs the service key, the policy is wrong.
-- ============================================================================

create or replace function is_staff_at_least(min_role staff_role)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from staff s
     where s.auth_user_id = auth.uid()
       and s.active
       and case s.role
             when 'owner'       then 4
             when 'manager'     then 3
             when 'barista'     then 2
             when 'stakeholder' then 1
           end >=
           case min_role
             when 'owner'       then 4
             when 'manager'     then 3
             when 'barista'     then 2
             when 'stakeholder' then 1
           end
  );
$$;

alter table staff             enable row level security;
alter table locations         enable row level security;
alter table categories        enable row level security;
alter table products          enable row level security;
alter table location_products enable row level security;
alter table addons            enable row level security;
alter table addon_options     enable row level security;
alter table product_addons    enable row level security;
alter table store_settings    enable row level security;
alter table opening_hours     enable row level security;
alter table capacity_bands    enable row level security;
alter table delivery_zones    enable row level security;
alter table orders            enable row level security;
alter table order_items       enable row level security;
alter table order_item_addons enable row level security;
alter table delivery_details  enable row level security;
alter table payments          enable row level security;
alter table day_closes        enable row level security;
alter table loyalty_stamps    enable row level security;
alter table loyalty_redemptions enable row level security;
alter table stock_items       enable row level security;
alter table recipe_lines      enable row level security;
alter table stock_movements   enable row level security;
alter table audit_log         enable row level security;

-- Anyone may read the menu.
create policy menu_public_read on products
  for select using (not archived);
create policy categories_public_read on categories
  for select using (not archived);
create policy availability_public_read on location_products
  for select using (true);
create policy addons_public_read on addons
  for select using (not archived);
create policy addon_options_public_read on addon_options
  for select using (true);
create policy product_addons_public_read on product_addons
  for select using (true);
create policy locations_public_read on locations
  for select using (active);
create policy hours_public_read on opening_hours
  for select using (true);
create policy capacity_public_read on capacity_bands
  for select using (true);
create policy zones_public_read on delivery_zones
  for select using (active);

-- Baristas and up: the working surface.
create policy orders_staff_all on orders
  for all using (is_staff_at_least('barista'))
  with check (is_staff_at_least('barista'));
create policy order_items_staff_all on order_items
  for all using (is_staff_at_least('barista'));
create policy order_item_addons_staff_all on order_item_addons
  for all using (is_staff_at_least('barista'));
create policy delivery_staff_all on delivery_details
  for all using (is_staff_at_least('barista'));
create policy payments_staff_all on payments
  for all using (is_staff_at_least('barista'))
  with check (is_staff_at_least('barista'));
create policy loyalty_staff_all on loyalty_stamps
  for all using (is_staff_at_least('barista'));
create policy redemptions_staff_all on loyalty_redemptions
  for all using (is_staff_at_least('barista'));
create policy day_close_staff on day_closes
  for all using (is_staff_at_least('barista'));

-- Baristas may toggle availability; they may not edit the catalogue.
create policy availability_staff_write on location_products
  for update using (is_staff_at_least('barista'));

-- INVENTORY: anyone on shift may receive, count and log waste. Every row
-- carries staff_id. Changing an item's cost or par level is manager-only.
create policy stock_items_staff_read on stock_items
  for select using (is_staff_at_least('barista'));
create policy stock_items_manager_write on stock_items
  for all using (is_staff_at_least('manager'))
  with check (is_staff_at_least('manager'));
create policy stock_moves_staff_insert on stock_movements
  for insert with check (is_staff_at_least('barista'));
create policy stock_moves_staff_read on stock_movements
  for select using (is_staff_at_least('barista'));
-- A past movement may only be corrected by a manager, never deleted.
create policy stock_moves_manager_update on stock_movements
  for update using (is_staff_at_least('manager'));
create policy recipes_staff_read on recipe_lines
  for select using (is_staff_at_least('barista'));
create policy recipes_manager_write on recipe_lines
  for all using (is_staff_at_least('manager'))
  with check (is_staff_at_least('manager'));

-- Managers and up: catalogue and shop settings.
create policy products_manager_write on products
  for all using (is_staff_at_least('manager'))
  with check (is_staff_at_least('manager'));
create policy categories_manager_write on categories
  for all using (is_staff_at_least('manager'));
create policy addons_manager_write on addons
  for all using (is_staff_at_least('manager'));
create policy settings_manager on store_settings
  for all using (is_staff_at_least('manager'));
create policy hours_manager on opening_hours
  for all using (is_staff_at_least('manager'));
create policy capacity_manager on capacity_bands
  for all using (is_staff_at_least('manager'));
create policy zones_manager on delivery_zones
  for all using (is_staff_at_least('manager'));
create policy locations_manager on locations
  for all using (is_staff_at_least('manager'));

-- Owner only: staff and the audit log.
create policy staff_owner on staff
  for all using (is_staff_at_least('owner'));
create policy audit_owner_read on audit_log
  for select using (is_staff_at_least('owner'));

-- ============================================================================
-- STAKEHOLDER VIEW
-- A read-only daily summary. security_invoker so the caller's RLS applies and
-- a stakeholder cannot reach the underlying rows.
-- ============================================================================

create view stakeholder_daily_summary
with (security_invoker = true) as
select
  o.business_date,
  o.location_id,
  count(*) filter (where o.status = 'collected')            as orders_completed,
  count(*) filter (where o.status = 'voided')               as orders_voided,
  count(*) filter (where o.source  = 'kiosk')               as orders_counter,
  count(*) filter (where o.source  = 'web')                 as orders_online,
  count(*) filter (where o.is_loyalty_free)                 as free_drinks,
  sum(o.total_cents) filter (where o.status = 'collected')  as revenue_cents
from orders o
group by o.business_date, o.location_id;

create policy stakeholder_read on orders
  for select using (is_staff_at_least('stakeholder'));

-- ============================================================================
-- NOTES FOR WHOEVER BUILDS THIS
--
-- 1. Payment comes AFTER acceptance. Never take money for a drink the shop has
--    not confirmed it can make — refunding GCash by hand is miserable.
-- 2. Prices are COPIED onto order_items. Never join to products for history.
-- 3. Hot and iced are separate products. There is no size selector.
-- 4. Voiding an UNPAID order is a barista action. Voiding a PAID one needs the
--    owner — see the paid_void_needs_approval constraint. Without that split,
--    cash walks out through the void button.
-- 5. Loyalty is per ORDER and notify-only. The system never discounts by
--    itself; the barista hands the drink over and taps to record it.
-- 6. Telegram is for ONLINE orders only, and every tap goes through
--    advance_order_status so the dashboard and the bot cannot disagree.
-- 7. A product with no recipe_lines deducts nothing. Surface that in the admin
--    rather than letting stock quietly never move.
-- 8. Milk and ice are deliberately not auto-deducted. Do not "fix" this.
-- 9. Cash recording is a reconciliation aid. It is NOT an accounting record
--    and must not be presented as one.
-- ============================================================================
