UPDATE public.admin_credentials SET password_hash = crypt('Admin1234@', gen_salt('bf')) WHERE username = 'AJ101';
INSERT INTO public.admin_credentials (username, password_hash)
SELECT 'AJ101', crypt('Admin1234@', gen_salt('bf'))
WHERE NOT EXISTS (SELECT 1 FROM public.admin_credentials WHERE username = 'AJ101');