
-- Reset sequences so codes start at 001001
SELECT setval('public.user_code_seq', 1000, true);
SELECT setval('public.order_code_seq', 1000, true);

-- Update legacy USR-000001 code if it exists and no USR-001001 exists yet
UPDATE public.profiles
SET user_code = 'USR-' || lpad(nextval('public.user_code_seq')::text, 6, '0')
WHERE user_code = 'USR-000001'
  AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_code = 'USR-001001');

-- User inbox messages (broadcasts, welcome, system notifications)
CREATE TABLE public.user_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  subject text,
  body text NOT NULL,
  cta_label text,
  cta_href text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_messages_user ON public.user_messages(user_id, created_at DESC);
CREATE INDEX idx_user_messages_unread ON public.user_messages(user_id) WHERE read_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_messages TO authenticated;
GRANT ALL ON public.user_messages TO service_role;

ALTER TABLE public.user_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read their own inbox"
  ON public.user_messages FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users mark their own messages read"
  ON public.user_messages FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can insert messages"
  ON public.user_messages FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete messages"
  ON public.user_messages FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Update signup handler to also send welcome message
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
  INSERT INTO public.user_messages (user_id, subject, body, cta_label, cta_href)
  VALUES (
    NEW.id,
    'Welcome to Submit Tasks',
    'We are glad to have you on board. Ready to get started? Place your first order and let our team take it from here.',
    'Make your first order',
    '/services'
  );
  RETURN NEW;
END $function$;
