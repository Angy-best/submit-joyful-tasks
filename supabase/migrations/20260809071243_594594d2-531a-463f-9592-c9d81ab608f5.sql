DROP POLICY IF EXISTS "Users read codes to redeem" ON public.wallet_credit_codes;
REVOKE SELECT ON public.wallet_credit_codes FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wallet_credit_codes TO authenticated;
CREATE POLICY "Users view redeemed wallet credits" ON public.wallet_credit_codes FOR SELECT TO authenticated USING (redeemed_by = auth.uid());

DROP POLICY IF EXISTS "Authenticated read coupons" ON public.coupon_codes;
REVOKE SELECT ON public.coupon_codes FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupon_codes TO authenticated;
CREATE POLICY "Users view applicable active coupons" ON public.coupon_codes FOR SELECT TO authenticated USING (
  active = true
  AND (starts_at IS NULL OR starts_at <= now())
  AND (expires_at IS NULL OR expires_at > now())
  AND (
    audience = 'all'
    OR audience IN ('new_users', 'ordered', 'non_ordered')
    OR (audience = 'specific_users' AND auth.uid() = ANY(user_ids))
  )
);

REVOKE ALL ON FUNCTION public.expire_wallet_credit_codes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_wallet_credit_codes() TO service_role;
REVOKE ALL ON FUNCTION public.redeem_wallet_credit_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_wallet_credit_code(text) TO authenticated, service_role;