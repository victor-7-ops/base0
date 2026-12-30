-- AUDIT-5 finding 2: `receipts` bucket had no size or mime-type limit, and
-- the anon insert policy (0007_gcash_qr) has no auth check beyond the
-- bucket id — anyone could upload arbitrarily large/typed files forever.
update storage.buckets
set file_size_limit = 5242880, -- 5MB, a screenshot is a few hundred KB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
where id = 'receipts';
