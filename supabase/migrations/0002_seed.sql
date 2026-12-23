-- ============================================================================
-- Base 0 — seed data
-- From the printed menu, December. Run after schema.sql.
--
-- 34 drinks, 6 categories, 4 add-ons. Prices in integer centavos.
--
-- Two things that look like typos and are NOT:
--   * Ube Latte is ₱110 hot and ₱90 iced. The hot one is dearer.
--   * Iced Matcha Latte is marked "12oz only" at ₱130, while everything else
--     in ICED NON-COFFEE is 16oz.
-- Both are as printed. Do not "fix" them.
-- ============================================================================

begin;

-- ---------------------------------------------------------------- location --
insert into locations (id, name, kind, address, pickup_on, delivery_on, prep_minutes, slot_minutes)
values ('00000000-0000-0000-0000-000000000001',
        '20 Lemon St.', 'shop', '20 Lemon St., Basak San Nicolas, Cebu City',
        true, false, 15, 15);

-- ---------------------------------------------------------------- settings --
insert into store_settings (id, pay_window_minutes, loyalty_orders_needed, low_stock_alerts_on)
values (true, 30, 10, true);

-- -------------------------------------------------------------- categories --
-- Size is fixed per category. Hot and iced are separate products: there is no
-- size selector anywhere in the UI.
insert into categories (id, name, size_label, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Hot Coffee',       '12oz', 1),
  ('10000000-0000-0000-0000-000000000002', 'Iced Coffee',      '16oz', 2),
  ('10000000-0000-0000-0000-000000000003', 'Hot Non-Coffee',   '12oz', 3),
  ('10000000-0000-0000-0000-000000000004', 'Iced Non-Coffee',  '16oz', 4),
  ('10000000-0000-0000-0000-000000000005', 'Frappe Series',    '22oz', 5),
  ('10000000-0000-0000-0000-000000000006', 'Soda Refreshers',  '16oz', 6);

-- ----------------------------------------------------------------- drinks --
insert into products (category_id, name, price_cents, sort_order) values
  -- HOT COFFEE · 12oz
  ('10000000-0000-0000-0000-000000000001', 'Doppio',           6500,  1),
  ('10000000-0000-0000-0000-000000000001', 'Americano',        7000,  2),
  ('10000000-0000-0000-0000-000000000001', 'Caffe Latte',      8500,  3),
  ('10000000-0000-0000-0000-000000000001', 'Cappuccino',       8500,  4),
  ('10000000-0000-0000-0000-000000000001', 'Spanish Latte',   10000,  5),
  ('10000000-0000-0000-0000-000000000001', 'Caramel Latte',   10000,  6),
  ('10000000-0000-0000-0000-000000000001', 'Vanilla Latte',   11000,  7),
  ('10000000-0000-0000-0000-000000000001', 'Hazelnut Latte',  10000,  8),
  ('10000000-0000-0000-0000-000000000001', 'Mocha Latte',     10000,  9),

  -- ICED COFFEE · 16oz
  ('10000000-0000-0000-0000-000000000002', 'Iced Americano',     7500,  1),
  ('10000000-0000-0000-0000-000000000002', 'Iced Cafe Latte',    8500,  2),
  ('10000000-0000-0000-0000-000000000002', 'Iced Spanish Latte', 9500,  3),
  ('10000000-0000-0000-0000-000000000002', 'Iced Caramel Latte',10500,  4),
  ('10000000-0000-0000-0000-000000000002', 'Iced Mocha',         9500,  5),
  ('10000000-0000-0000-0000-000000000002', 'Iced Vanilla Latte',10000,  6),
  ('10000000-0000-0000-0000-000000000002', 'Lychee Aerocano',    9500,  7),

  -- HOT NON-COFFEE · 12oz
  ('10000000-0000-0000-0000-000000000003', 'Signature Chocolate', 9000, 1),
  ('10000000-0000-0000-0000-000000000003', 'Ube Latte',          11000, 2),
  ('10000000-0000-0000-0000-000000000003', 'Matcha Latte',       11500, 3),

  -- ICED NON-COFFEE · 16oz (Iced Matcha Latte is 12oz, as printed)
  ('10000000-0000-0000-0000-000000000004', 'Iced Chocolate',      9500, 1),
  ('10000000-0000-0000-0000-000000000004', 'Iced Ube Latte',      9000, 2),
  ('10000000-0000-0000-0000-000000000004', 'Iced Matcha Latte',  13000, 3),

  -- FRAPPE SERIES · 22oz
  ('10000000-0000-0000-0000-000000000005', 'Salted Caramel Frappe',     15000, 1),
  ('10000000-0000-0000-0000-000000000005', 'Mocha Frappe',              14000, 2),
  ('10000000-0000-0000-0000-000000000005', 'Coffee Jelly Frappe',       15000, 3),
  ('10000000-0000-0000-0000-000000000005', 'Cookies & Cream Frappe',    14000, 4),
  ('10000000-0000-0000-0000-000000000005', 'Strawberry Frappe',         13500, 5),
  ('10000000-0000-0000-0000-000000000005', 'Ube Frappe',                13000, 6),
  ('10000000-0000-0000-0000-000000000005', 'Matcha Frappe',             14000, 7),
  ('10000000-0000-0000-0000-000000000005', 'Artisanal Chocolate Frappe',13000, 8),

  -- SODA REFRESHERS · 16oz
  ('10000000-0000-0000-0000-000000000006', 'Blueberry Soda Refresher',  7500, 1),
  ('10000000-0000-0000-0000-000000000006', 'Strawberry Soda Refresher', 7500, 2),
  ('10000000-0000-0000-0000-000000000006', 'Lychee Soda Refresher',     7500, 3),
  ('10000000-0000-0000-0000-000000000006', 'Lemonade Soda Refresher',   7500, 4);

-- Iced Matcha Latte is printed as 12oz although its category is 16oz.
-- The size label lives on the category, so note the exception on the product.
update products
   set description = 'Served 12oz'
 where name = 'Iced Matcha Latte';

-- Everything available at the shop on day one.
insert into location_products (location_id, product_id, available)
select '00000000-0000-0000-0000-000000000001', id, true from products;

-- ---------------------------------------------------------------- add-ons --
insert into addons (id, name, price_cents, has_options) values
  ('20000000-0000-0000-0000-000000000001', 'Oatmilk Upgrade',     3500, false),
  ('20000000-0000-0000-0000-000000000002', 'Extra Flavor Pump',   3000, true),
  ('20000000-0000-0000-0000-000000000003', 'Extra Espresso Shot', 3500, false),
  ('20000000-0000-0000-0000-000000000004', 'Extra Whipped Cream', 2500, false);

insert into addon_options (addon_id, name, sort_order) values
  ('20000000-0000-0000-0000-000000000002', 'Caramel',    1),
  ('20000000-0000-0000-0000-000000000002', 'Vanilla',    2),
  ('20000000-0000-0000-0000-000000000002', 'Hazelnut',   3),
  ('20000000-0000-0000-0000-000000000002', 'Strawberry', 4),
  ('20000000-0000-0000-0000-000000000002', 'Lychee',     5);

-- Which add-ons apply where. The menu does not say, so these are sensible
-- defaults, NOT from the client — confirm before launch.
--   * Oatmilk and extra shot: anything with espresso or milk, not the sodas.
--   * Flavor pump: every drink.
--   * Whipped cream: frappes and chocolate only.
insert into product_addons (product_id, addon_id)
select p.id, '20000000-0000-0000-0000-000000000001'
  from products p join categories c on c.id = p.category_id
 where c.name <> 'Soda Refreshers';

insert into product_addons (product_id, addon_id)
select p.id, '20000000-0000-0000-0000-000000000002' from products p;

insert into product_addons (product_id, addon_id)
select p.id, '20000000-0000-0000-0000-000000000003'
  from products p join categories c on c.id = p.category_id
 where c.name in ('Hot Coffee', 'Iced Coffee', 'Frappe Series');

insert into product_addons (product_id, addon_id)
select p.id, '20000000-0000-0000-0000-000000000004'
  from products p join categories c on c.id = p.category_id
 where c.name = 'Frappe Series'
    or p.name in ('Signature Chocolate', 'Iced Chocolate');

-- ------------------------------------------------------------- stock items --
-- Unit costs are ESTIMATES and must be replaced with real supplier prices
-- before the inventory figures mean anything.
insert into stock_items (id, name, unit, tracking, category, on_hand, par_level, cost_cents_per_unit) values
  ('30000000-0000-0000-0000-000000000001', 'Arabica beans · house blend', 'g',  'deducted', 'Coffee & powders', 3100,  5000, 0.62),
  ('30000000-0000-0000-0000-000000000002', 'Matcha powder',               'g',  'deducted', 'Coffee & powders',  640,   400, 1.85),
  ('30000000-0000-0000-0000-000000000003', 'Ube powder',                  'g',  'deducted', 'Coffee & powders',    0,   500, 0.48),
  ('30000000-0000-0000-0000-000000000004', 'Condensed milk',              'ml', 'deducted', 'Milk & syrups',    2000,  2000, 0.40),
  ('30000000-0000-0000-0000-000000000005', 'Caramel syrup',               'ml', 'deducted', 'Milk & syrups',    1200,  2000, 0.31),
  ('30000000-0000-0000-0000-000000000006', '16oz cold cups',              'pc', 'deducted', 'Cups & lids',       180,   300, 3.40),
  ('30000000-0000-0000-0000-000000000007', '12oz hot cups',               'pc', 'deducted', 'Cups & lids',       420,   300, 2.90),
  ('30000000-0000-0000-0000-000000000008', 'Dome lids',                   'pc', 'deducted', 'Cups & lids',       240,   300, 1.80),
  ('30000000-0000-0000-0000-000000000009', 'Fresh milk',                  'ml', 'counted',  'Milk & syrups',   14000, 20000, 0.098),
  ('30000000-0000-0000-0000-00000000000a', 'Ice',                         'g',  'untracked','Other',               0,  null, 0);

-- ----------------------------------------------------------------- recipes --
-- SIX of thirty-four drinks. Every other drink deducts NOTHING when sold.
-- Finish these with the barista before switching inventory on.
insert into recipe_lines (product_id, stock_item_id, quantity)
select p.id, r.item, r.qty
  from (values
    ('Iced Spanish Latte', '30000000-0000-0000-0000-000000000001'::uuid, 18),
    ('Iced Spanish Latte', '30000000-0000-0000-0000-000000000006'::uuid,  1),
    ('Iced Spanish Latte', '30000000-0000-0000-0000-000000000008'::uuid,  1),
    ('Iced Spanish Latte', '30000000-0000-0000-0000-000000000004'::uuid, 20),

    ('Iced Caramel Latte', '30000000-0000-0000-0000-000000000001'::uuid, 18),
    ('Iced Caramel Latte', '30000000-0000-0000-0000-000000000006'::uuid,  1),
    ('Iced Caramel Latte', '30000000-0000-0000-0000-000000000008'::uuid,  1),
    ('Iced Caramel Latte', '30000000-0000-0000-0000-000000000005'::uuid, 20),

    ('Iced Matcha Latte',  '30000000-0000-0000-0000-000000000002'::uuid,  6),
    ('Iced Matcha Latte',  '30000000-0000-0000-0000-000000000007'::uuid,  1),
    ('Iced Matcha Latte',  '30000000-0000-0000-0000-000000000008'::uuid,  1),

    ('Caffe Latte',        '30000000-0000-0000-0000-000000000001'::uuid, 18),
    ('Caffe Latte',        '30000000-0000-0000-0000-000000000007'::uuid,  1),
    ('Caffe Latte',        '30000000-0000-0000-0000-000000000008'::uuid,  1),

    ('Americano',          '30000000-0000-0000-0000-000000000001'::uuid, 18),
    ('Americano',          '30000000-0000-0000-0000-000000000007'::uuid,  1),
    ('Americano',          '30000000-0000-0000-0000-000000000008'::uuid,  1),

    ('Iced Ube Latte',     '30000000-0000-0000-0000-000000000003'::uuid, 20),
    ('Iced Ube Latte',     '30000000-0000-0000-0000-000000000006'::uuid,  1),
    ('Iced Ube Latte',     '30000000-0000-0000-0000-000000000008'::uuid,  1)
  ) as r(drink, item, qty)
  join products p on p.name = r.drink;

commit;

-- ============================================================================
-- Check it landed
--
--   select c.name, count(*) from products p
--     join categories c on c.id = p.category_id group by c.name order by 1;
--     -- expect 9, 7, 3, 3, 8, 4 = 34
--
--   select p.name from products p
--    where not exists (select 1 from recipe_lines r where r.product_id = p.id);
--     -- expect 28 drinks with no recipe
-- ============================================================================
