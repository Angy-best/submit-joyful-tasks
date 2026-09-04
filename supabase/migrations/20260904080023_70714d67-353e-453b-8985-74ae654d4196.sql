CREATE TABLE public.task_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.task_reviews TO authenticated;
GRANT ALL ON public.task_reviews TO service_role;

ALTER TABLE public.task_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can add their own task reviews"
ON public.task_reviews FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can read task reviews"
ON public.task_reviews FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX idx_task_reviews_created_at ON public.task_reviews (created_at DESC);
CREATE INDEX idx_task_reviews_user ON public.task_reviews (user_id);