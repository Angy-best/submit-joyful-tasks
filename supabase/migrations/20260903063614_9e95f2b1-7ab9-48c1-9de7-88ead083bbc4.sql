ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS extensions jsonb NOT NULL DEFAULT '[]'::jsonb;
UPDATE public.orders SET extensions = jsonb_build_array(jsonb_build_object('at', extended_at, 'until', expected_delivery))
WHERE extended_at IS NOT NULL AND (extensions IS NULL OR jsonb_array_length(extensions) = 0);