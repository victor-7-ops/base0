-- Task: store settings screen gained a GCash QR upload. Needs somewhere to
-- put the image and a column to remember its URL.

alter table store_settings add column gcash_qr_url text;

insert into storage.buckets (id, name, public)
values ('gcash-qr', 'gcash-qr', true)
on conflict (id) do nothing;

-- Public read (it's a payment QR meant to be shown to customers).
-- Manager+ write, same as the rest of store_settings.
create policy gcash_qr_public_read on storage.objects
  for select using (bucket_id = 'gcash-qr');

create policy gcash_qr_manager_write on storage.objects
  for all using (bucket_id = 'gcash-qr' and is_staff_at_least('manager'))
  with check (bucket_id = 'gcash-qr' and is_staff_at_least('manager'));
