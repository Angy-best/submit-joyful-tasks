
CREATE OR REPLACE FUNCTION public.hash_admin_password(_password TEXT)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT extensions.crypt(_password, extensions.gen_salt('bf'));
$$;

REVOKE ALL ON FUNCTION public.hash_admin_password(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hash_admin_password(TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.cmp_admin_password(_username TEXT, _password TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_credentials
    WHERE username = _username AND password_hash = extensions.crypt(_password, password_hash)
  );
$$;

REVOKE ALL ON FUNCTION public.cmp_admin_password(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cmp_admin_password(TEXT, TEXT) TO service_role;

-- Ensure the seed uses the extensions-schema crypt (the earlier one likely failed silently but let's re-seed)
INSERT INTO public.admin_credentials (username, password_hash)
VALUES ('AJ101', extensions.crypt('Admin12345@', extensions.gen_salt('bf')))
ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash;
