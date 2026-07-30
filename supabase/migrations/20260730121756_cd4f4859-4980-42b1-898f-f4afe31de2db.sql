ALTER TABLE public.orders
  ALTER COLUMN expected_delivery TYPE timestamptz
  USING expected_delivery::timestamp AT TIME ZONE 'UTC';

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS overdue_notified_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_orders_due_unnotified
  ON public.orders (expected_delivery)
  WHERE overdue_notified_at IS NULL
    AND status IN ('ordered', 'in_progress', 'waiting_for_client', 'revision_requested', 'revision_in_progress');

CREATE OR REPLACE FUNCTION public.notify_due_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count integer := 0;
BEGIN
  WITH due AS (
    UPDATE public.orders
    SET overdue_notified_at = clock_timestamp(),
        updated_at = clock_timestamp()
    WHERE overdue_notified_at IS NULL
      AND expected_delivery <= clock_timestamp()
      AND status IN ('ordered', 'in_progress', 'waiting_for_client', 'revision_requested', 'revision_in_progress')
    RETURNING id, user_id, order_code, service_name
  ), inserted AS (
    INSERT INTO public.user_messages (
      user_id, subject, body, category, color, cta_label, cta_href
    )
    SELECT
      user_id,
      'Delayed submission: ' || order_code,
      'We are sorry, your order "' || service_name || '" has passed its expected delivery time. Take action now to wait up to 48 more hours, or cancel and receive a full refund to your wallet.',
      'Delayed Submission',
      '#f97316',
      'Take action',
      '/orders/' || id::text
    FROM due
    RETURNING 1
  )
  SELECT count(*) INTO inserted_count FROM inserted;

  RETURN inserted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_due_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notify_due_orders() TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

DO $$
DECLARE
  existing_job bigint;
BEGIN
  SELECT jobid INTO existing_job
  FROM cron.job
  WHERE jobname = 'notify-due-orders-immediately'
  LIMIT 1;

  IF existing_job IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job);
  END IF;

  PERFORM cron.schedule(
    'notify-due-orders-immediately',
    '1 second',
    'SELECT public.notify_due_orders()'
  );
END
$$;