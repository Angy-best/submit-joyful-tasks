
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- user_messages: category, color, admin file attachments
ALTER TABLE public.user_messages ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.user_messages ADD COLUMN IF NOT EXISTS color TEXT;
ALTER TABLE public.user_messages ADD COLUMN IF NOT EXISTS admin_files JSONB NOT NULL DEFAULT '[]';

-- Admin credentials (separate username/password gate for /admin)
CREATE TABLE IF NOT EXISTS public.admin_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_credentials TO authenticated;
GRANT ALL ON public.admin_credentials TO service_role;

ALTER TABLE public.admin_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read admin_credentials" ON public.admin_credentials;
CREATE POLICY "Admins read admin_credentials" ON public.admin_credentials
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins manage admin_credentials" ON public.admin_credentials;
CREATE POLICY "Admins manage admin_credentials" ON public.admin_credentials
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_admin_credentials_upd BEFORE UPDATE ON public.admin_credentials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Per-user gate session (unlocked until timestamp)
CREATE TABLE IF NOT EXISTS public.admin_gate_sessions (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  unlocked_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_gate_sessions TO authenticated;
GRANT ALL ON public.admin_gate_sessions TO service_role;

ALTER TABLE public.admin_gate_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own gate session" ON public.admin_gate_sessions;
CREATE POLICY "Users manage own gate session" ON public.admin_gate_sessions
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Seed initial admin login
INSERT INTO public.admin_credentials (username, password_hash)
VALUES ('AJ101', crypt('Admin12345@', gen_salt('bf')))
ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash;
