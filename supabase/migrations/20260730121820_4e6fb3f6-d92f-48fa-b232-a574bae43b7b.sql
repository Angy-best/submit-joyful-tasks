REVOKE ALL ON FUNCTION public.notify_due_orders() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_due_orders() FROM anon;
REVOKE ALL ON FUNCTION public.notify_due_orders() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.notify_due_orders() TO service_role;