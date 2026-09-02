ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS completed_at timestamptz;

UPDATE public.orders SET completed_at = COALESCE(completed_at, updated_at) WHERE status = 'completed' AND completed_at IS NULL;

DROP POLICY IF EXISTS "Order participants send messages" ON public.messages;
CREATE POLICY "Order participants send messages" ON public.messages
FOR INSERT TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND is_admin = private.has_role(auth.uid(), 'admin'::app_role)
  AND (
    private.has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = messages.order_id AND o.user_id = auth.uid())
  )
);

DROP POLICY IF EXISTS "user inserts own sessions" ON public.user_sessions;
CREATE POLICY "user inserts own sessions" ON public.user_sessions
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id AND is_admin = has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "user updates own sessions" ON public.user_sessions;
CREATE POLICY "user updates own sessions" ON public.user_sessions
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id AND is_admin = has_role(auth.uid(), 'admin'::app_role));