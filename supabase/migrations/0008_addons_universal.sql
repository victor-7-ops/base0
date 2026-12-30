-- 0002_seed.sql guessed per-category add-on restrictions and flagged them
-- "NOT from the client — confirm before launch". Confirmed: the real menu
-- shows one flat "Customizations & Add-ons" box with no per-drink split.
-- All 4 add-ons apply to every product.

delete from product_addons;

insert into product_addons (product_id, addon_id)
select p.id, a.id from products p cross join addons a;
