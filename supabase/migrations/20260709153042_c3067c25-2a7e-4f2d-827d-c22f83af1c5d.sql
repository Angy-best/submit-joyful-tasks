CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO service_role;

DROP POLICY IF EXISTS "Admins read admin_credentials" ON public.admin_credentials;
CREATE POLICY "Admins read admin_credentials" ON public.admin_credentials
  FOR SELECT TO authenticated USING (private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins manage admin_credentials" ON public.admin_credentials;
CREATE POLICY "Admins manage admin_credentials" ON public.admin_credentials
  FOR ALL TO authenticated USING (private.has_role(auth.uid(), 'admin')) WITH CHECK (private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Order participants read messages" ON public.messages;
CREATE POLICY "Order participants read messages" ON public.messages FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = messages.order_id AND o.user_id = auth.uid()));
DROP POLICY IF EXISTS "Order participants send messages" ON public.messages;
CREATE POLICY "Order participants send messages" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND (private.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = messages.order_id AND o.user_id = auth.uid())));

DROP POLICY IF EXISTS "Users read own orders" ON public.orders;
CREATE POLICY "Users read own orders" ON public.orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Users update own orders" ON public.orders;
CREATE POLICY "Users update own orders" ON public.orders FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins update any profile" ON public.profiles;
CREATE POLICY "Admins update any profile" ON public.profiles FOR UPDATE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users read own revisions" ON public.revisions;
CREATE POLICY "Users read own revisions" ON public.revisions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Anyone reads active services" ON public.services;
CREATE POLICY "Anyone reads active services" ON public.services FOR SELECT TO authenticated, anon
  USING (active = true OR private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins manage services insert" ON public.services;
CREATE POLICY "Admins manage services insert" ON public.services FOR INSERT TO authenticated
  WITH CHECK (private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins manage services update" ON public.services;
CREATE POLICY "Admins manage services update" ON public.services FOR UPDATE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins manage services delete" ON public.services;
CREATE POLICY "Admins manage services delete" ON public.services FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Ticket participants read replies" ON public.support_replies;
CREATE POLICY "Ticket participants read replies" ON public.support_replies FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = support_replies.ticket_id AND t.user_id = auth.uid()));
DROP POLICY IF EXISTS "Users read own tickets" ON public.support_tickets;
CREATE POLICY "Users read own tickets" ON public.support_tickets FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users read their own inbox" ON public.user_messages;
CREATE POLICY "Users read their own inbox" ON public.user_messages FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can insert messages" ON public.user_messages;
CREATE POLICY "Admins can insert messages" ON public.user_messages FOR INSERT TO authenticated
  WITH CHECK (private.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can delete messages" ON public.user_messages;
CREATE POLICY "Admins can delete messages" ON public.user_messages FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users read own transactions" ON public.wallet_transactions;
CREATE POLICY "Users read own transactions" ON public.wallet_transactions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'));

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;