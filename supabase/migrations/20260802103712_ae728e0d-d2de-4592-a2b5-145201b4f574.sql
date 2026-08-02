CREATE OR REPLACE FUNCTION public.reclaim_wallet_credit(_code_id uuid, _reason text)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.wallet_credit_codes%ROWTYPE;
  v_new numeric;
  v_deduct numeric;
  v_balance numeric;
  o RECORD;
BEGIN
  SELECT * INTO r FROM public.wallet_credit_codes WHERE id = _code_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Code not found'; END IF;
  IF r.amount_expired THEN RETURN 0; END IF;

  IF r.redeemed_by IS NULL THEN
    UPDATE public.wallet_credit_codes
      SET amount_expired = true, amount_taken = 0
      WHERE id = r.id;
    RETURN 0;
  END IF;

  SELECT COALESCE(wallet_balance, 0) INTO v_balance
    FROM public.profiles WHERE id = r.redeemed_by FOR UPDATE;

  -- Cancel active orders (newest first) only while the remaining balance cannot
  -- cover the credited amount, i.e. only orders the credit actually funded.
  IF v_balance < r.amount THEN
    FOR o IN
      SELECT id, price, service_title, created_at FROM public.orders
      WHERE user_id = r.redeemed_by
        AND status IN ('ordered','in_progress','waiting_for_client','revision_requested','revision_in_progress')
      ORDER BY created_at DESC
    LOOP
      EXIT WHEN v_balance >= r.amount;

      UPDATE public.orders SET status = 'cancelled', updated_at = now() WHERE id = o.id;
      UPDATE public.profiles SET wallet_balance = COALESCE(wallet_balance,0) + COALESCE(o.price,0)
        WHERE id = r.redeemed_by RETURNING wallet_balance INTO v_new;
      v_balance := v_new;

      INSERT INTO public.wallet_transactions(user_id, amount, type, description, balance_after, order_id)
        VALUES (r.redeemed_by, COALESCE(o.price,0), 'refund',
                'Order cancelled, wallet credit code ' || r.code || ' ' || _reason, v_new, o.id);

      INSERT INTO public.user_messages(user_id, subject, body, category, color, cta_label, cta_href)
        VALUES (
          r.redeemed_by,
          'Order cancelled: wallet credit revoked',
          'The wallet credit code ' || r.code || ' that funded your order "' ||
            COALESCE(o.service_title, 'your order') || '" has been ' || _reason || '. ' ||
            'Because that credit paid for the order, the order has been cancelled and the credit removed from your wallet. ' ||
            'If you still want this service, please top up your wallet and place the order again.',
          'Others', '#ef4444', 'Order now', '/services'
        );
    END LOOP;
  END IF;

  v_deduct := LEAST(r.amount, GREATEST(v_balance, 0));
  IF v_deduct IS NULL THEN v_deduct := 0; END IF;

  IF v_deduct > 0 THEN
    UPDATE public.profiles SET wallet_balance = COALESCE(wallet_balance,0) - v_deduct
      WHERE id = r.redeemed_by RETURNING wallet_balance INTO v_new;
    INSERT INTO public.wallet_transactions(user_id, amount, type, description, balance_after)
      VALUES (r.redeemed_by, -v_deduct, 'credit_expired',
              'Wallet credit code ' || r.code || ' ' || _reason, v_new);
  END IF;

  UPDATE public.wallet_credit_codes
    SET amount_expired = true, amount_taken = COALESCE(v_deduct,0)
    WHERE id = r.id;
  RETURN COALESCE(v_deduct,0);
END $$;

CREATE OR REPLACE FUNCTION public.revoke_wallet_credit_code(_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.wallet_credit_codes%ROWTYPE;
  v_taken numeric;
BEGIN
  SELECT * INTO r FROM public.wallet_credit_codes WHERE id = _id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Code not found'; END IF;
  IF r.expires_at <= now() THEN
    RAISE EXCEPTION 'This code has already expired and can no longer be deactivated';
  END IF;
  IF r.revoked_at IS NOT NULL OR r.amount_expired THEN
    RAISE EXCEPTION 'This code has already been deactivated';
  END IF;

  UPDATE public.wallet_credit_codes SET revoked_at = now() WHERE id = _id;
  v_taken := public.reclaim_wallet_credit(_id, 'revoked');
  RETURN v_taken;
END $$;

REVOKE EXECUTE ON FUNCTION public.revoke_wallet_credit_code(uuid) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.reclaim_wallet_credit(uuid, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.revoke_wallet_credit_code(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.reclaim_wallet_credit(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.expire_wallet_credit_codes() TO service_role;