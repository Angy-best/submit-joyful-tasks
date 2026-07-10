
ALTER TYPE public.transaction_type ADD VALUE IF NOT EXISTS 'credit_code';
ALTER TYPE public.transaction_type ADD VALUE IF NOT EXISTS 'credit_expired';

CREATE TABLE IF NOT EXISTS public.wallet_credit_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  redeemed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  redeemed_at timestamptz,
  amount_expired boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.wallet_credit_codes TO authenticated;
GRANT ALL ON public.wallet_credit_codes TO service_role;

ALTER TABLE public.wallet_credit_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage credit codes" ON public.wallet_credit_codes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users read codes to redeem" ON public.wallet_credit_codes
  FOR SELECT TO authenticated USING (true);

CREATE TRIGGER wcc_updated_at BEFORE UPDATE ON public.wallet_credit_codes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.redeem_wallet_credit_code(_code text)
RETURNS TABLE(amount numeric, new_balance numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  RETURN QUERY SELECT v_row.amount, v_new;
END $$;

GRANT EXECUTE ON FUNCTION public.redeem_wallet_credit_code(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.expire_wallet_credit_codes()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.wallet_credit_codes%ROWTYPE;
  v_deduct numeric;
  v_new numeric;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT * FROM public.wallet_credit_codes
    WHERE expires_at <= now() AND amount_expired = false AND redeemed_by IS NOT NULL
    FOR UPDATE
  LOOP
    SELECT LEAST(r.amount, wallet_balance) INTO v_deduct FROM public.profiles WHERE id = r.redeemed_by;
    IF v_deduct IS NULL THEN v_deduct := 0; END IF;
    IF v_deduct > 0 THEN
      UPDATE public.profiles SET wallet_balance = wallet_balance - v_deduct
        WHERE id = r.redeemed_by RETURNING wallet_balance INTO v_new;
      INSERT INTO public.wallet_transactions(user_id, amount, type, description, balance_after)
        VALUES (r.redeemed_by, -v_deduct, 'credit_expired', 'Wallet credit code ' || r.code || ' expired', v_new);
    END IF;
    UPDATE public.wallet_credit_codes SET amount_expired = true WHERE id = r.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

GRANT EXECUTE ON FUNCTION public.expire_wallet_credit_codes() TO authenticated;
