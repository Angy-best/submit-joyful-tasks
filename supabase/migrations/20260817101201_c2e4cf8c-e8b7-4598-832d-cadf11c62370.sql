CREATE TABLE public.referral_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  payout_first_name text,
  payout_last_name text,
  payout_email text,
  payout_paypal_email text,
  payout_submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.referral_accounts TO service_role;
ALTER TABLE public.referral_accounts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.referral_signups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.referral_signups TO service_role;
ALTER TABLE public.referral_signups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.referral_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0,
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text NOT NULL,
  paypal_email text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.referral_withdrawals TO service_role;
ALTER TABLE public.referral_withdrawals ENABLE ROW LEVEL SECURITY;

CREATE INDEX referral_signups_referrer_idx ON public.referral_signups(referrer_id);