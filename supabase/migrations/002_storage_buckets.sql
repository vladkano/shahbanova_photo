-- Private Storage Buckets (originals, previews, archives) — zero public URLs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('originals', 'originals', false, 104857600, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('previews', 'previews', false, 20971520, ARRAY['image/webp', 'image/jpeg']),
  ('archives', 'archives', false, 5368709120, ARRAY['application/zip'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- Only authenticated admins can upload/update/delete objects directly; clients receive short-lived signed URLs via Edge Functions
CREATE POLICY storage_admin_originals ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id IN ('originals', 'previews', 'archives') AND public.is_admin())
  WITH CHECK (bucket_id IN ('originals', 'previews', 'archives') AND public.is_admin());
