CREATE TABLE IF NOT EXISTS public.profile_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  field text NOT NULL,
  old_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profile_change_history TO authenticated;
GRANT ALL ON public.profile_change_history TO service_role;
ALTER TABLE public.profile_change_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own change history" ON public.profile_change_history
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Admins read all change history" ON public.profile_change_history
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX IF NOT EXISTS profile_change_history_user_idx ON public.profile_change_history(user_id, created_at DESC);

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

  IF v_balance < r.amount THEN
    FOR o IN
      SELECT id, price, service_name, created_at FROM public.orders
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
            COALESCE(o.service_name, 'your order') || '" has been ' || _reason || '. ' ||
            'Because that credit paid for the order, the order has been cancelled and the credit removed from your wallet. ' ||
            'If you still want this service, please top up your wallet and place the order again.',
          'Wallet Credit Receipt', '#ef4444', 'Order now', '/services'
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

  INSERT INTO public.user_messages(user_id, subject, body, category, color, cta_label, cta_href)
    VALUES (
      r.redeemed_by,
      'Wallet credit ' || _reason,
      'The wallet credit code ' || r.code || ' has been ' || _reason || '.' || chr(10) || chr(10) ||
      'Credit code: ' || r.code || chr(10) ||
      'Amount removed from your wallet: $' || to_char(COALESCE(v_deduct,0), 'FM999999990.00') || chr(10) ||
      'Date and time: ' || to_char(now() AT TIME ZONE 'UTC', 'DD Mon YYYY, HH24:MI') || ' UTC' || chr(10) ||
      'New wallet balance: $' || to_char(COALESCE((SELECT wallet_balance FROM public.profiles WHERE id = r.redeemed_by), 0), 'FM999999990.00') || chr(10) || chr(10) ||
      'If you need help with this, please contact support.',
      'Wallet Credit Receipt', '#ef4444', 'Open wallet', '/wallet'
    );

  UPDATE public.wallet_credit_codes
    SET amount_expired = true, amount_taken = COALESCE(v_deduct,0)
    WHERE id = r.id;
  RETURN COALESCE(v_deduct,0);
END $function$;

CREATE OR REPLACE FUNCTION public.redeem_wallet_credit_code(_code text)
 RETURNS TABLE(amount numeric, new_balance numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.wallet_credit_codes%ROWTYPE;
  v_new numeric;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO v_row FROM public.wallet_credit_codes
    WHERE upper(code) = upper(_code) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid code'; END IF;
  IF v_row.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Code revoked'; END IF;
  IF v_row.expires_at <= now() THEN RAISE EXCEPTION 'Code expired'; END IF;
  IF v_row.redeemed_by IS NOT NULL THEN RAISE EXCEPTION 'Code already used'; END IF;

  UPDATE public.wallet_credit_codes
    SET redeemed_by = v_uid, redeemed_at = now()
    WHERE id = v_row.id;

  UPDATE public.profiles SET wallet_balance = wallet_balance + v_row.amount
    WHERE id = v_uid RETURNING wallet_balance INTO v_new;

  INSERT INTO public.wallet_transactions(user_id, amount, type, description, balance_after)
    VALUES (v_uid, v_row.amount, 'credit_code', 'Wallet credit code ' || v_row.code, v_new);

  INSERT INTO public.user_messages(user_id, subject, body, category, color, cta_label, cta_href)
    VALUES (
      v_uid,
      'Congratulations, wallet credit added',
      'Congratulations! We have added wallet credit to your account.' || chr(10) || chr(10) ||
      'Credit code: ' || v_row.code || chr(10) ||
      'Amount added: $' || to_char(v_row.amount, 'FM999999990.00') || chr(10) ||
      'Date and time: ' || to_char(now() AT TIME ZONE 'UTC', 'DD Mon YYYY, HH24:MI') || ' UTC' || chr(10) ||
      'New wallet balance: $' || to_char(v_new, 'FM999999990.00') || chr(10) || chr(10) ||
      'You can use this credit right away on any task.',
      'Wallet Credit Receipt', '#16a34a', 'Order now', '/services'
    );

  RETURN QUERY SELECT v_row.amount, v_new;
END $function$;