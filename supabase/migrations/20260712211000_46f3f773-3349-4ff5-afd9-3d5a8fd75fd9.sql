CREATE OR REPLACE FUNCTION public.reclaim_wallet_credit(_code_id uuid, _reason text)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r public.wallet_credit_codes%ROWTYPE;
  v_new numeric;
  v_deduct numeric;
  v_balance_before numeric;
  v_own_funds_before numeric;
  o RECORD;
  t RECORD;
BEGIN
  SELECT * INTO r FROM public.wallet_credit_codes WHERE id = _code_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Code not found'; END IF;
  IF r.amount_expired THEN RETURN 0; END IF;

  IF r.redeemed_by IS NOT NULL AND r.redeemed_at IS NOT NULL THEN
    -- Only consider orders placed AFTER the code was redeemed.
    -- Determine if the order required the credit: check whether the user's own funds
    -- (balance immediately before the order, minus the full credit amount) could
    -- have covered the order price. If yes, keep the order. If no, cancel + refund.
    FOR o IN
      SELECT id, price, created_at FROM public.orders
      WHERE user_id = r.redeemed_by
        AND status IN ('ordered','in_progress','waiting_for_client','revision_requested','revision_in_progress')
        AND created_at >= r.redeemed_at
      ORDER BY created_at ASC
      FOR UPDATE
    LOOP
      -- Find the wallet_transactions row for this order to recover balance_after
      SELECT amount, balance_after INTO t
        FROM public.wallet_transactions
        WHERE user_id = r.redeemed_by
          AND type = 'order'
          AND description LIKE '%' || o.id::text || '%'
        ORDER BY created_at ASC
        LIMIT 1;

      IF FOUND THEN
        v_balance_before := COALESCE(t.balance_after,0) + COALESCE(o.price,0);
      ELSE
        -- Fallback: no matching txn, be conservative and treat as credit-dependent
        v_balance_before := COALESCE(o.price,0);
      END IF;

      v_own_funds_before := v_balance_before - COALESCE(r.amount,0);

      IF v_own_funds_before >= COALESCE(o.price,0) THEN
        -- Own funds alone covered this order; do not cancel.
        CONTINUE;
      END IF;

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
END $function$;