CREATE TABLE public.wallet_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  funding_id text NOT NULL UNIQUE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'pending',
  provider text NOT NULL DEFAULT 'flutterwave',
  provider_tx_id text,
  provider_ref text,
  payment_type text,
  customer_email text,
  customer_name text,
  amount_paid numeric,
  currency_paid text,
  raw jsonb,
  review_reason text,
  resolved_at timestamptz,
  resolved_by uuid,
  credited_at timestamptz,
  balance_after numeric,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX wallet_topups_provider_tx_uniq
  ON public.wallet_topups (provider, provider_tx_id)
  WHERE provider_tx_id IS NOT NULL;

CREATE INDEX wallet_topups_user_idx ON public.wallet_topups (user_id, created_at DESC);

GRANT SELECT ON public.wallet_topups TO authenticated;
GRANT ALL ON public.wallet_topups TO service_role;

ALTER TABLE public.wallet_topups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own topups" ON public.wallet_topups
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Admins view all topups" ON public.wallet_topups
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update topups" ON public.wallet_topups
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_wallet_topups_upd BEFORE UPDATE ON public.wallet_topups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();