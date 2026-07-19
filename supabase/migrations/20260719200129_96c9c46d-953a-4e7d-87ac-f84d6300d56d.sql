
-- Popup ads: image/video media
ALTER TABLE public.popup_ads ADD COLUMN IF NOT EXISTS media_path text;
ALTER TABLE public.popup_ads ADD COLUMN IF NOT EXISTS media_type text;

-- Reviews shared to public landing
CREATE TABLE IF NOT EXISTS public.public_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid UNIQUE REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_name text,
  rating int,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.public_reviews TO anon, authenticated;
GRANT ALL ON public.public_reviews TO service_role;
ALTER TABLE public.public_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read public reviews" ON public.public_reviews FOR SELECT USING (true);
CREATE POLICY "Admins manage public reviews" ON public.public_reviews FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- FAQ table
CREATE TABLE IF NOT EXISTS public.faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question text NOT NULL,
  answer text NOT NULL,
  visible boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.faqs TO anon, authenticated;
GRANT ALL ON public.faqs TO service_role;
ALTER TABLE public.faqs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read visible FAQs" ON public.faqs FOR SELECT USING (visible = true);
CREATE POLICY "Admins manage FAQs" ON public.faqs FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Storage RLS for popup-ads bucket (private, admin-managed, authenticated read)
CREATE POLICY "Admins can upload popup ad media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'popup-ads' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete popup ad media" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'popup-ads' AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Authenticated users can read popup ad media" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'popup-ads');
