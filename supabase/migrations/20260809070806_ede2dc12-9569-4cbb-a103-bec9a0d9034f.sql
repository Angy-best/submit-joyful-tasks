CREATE TABLE public.security_login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL,
  email text NULL,
  attempt_type text NOT NULL CHECK (attempt_type IN ('customer_login', 'admin_gate')),
  succeeded boolean NOT NULL DEFAULT false,
  ip text NULL,
  user_agent text NULL,
  device_name text NULL,
  browser text NULL,
  country text NULL,
  city text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.security_login_attempts TO service_role;
ALTER TABLE public.security_login_attempts ENABLE ROW LEVEL SECURITY;

CREATE INDEX security_login_attempts_lookup_idx ON public.security_login_attempts (attempt_type, user_id, email, created_at DESC);
CREATE INDEX security_login_attempts_ip_idx ON public.security_login_attempts (ip, created_at DESC);

CREATE TABLE public.security_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  priority text NOT NULL DEFAULT 'high' CHECK (priority IN ('medium', 'high', 'critical')),
  title text NOT NULL,
  body text NOT NULL,
  user_id uuid NULL,
  ip text NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolved_at timestamptz NULL,
  resolved_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.security_alerts TO service_role;
ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;

CREATE INDEX security_alerts_created_idx ON public.security_alerts (created_at DESC);
CREATE INDEX security_alerts_open_idx ON public.security_alerts (resolved_at, created_at DESC);

CREATE TABLE public.blocked_ips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip text NOT NULL UNIQUE,
  reason text NULL,
  blocked_by uuid NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.blocked_ips TO service_role;
ALTER TABLE public.blocked_ips ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trg_blocked_ips_updated_at BEFORE UPDATE ON public.blocked_ips FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();