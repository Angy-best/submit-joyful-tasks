ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS rejected_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS rejected_by uuid,
  ADD COLUMN IF NOT EXISTS rejection_refunded_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS reorder_href text;
