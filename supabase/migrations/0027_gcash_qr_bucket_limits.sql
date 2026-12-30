-- AUDIT-11: gcash-qr bucket had no size/mime limit, same gap as AUDIT-5's
-- receipts bucket finding. Lower severity here (write is manager+ only, not
-- anon), but same fix for the same reason -- it's a QR code image, not an
-- arbitrary file store.
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg','image/png','image/webp']
 where id = 'gcash-qr';
