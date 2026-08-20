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
  v_balance numeric;
  v_remaining numeric;
  v_cancelled numeric := 0;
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

  v_remaining := r.amount;

  IF v_balance < v_remaining THEN
    FOR o IN
      SELECT id, price, service_name, created_at FROM public.orders
      WHERE user_id = r.redeemed_by
        AND status IN ('ordered','in_progress','waiting_for_client','revision_requested','revision_in_progress')
      ORDER BY created_at DESC
    LOOP
      EXIT WHEN v_balance >= v_remaining;

      UPDATE public.orders SET status = 'cancelled', updated_at = now() WHERE id = o.id;

      v_cancelled := v_cancelled + COALESCE(o.price, 0);
      v_remaining := GREATEST(v_remaining - COALESCE(o.price, 0), 0);

      INSERT INTO public.user_messages(user_id, subject, body, category, color, cta_label, cta_href)
        VALUES (
          r.redeemed_by,
          'Order cancelled: wallet credit revoked',
          'The wallet credit code ' || r.code || ' that funded your order "' ||
            COALESCE(o.service_name, 'your order') || '" has been ' || _reason || '. ' ||
            'Because that credit paid for the order, the order has been cancelled and the credit removed. ' ||
            'No refund was issued for this order because the amount came from the revoked credit. ' ||
            'If you still want this service, please top up your wallet and place the order again.',
          'Wallet Credit Receipt', '#E53935', 'Order now', '/services'
        );
    END LOOP;
  END IF;

  v_deduct := LEAST(GREATEST(COALESCE(v_remaining, 0), 0), GREATEST(v_balance, 0));

  IF v_deduct > 0 THEN
    UPDATE public.profiles SET wallet_balance = COALESCE(wallet_balance,0) - v_deduct
      WHERE id = r.redeemed_by RETURNING wallet_balance INTO v_new;
    INSERT INTO public.wallet_transactions(user_id, amount, type, description, balance_after)
      VALUES (r.redeemed_by, -v_deduct, 'credit_expired',
              'Wallet credit code ' || r.code || ' ' || _reason, v_new);
  END IF;

  INSERT INTO public.user_messages(user_id, subject, body, category, color, cta_label, cta_href)
    VALUES (
      r.redeemed_by,
      'Wallet credit ' || _reason,
      'The wallet credit code ' || r.code || ' has been ' || _reason || '.' || chr(10) || chr(10) ||
      'Credit code: ' || r.code || chr(10) ||
      'Amount removed from your wallet: $' || to_char(COALESCE(v_deduct,0), 'FM999999990.00') || chr(10) ||
      CASE WHEN v_cancelled > 0
        THEN 'Amount recovered from cancelled orders: $' || to_char(v_cancelled, 'FM999999990.00') || chr(10)
        ELSE '' END ||
      'Date and time: ' || to_char(now() AT TIME ZONE 'UTC', 'DD Mon YYYY, HH24:MI') || ' UTC' || chr(10) ||
      'New wallet balance: $' || to_char(COALESCE((SELECT wallet_balance FROM public.profiles WHERE id = r.redeemed_by), 0), 'FM999999990.00') || chr(10) || chr(10) ||
      'If you need help with this, please contact support.',
      'Wallet Credit Receipt', '#E53935', 'Open wallet', '/wallet'
    );

  UPDATE public.wallet_credit_codes
    SET amount_expired = true, amount_taken = COALESCE(v_deduct,0) + COALESCE(v_cancelled,0)
    WHERE id = r.id;

  RETURN COALESCE(v_deduct,0) + COALESCE(v_cancelled,0);
END $function$;

UPDATE public.user_messages
  SET color = '#E53935'
  WHERE category = 'Wallet Credit Receipt'
    AND (
      subject ILIKE '%revoked%'
      OR subject ILIKE '%cancelled%'
      OR body ILIKE '%revoked%'
      OR body ILIKE '%cancelled%'
    );

UPDATE public.user_messages
  SET color = '#16a34a'
  WHERE category = 'Wallet Credit Receipt'
    AND NOT (
      subject ILIKE '%revoked%'
      OR subject ILIKE '%cancelled%'
      OR body ILIKE '%revoked%'
      OR body ILIKE '%cancelled%'
    );
