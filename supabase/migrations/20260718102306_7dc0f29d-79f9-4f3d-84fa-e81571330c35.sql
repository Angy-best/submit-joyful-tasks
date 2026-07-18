
ALTER TABLE public.revisions DROP CONSTRAINT IF EXISTS revisions_order_id_key;
ALTER TABLE public.revisions ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.revisions ADD COLUMN IF NOT EXISTS admin_message text;
ALTER TABLE public.revisions ADD COLUMN IF NOT EXISTS admin_files jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.revisions ADD COLUMN IF NOT EXISTS admin_replied_at timestamptz;

DROP POLICY IF EXISTS "Admins update revisions" ON public.revisions;
CREATE POLICY "Admins update revisions" ON public.revisions
  FOR UPDATE
  USING (private.has_role(auth.uid(),'admin'::app_role))
  WITH CHECK (private.has_role(auth.uid(),'admin'::app_role));

DROP POLICY IF EXISTS "Admins read all revisions" ON public.revisions;
