DROP POLICY IF EXISTS "authenticated read settings" ON public.app_settings;

CREATE POLICY "Read non-sensitive settings" ON public.app_settings
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR key IN (
    'orders_pause','order_caps','upload_limits_mb','notification_sounds',
    'tax_config','revisions','wallet_limits','session_expiry_days'
  )
);

-- Restrict SECURITY DEFINER functions to the callers that need them
REVOKE ALL ON FUNCTION public.cmp_admin_password(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hash_admin_password(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reclaim_wallet_credit(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revoke_wallet_credit_code(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.expire_wallet_credit_codes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_due_orders() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.send_welcome_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.redeem_wallet_credit_code(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.cmp_admin_password(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.hash_admin_password(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.reclaim_wallet_credit(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.revoke_wallet_credit_code(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.expire_wallet_credit_codes() TO service_role;
GRANT EXECUTE ON FUNCTION public.notify_due_orders() TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_wallet_credit_code(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;