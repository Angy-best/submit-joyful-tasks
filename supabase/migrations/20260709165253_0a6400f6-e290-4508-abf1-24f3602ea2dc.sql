-- Admins can insert/update/delete anything in order-uploads (for tones, and for the file-management screen)
DROP POLICY IF EXISTS "order-uploads admin write" ON storage.objects;
CREATE POLICY "order-uploads admin write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'order-uploads' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "order-uploads admin update" ON storage.objects;
CREATE POLICY "order-uploads admin update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'order-uploads' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "order-uploads admin delete" ON storage.objects;
CREATE POLICY "order-uploads admin delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'order-uploads' AND public.has_role(auth.uid(), 'admin'));