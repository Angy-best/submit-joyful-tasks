-- 1) Friendlier welcome message
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE new_code text;
BEGIN
  new_code := 'USR-' || lpad(nextval('public.user_code_seq')::text, 6, '0');
  INSERT INTO public.profiles (id, user_code, first_name, last_name, email, country, phone)
  VALUES (
    NEW.id,
    new_code,
    NEW.raw_user_meta_data->>'first_name',
    NEW.raw_user_meta_data->>'last_name',
    NEW.email,
    NEW.raw_user_meta_data->>'country',
    NEW.raw_user_meta_data->>'phone'
  );
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  INSERT INTO public.user_messages (user_id, subject, body, category, color, cta_label, cta_href)
  VALUES (
    NEW.id,
    'Welcome to Submit Tasks 👋',
    E'You just joined a place built to take work off your plate.\n\nHere is how it works:\n\n1. Pick a service on the Order Now page — writing, design, translation, research, and more.\n2. Fill in a short brief and upload anything we should reference.\n3. Top up your wallet and submit. Our team gets on it right away.\n4. Track progress and chat with us right inside your order. Delivery lands in your messages when it is ready.\n\nEvery great project starts with one first step. Go on — send us the thing you have been putting off. We got you.',
    'Welcome',
    '#16a34a',
    'Make your first order',
    '/services'
  );
  RETURN NEW;
END $function$;

-- 2) app_settings table
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated read settings" ON public.app_settings;
CREATE POLICY "authenticated read settings"
  ON public.app_settings FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "admin write settings" ON public.app_settings;
CREATE POLICY "admin write settings"
  ON public.app_settings FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE TRIGGER trg_app_settings_updated_at
BEFORE UPDATE ON public.app_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3) Seed defaults
INSERT INTO public.app_settings (key, value) VALUES
  ('orders_pause', '{"enabled": false, "until": null, "message": "We are at task overload right now. Please try again in a day or two."}'::jsonb),
  ('order_caps',   '{"per_day": 0, "per_week": 0, "per_month": 0, "per_year": 0}'::jsonb),
  ('upload_limits_mb', '{"image": 25, "audio": 200, "video": 500, "document": 50, "spreadsheet": 50, "file": 100}'::jsonb),
  ('notification_sounds', '{"new_order": null, "support_ticket": null, "bug_report": null, "order_message": null}'::jsonb)
ON CONFLICT (key) DO NOTHING;