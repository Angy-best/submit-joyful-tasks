-- 1) Popup ads table
CREATE TABLE public.popup_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text,
  body text NOT NULL,
  cta_label text,
  cta_href text,
  category text NOT NULL DEFAULT 'promo',
  position text NOT NULL DEFAULT 'center',
  trigger_when text NOT NULL DEFAULT 'immediate',
  active boolean NOT NULL DEFAULT true,
  rating_prompt boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.popup_ads TO authenticated;
GRANT ALL ON public.popup_ads TO service_role;
ALTER TABLE public.popup_ads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authenticated read active ads" ON public.popup_ads FOR SELECT TO authenticated USING (active = true);
CREATE POLICY "admins manage ads" ON public.popup_ads FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_popup_ads_updated_at BEFORE UPDATE ON public.popup_ads FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2) Dismissals + responses
CREATE TABLE public.popup_ad_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_id uuid NOT NULL REFERENCES public.popup_ads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  dismissed boolean NOT NULL DEFAULT false,
  rating int,
  recommend text,
  feedback text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ad_id, user_id)
);
GRANT SELECT, INSERT, UPDATE ON public.popup_ad_responses TO authenticated;
GRANT ALL ON public.popup_ad_responses TO service_role;
ALTER TABLE public.popup_ad_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user own responses" ON public.popup_ad_responses FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "admins read all responses" ON public.popup_ad_responses FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- 3) Profile PIN for optional 4-digit 2FA
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pin_hash text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pin_enabled boolean NOT NULL DEFAULT false;

-- 4) Seed default app_settings for revisions, wallet, session
INSERT INTO public.app_settings (key, value)
VALUES
  ('revisions', jsonb_build_object('free_count', 1, 'paid_count', 2, 'paid_price', 5)),
  ('wallet_limits', jsonb_build_object('min', 5, 'max', 7000)),
  ('session_expiry_days', to_jsonb(3))
ON CONFLICT (key) DO NOTHING;