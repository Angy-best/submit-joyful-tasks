
ALTER TABLE public.wallet_credit_codes
  ADD COLUMN IF NOT EXISTS amount_taken numeric NOT NULL DEFAULT 0;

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
  o RECORD;
BEGIN
  SELECT * INTO r FROM public.wallet_credit_codes WHERE id = _code_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Code not found'; END IF;
  IF r.amount_expired THEN RETURN 0; END IF;

  IF r.redeemed_by IS NOT NULL THEN
    -- Cancel active orders and refund their price back to wallet, so we can reclaim
    FOR o IN
      SELECT id, price FROM public.orders
      WHERE user_id = r.redeemed_by
        AND status IN ('ordered','in_progress','waiting_for_client','revision_requested','revision_in_progress')
      FOR UPDATE
    LOOP
      UPDATE public.orders SET status = 'cancelled', updated_at = now() WHERE id = o.id;
      UPDATE public.profiles SET wallet_balance = wallet_balance + COALESCE(o.price,0)
        WHERE id = r.redeemed_by RETURNING wallet_balance INTO v_new;
      INSERT INTO public.wallet_transactions(user_id, amount, type, description, balance_after)
        VALUES (r.redeemed_by, COALESCE(o.price,0), 'refund',
                'Order cancelled — wallet credit code ' || r.code || ' ' || _reason, v_new);
    END LOOP;

    SELECT LEAST(r.amount, GREATEST(wallet_balance, 0)) INTO v_deduct
      FROM public.profiles WHERE id = r.redeemed_by;
    IF v_deduct IS NULL THEN v_deduct := 0; END IF;

    IF v_deduct > 0 THEN
      UPDATE public.profiles SET wallet_balance = wallet_balance - v_deduct
        WHERE id = r.redeemed_by RETURNING wallet_balance INTO v_new;
      INSERT INTO public.wallet_transactions(user_id, amount, type, description, balance_after)
        VALUES (r.redeemed_by, -v_deduct, 'credit_expired',
                'Wallet credit code ' || r.code || ' ' || _reason, v_new);
    END IF;
  ELSE
    v_deduct := 0;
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
DECLARE v_taken numeric;
BEGIN
  UPDATE public.wallet_credit_codes SET revoked_at = COALESCE(revoked_at, now())
    WHERE id = _id;
  v_taken := public.reclaim_wallet_credit(_id, 'revoked');
  RETURN v_taken;
END $$;

CREATE OR REPLACE FUNCTION public.expire_wallet_credit_codes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.wallet_credit_codes%ROWTYPE;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT * FROM public.wallet_credit_codes
    WHERE expires_at <= now() AND amount_expired = false
  LOOP
    PERFORM public.reclaim_wallet_credit(r.id, 'expired');
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

GRANT EXECUTE ON FUNCTION public.revoke_wallet_credit_code(uuid) TO authenticated;
